import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { InventoryTransferService } from '../src/inventory/inventory-transfer.service';

/**
 * Isolated BE004 transfer multibatch regression.
 * Run only with an explicitly supplied DAYATHREE_TEST_DATABASE_URL.
 * Never connects using the project's default DATABASE_URL.
 */
describe('BE004 transfer multibatch FEFO and idempotent settlement', () => {
    const supplied = process.env.DAYATHREE_TEST_DATABASE_URL;
    if (!supplied) {
        throw new Error('DAYATHREE_TEST_DATABASE_URL_REQUIRED');
    }
    const url = new URL(supplied);
    if (
        !['postgresql:', 'postgres:'].includes(url.protocol) ||
        !['127.0.0.1', 'localhost'].includes(url.hostname) ||
        url.port !== '5433' ||
        url.pathname !== '/dayathree_be004_test'
    ) {
        throw new Error('TEST_DATABASE_TARGET_REJECTED');
    }
    url.searchParams.set('schema', 'public');
    const prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
    const service = new InventoryTransferService(prisma as unknown as PrismaService);
    const token = randomUUID();
    const ids: {
        actor?: string;
        issuer?: string;
        product?: string;
        warehouse?: string;
        pushcart?: string;
        warehouseLocation?: string;
        pushcartLocation?: string;
        batches: string[];
    } = { batches: [] };
    let verifiedTarget = false;
    let checkerRoleCreated = false;
    let checkerRoleId: string | undefined;
    let riderRoleCreated = false;
    let riderRoleId: string | undefined;
    const prepareKey = `BE004-MULTI-PREP-${token}`;
    const dispatchKey = `BE004-MULTI-DISP-${token}`;
    const settlementKey = `BE004-MULTI-SETTLE-${token}`;
    const resolutionPrepareKey = `BE004-RES-PREP-${token}`;
    const resolutionDispatchKey = `BE004-RES-DISP-${token}`;
    const racePrepareKey = `BE004-RACE-PREP-${token}`;
    const raceDispatchKey = `BE004-RACE-DISP-${token}`;
    const raceSettlementKeyA = `BE004-RACE-SET-A-${token}`;
    const raceSettlementKeyB = `BE004-RACE-SET-B-${token}`;

    beforeAll(async () => {
        const current = await prisma.$queryRaw<Array<{ database_name: string }>>`
      SELECT current_database() AS database_name
    `;
        if (current[0]?.database_name !== 'dayathree_be004_test') {
            throw new Error('TEST_DATABASE_RUNTIME_GUARD_FAILED');
        }
        const schema = await prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::integer AS count
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `;
        if ((schema[0]?.count ?? 0) < 25) {
            throw new Error('TEST_SCHEMA_GUARD_FAILED');
        }
        const state = await prisma.$queryRaw<Array<{
            transfers: number; acceptances: number; balances: number;
            movements: number; operations: number;
        }>>`
      SELECT
        (SELECT count(*)::integer FROM stock_transfers) AS transfers,
        (SELECT count(*)::integer FROM stock_transfer_acceptances) AS acceptances,
        (SELECT count(*)::integer FROM stock_balances) AS balances,
        (SELECT count(*)::integer FROM stock_movements) AS movements,
        (SELECT count(*)::integer FROM inventory_operations) AS operations
    `;
        if (Object.values(state[0] ?? {}).some((count) => count !== 0) ||
            Object.keys(state[0] ?? {}).length !== 5) {
            throw new Error('TEST_DATABASE_NOT_EMPTY');
        }
        verifiedTarget = true;

        const actor = await prisma.user.create({
            data: {
                email: `be004-multi-actor-${token}@example.invalid`,
                fullName: 'BE004 transfer test actor', passwordHash: 'test-only', isActive: true,
            }
        });
        ids.actor = actor.id;
        // Fixture receives as RIDER: explicit role required by RID-03.
        let riderRole = await prisma.role.findUnique({ where: { code: 'RIDER' } });
        if (!riderRole) {
            riderRole = await prisma.role.create({ data: { code: 'RIDER', name: 'Rider' } });
            riderRoleCreated = true;
        }
        riderRoleId = riderRole.id;
        await prisma.userRole.create({ data: { userId: actor.id, roleId: riderRole.id } });
        // This synthetic E2E actor carries both roles for a single-fixture
        // lifecycle. Production endpoint identities remain role-specific.
        let checkerRole = await prisma.role.findUnique({ where: { code: 'CHECKER' } });
        if (!checkerRole) {
            checkerRole = await prisma.role.create({ data: { code: 'CHECKER', name: 'Checker' } });
            checkerRoleCreated = true;
        }
        checkerRoleId = checkerRole.id;
        await prisma.userRole.create({ data: { userId: actor.id, roleId: checkerRole.id } });
        const issuer = await prisma.user.create({
            data: {
                email: `be004-multi-issuer-${token}@example.invalid`,
                fullName: 'BE004 transfer test issuer', passwordHash: 'test-only', isActive: true,
            }
        });
        ids.issuer = issuer.id;
        const product = await prisma.product.create({
            data: {
                sku: `MULTI-${token}`, name: 'Multibatch test product', baseUnit: 'PCS',
            }
        });
        ids.product = product.id;
        const warehouse = await prisma.warehouse.create({
            data: {
                code: `WH-${token}`, name: 'BE004 test warehouse',
            }
        });
        ids.warehouse = warehouse.id;
        await prisma.warehouseStaffAssignment.create({
            data: {
                userId: actor.id, warehouseId: warehouse.id,
                assignedById: issuer.id,
                startsAt: new Date(Date.now() - 60000),
            },
        });
        const cart = await prisma.pushcart.create({
            data: {
                code: `CART-${token}`, name: 'BE004 test pushcart',
            }
        });
        ids.pushcart = cart.id;
        const warehouseLocation = await prisma.inventoryLocation.create({ data: { warehouseId: warehouse.id } });
        ids.warehouseLocation = warehouseLocation.id;
        const pushcartLocation = await prisma.inventoryLocation.create({ data: { pushcartId: cart.id } });
        ids.pushcartLocation = pushcartLocation.id;
        await prisma.riderPushcartAssignment.create({
            data: {
                riderUserId: actor.id, pushcartId: cart.id, assignedById: issuer.id,
                startsAt: new Date(Date.now() - 60000),
            },
        });

        for (const [action, locationId] of [
            ['TRANSFER_DISPATCH', warehouseLocation.id],
            ['TRANSFER_RECEIPT', pushcartLocation.id],
            ['TRANSFER_VERIFICATION', pushcartLocation.id],
            ['DISCREPANCY_SETTLEMENT', pushcartLocation.id],
        ] as const) {
            await prisma.inventoryPermissionGrant.create({
                data: {
                    userId: actor.id, grantedById: issuer.id, locationId,
                    action, reason: 'Isolated multibatch regression',
                }
            });
        }
        // Later expiry created first: selection must be FEFO, not insertion order.
        for (const [label, expiry, quantity] of [
            ['LATER', '2027-12-20T00:00:00.000Z', 12],
            ['EARLIER', '2027-10-10T00:00:00.000Z', 8],
        ] as const) {
            const batch = await prisma.inventoryBatch.create({
                data: {
                    productId: product.id, batchCode: `MULTI-${label}-${token}`,
                    expiresAt: new Date(expiry),
                }
            });
            ids.batches.push(batch.id);
            await prisma.stockBalance.create({
                data: {
                    locationId: warehouseLocation.id, batchId: batch.id,
                    quantityOnHand: quantity, quantityHeld: 0,
                }
            });
        }
    });

    afterAll(async () => {
        try {
            if (verifiedTarget) {
                const transferRows = await prisma.stockTransfer.findMany({
                    where: { referenceCode: { in: [`MULTI-${token}`, `MULTI-RACE-${token}`, `MULTI-RES-${token}`] } }, select: { id: true },
                });
                const transferIds = transferRows.map((row) => row.id);
                // Delete only rows belonging to this unique fixture, in FK order.
                await prisma.stockTransferAcceptance.deleteMany({
                    where: {
                        transferItem: { transferId: { in: transferIds } },
                    }
                });
                await prisma.stockTransferResolution.deleteMany({
                    where: {
                        transferItem: { transferId: { in: transferIds } },
                    }
                });
                await prisma.stockTransferItem.deleteMany({ where: { transferId: { in: transferIds } } });
                await prisma.stockTransfer.deleteMany({ where: { id: { in: transferIds } } });
                await prisma.stockMovement.deleteMany({
                    where: {
                        operationKey: { in: [prepareKey, dispatchKey, settlementKey, racePrepareKey, raceDispatchKey, raceSettlementKeyA, raceSettlementKeyB, resolutionPrepareKey, resolutionDispatchKey] },
                    }
                });
                await prisma.inventoryOperation.deleteMany({
                    where: {
                        operationKey: { in: [prepareKey, dispatchKey, settlementKey, racePrepareKey, raceDispatchKey, raceSettlementKeyA, raceSettlementKeyB, resolutionPrepareKey, resolutionDispatchKey] },
                    }
                });
                if (ids.issuer) {
                    await prisma.inventoryPermissionGrant.deleteMany({ where: { userId: ids.issuer } });
                    await prisma.warehouseStaffAssignment.deleteMany({ where: { userId: ids.issuer } });
                    await prisma.userRole.deleteMany({ where: { userId: ids.issuer } });
                }
                if (ids.actor) await prisma.inventoryPermissionGrant.deleteMany({ where: { userId: ids.actor } });
                if (ids.actor) {
                    await prisma.riderPushcartAssignment.deleteMany({ where: { riderUserId: ids.actor } });
                    await prisma.warehouseStaffAssignment.deleteMany({ where: { userId: ids.actor } });
                    await prisma.userRole.deleteMany({ where: { userId: ids.actor } });
                }
                if (riderRoleCreated && riderRoleId) {
                    await prisma.role.delete({ where: { id: riderRoleId } });
                }
                if (checkerRoleCreated && checkerRoleId) {
                    await prisma.role.delete({ where: { id: checkerRoleId } });
                }
                if (ids.warehouseLocation || ids.pushcartLocation) {
                    await prisma.stockBalance.deleteMany({
                        where: {
                            locationId: { in: [ids.warehouseLocation, ids.pushcartLocation].filter((x): x is string => !!x) },
                        }
                    });
                    await prisma.inventoryLocation.deleteMany({
                        where: {
                            id: { in: [ids.warehouseLocation, ids.pushcartLocation].filter((x): x is string => !!x) },
                        }
                    });
                }
                if (ids.batches.length) await prisma.inventoryBatch.deleteMany({ where: { id: { in: ids.batches } } });
                if (ids.warehouse) await prisma.warehouse.deleteMany({ where: { id: ids.warehouse } });
                if (ids.pushcart) await prisma.pushcart.deleteMany({ where: { id: ids.pushcart } });
                if (ids.product) await prisma.product.deleteMany({ where: { id: ids.product } });
                if (ids.actor) await prisma.user.deleteMany({ where: { id: ids.actor } });
                if (ids.issuer) await prisma.user.deleteMany({ where: { id: ids.issuer } });
            }
        } finally {
            await prisma.$disconnect();
        }
    });

    it('allocates FEFO, settles 2 accepted batches under 1 operation, and replays without double-counting', async () => {
        // Negative warehouse prepare scope: revoked staff assignment must fail
        // without creating transfer or reserving stock.
        const warehouseAssignment = await prisma.warehouseStaffAssignment.findFirstOrThrow({
            where: { userId: ids.actor!, warehouseId: ids.warehouse! },
        });
        await prisma.warehouseStaffAssignment.update({
            where: { id: warehouseAssignment.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.prepare(ids.actor!, {
                operationKey: prepareKey, referenceCode: `MULTI-${token}`,
                warehouseId: ids.warehouse!, pushcartId: ids.pushcart!,
                items: [{ productId: ids.product!, quantity: 15 }],
            })).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            expect(await prisma.stockTransfer.count({
                where: { referenceCode: `MULTI-${token}` },
            })).toBe(0);
            expect(await prisma.stockBalance.count({
                where: { locationId: ids.warehouseLocation!, quantityHeld: { gt: 0 } },
            })).toBe(0);
        } finally {
            await prisma.warehouseStaffAssignment.update({
                where: { id: warehouseAssignment.id }, data: { revokedAt: null },
            });
        }

        const prepared = await service.prepare(ids.actor!, {
            operationKey: prepareKey, referenceCode: `MULTI-${token}`,
            warehouseId: ids.warehouse!, pushcartId: ids.pushcart!,
            items: [{ productId: ids.product!, quantity: 15 }],
        });
        expect(prepared.replayed).toBe(false);
        expect(prepared.transfer.status).toBe('PREPARED');
        expect(prepared.transfer.items).toHaveLength(2);
        const allocation = new Map(prepared.transfer.items.map((item) => [item.batchId, item.preparedQuantity]));
        expect(allocation.get(ids.batches[1])).toBe(8);
        expect(allocation.get(ids.batches[0])).toBe(7);

        const reserved = await prisma.stockBalance.findMany({ where: { locationId: ids.warehouseLocation } });
        expect(reserved.reduce((n, x) => n + x.quantityOnHand, 0)).toBe(20);
        expect(reserved.reduce((n, x) => n + x.quantityHeld, 0)).toBe(15);

        // Negative warehouse dispatch scope: revoked assignment must fail,
        // preserving PREPARED status and reserved warehouse quantity.
        await prisma.warehouseStaffAssignment.update({
            where: { id: warehouseAssignment.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.dispatch(
                ids.actor!, prepared.transfer.id, dispatchKey,
            )).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            expect((await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            })).status).toBe('PREPARED');
            const held = await prisma.stockBalance.findMany({
                where: { locationId: ids.warehouseLocation! },
            });
            expect(held.reduce((sum, row) => sum + row.quantityHeld, 0)).toBe(15);
        } finally {
            await prisma.warehouseStaffAssignment.update({
                where: { id: warehouseAssignment.id }, data: { revokedAt: null },
            });
        }

        // A revoked grant must deny both prepare replay and dispatch.
        // The original preparation must remain unchanged.
        const prepareGrant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
            where: {
                userId: ids.actor!,
                locationId: ids.warehouseLocation!,
                action: 'TRANSFER_DISPATCH',
            },
        });
        await prisma.inventoryPermissionGrant.update({
            where: { id: prepareGrant.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.prepare(ids.actor!, {
                operationKey: prepareKey, referenceCode: `MULTI-${token}`,
                warehouseId: ids.warehouse!, pushcartId: ids.pushcart!,
                items: [{ productId: ids.product!, quantity: 15 }],
            })).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            await expect(service.dispatch(ids.actor!, prepared.transfer.id, dispatchKey))
                .rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            const unchanged = await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            });
            expect(unchanged.status).toBe('PREPARED');
            expect(await prisma.stockMovement.count({ where: { operationKey: dispatchKey } })).toBe(0);
            expect(await prisma.inventoryOperation.count({ where: { operationKey: dispatchKey } })).toBe(0);
        } finally {
            await prisma.inventoryPermissionGrant.update({
                where: { id: prepareGrant.id }, data: { revokedAt: null },
            });
        }

        const dispatched = await service.dispatch(ids.actor!, prepared.transfer.id, dispatchKey);
        expect(dispatched.transfer.status).toBe('IN_TRANSIT');

        // Negative RID-03: a revoked assignment must reject receipt and
        // must leave transfer state and destination stock unchanged.
        const assignment = await prisma.riderPushcartAssignment.findFirstOrThrow({
            where: { riderUserId: ids.actor!, pushcartId: ids.pushcart! },
        });
        await prisma.riderPushcartAssignment.update({
            where: { id: assignment.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.receive(ids.actor!, prepared.transfer.id,
                prepared.transfer.items.map((item) => ({
                    itemId: item.id, quantity: item.preparedQuantity,
                })))).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            const rejectedTransfer = await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            });
            expect(rejectedTransfer.status).toBe('IN_TRANSIT');
            expect(rejectedTransfer.receivedAt).toBeNull();
            expect(await prisma.stockBalance.count({
                where: { locationId: ids.pushcartLocation! },
            })).toBe(0);
        } finally {
            await prisma.riderPushcartAssignment.update({
                where: { id: assignment.id }, data: { revokedAt: null },
            });
        }

        // Negative RID-03: grant/assignment alone cannot replace RIDER role.
        const riderMembership = await prisma.userRole.findFirstOrThrow({
            where: { userId: ids.actor!, role: { code: 'RIDER' } },
        });
        await prisma.userRole.delete({ where: {
            userId_roleId: {
                userId: riderMembership.userId,
                roleId: riderMembership.roleId,
            },
        } });
        try {
            await expect(service.receive(ids.actor!, prepared.transfer.id,
                prepared.transfer.items.map((item) => ({
                    itemId: item.id, quantity: item.preparedQuantity,
                })))).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            expect((await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            })).status).toBe('IN_TRANSIT');
        } finally {
            await prisma.userRole.create({ data: {
                userId: riderMembership.userId,
                roleId: riderMembership.roleId,
            } });
        }

        const received = await service.receive(ids.actor!, prepared.transfer.id,
            prepared.transfer.items.map((item) => ({ itemId: item.id, quantity: item.preparedQuantity })));
        expect(received.transfer.status).toBe('RECEIVED');
        // Negative ADM-03: revoked warehouse assignment denies verification.
        const checkerAssignment = await prisma.warehouseStaffAssignment.findFirstOrThrow({
            where: { userId: ids.actor!, warehouseId: ids.warehouse! },
        });
        await prisma.warehouseStaffAssignment.update({
            where: { id: checkerAssignment.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.verify(ids.actor!, prepared.transfer.id,
                prepared.transfer.items.map((item) => ({
                    itemId: item.id, quantity: item.preparedQuantity,
                })))).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            expect((await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            })).status).toBe('RECEIVED');
            expect(await prisma.stockBalance.count({
                where: { locationId: ids.pushcartLocation! },
            })).toBe(0);
        } finally {
            await prisma.warehouseStaffAssignment.update({
                where: { id: checkerAssignment.id }, data: { revokedAt: null },
            });
        }

        // Negative ADM-03: grant and assignment cannot replace CHECKER role.
        const checkerMembership = await prisma.userRole.findFirstOrThrow({
            where: { userId: ids.actor!, role: { code: 'CHECKER' } },
        });
        await prisma.userRole.delete({ where: {
            userId_roleId: {
                userId: checkerMembership.userId,
                roleId: checkerMembership.roleId,
            },
        } });
        try {
            await expect(service.verify(ids.actor!, prepared.transfer.id,
                prepared.transfer.items.map((item) => ({
                    itemId: item.id, quantity: item.preparedQuantity,
                })))).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            expect((await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            })).status).toBe('RECEIVED');
        } finally {
            await prisma.userRole.create({ data: {
                userId: checkerMembership.userId,
                roleId: checkerMembership.roleId,
            } });
        }

        const verified = await service.verify(ids.actor!, prepared.transfer.id,
            prepared.transfer.items.map((item) => ({ itemId: item.id, quantity: item.preparedQuantity })));
        expect(verified.transfer.status).toBe('VERIFIED');

        // SETTLEMENT_AUTHORIZATION_REGRESSION: authorization failures must
        // leave verified transfer, destination balances and ledger untouched.
        const settlementGrant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
            where: {
                userId: ids.actor!, locationId: ids.pushcartLocation!,
                action: 'DISCREPANCY_SETTLEMENT',
            },
        });
        const assertUnsettled = async () => {
            expect((await prisma.stockTransfer.findUniqueOrThrow({
                where: { id: prepared.transfer.id },
            })).status).toBe('VERIFIED');
            expect(await prisma.stockTransferAcceptance.count({
                where: { operationKey: settlementKey },
            })).toBe(0);
            expect(await prisma.stockMovement.count({
                where: { operationKey: settlementKey },
            })).toBe(0);
            expect(await prisma.inventoryOperation.count({
                where: { operationKey: settlementKey },
            })).toBe(0);
            expect(await prisma.stockBalance.count({
                where: { locationId: ids.pushcartLocation! },
            })).toBe(0);
        };

        // Revoking the destination settlement grant blocks stock activation.
        await prisma.inventoryPermissionGrant.update({
            where: { id: settlementGrant.id }, data: { revokedAt: new Date() },
        });
        try {
            await expect(service.settle(ids.actor!, prepared.transfer.id, settlementKey))
                .rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            await assertUnsettled();
        } finally {
            await prisma.inventoryPermissionGrant.update({
                where: { id: settlementGrant.id }, data: { revokedAt: null },
            });
        }

        // An inactive actor cannot settle even with a valid grant.
        await prisma.user.update({
            where: { id: ids.actor! }, data: { isActive: false },
        });
        try {
            await expect(service.settle(ids.actor!, prepared.transfer.id, settlementKey))
                .rejects.toThrow('INVENTORY_PERMISSION_DENIED');
            await assertUnsettled();
        } finally {
            await prisma.user.update({
                where: { id: ids.actor! }, data: { isActive: true },
            });
        }

        // A different active user without the scoped settlement grant is denied.
        await expect(service.settle(ids.issuer!, prepared.transfer.id, settlementKey))
            .rejects.toThrow('INVENTORY_PERMISSION_DENIED');
        await assertUnsettled();

        // CONCURRENT_SETTLEMENT_REGRESSION: identical keys racing on one transfer.
        // PostgreSQL Serializable can reject one transaction with P2034/P2002;
        // it is also valid for the second caller to observe a replay.
        const sameKeyRace = await Promise.allSettled([
            service.settle(ids.actor!, prepared.transfer.id, settlementKey),
            service.settle(ids.actor!, prepared.transfer.id, settlementKey),
        ]);
        const successfulSameKey = sameKeyRace.filter(
            (x): x is PromiseFulfilledResult<Awaited<ReturnType<typeof service.settle>>> =>
                x.status === 'fulfilled',
        );
        expect(successfulSameKey.length).toBeGreaterThanOrEqual(1);
        expect(successfulSameKey.some((x) => x.value.replayed === false)).toBe(true);
        const settled = successfulSameKey.find((x) => !x.value.replayed)!.value;
        expect(settled.replayed).toBe(false);
        expect(settled.transfer.status).toBe('COMPLETED');
        const acceptanceRows = await prisma.stockTransferAcceptance.findMany({
            where: { operationKey: settlementKey },
        });
        expect(acceptanceRows).toHaveLength(2);
        expect(acceptanceRows.reduce((n, row) => n + row.quantity, 0)).toBe(15);
        expect(new Set(acceptanceRows.map((row) => row.transferItemId)).size).toBe(2);
        expect(new Set(acceptanceRows.map((row) => row.stockMovementId)).size).toBe(2);
        const movementsBefore = await prisma.stockMovement.count({ where: { operationKey: settlementKey } });
        expect(movementsBefore).toBe(2);
        const settledAgain = await service.settle(ids.actor!, prepared.transfer.id, settlementKey);
        expect(settledAgain.replayed).toBe(true);
        expect(await prisma.stockTransferAcceptance.count({ where: { operationKey: settlementKey } })).toBe(2);
        expect(await prisma.stockMovement.count({ where: { operationKey: settlementKey } })).toBe(2);
        // FINALITY_REGRESSION: COMPLETED is immutable under new mutation attempts.
        // A same-key settle replay is allowed (checked above), but a different
        // operation key must not create another acceptance or movement.
        const completedTransfer = await prisma.stockTransfer.findUniqueOrThrow({
            where: { id: prepared.transfer.id }, include: { items: true },
        });
        const completedSnapshot = completedTransfer.items.map((item) => ({
            id: item.id,
            receivedQuantity: item.receivedQuantity,
            verifiedQuantity: item.verifiedQuantity,
        }));
        const receiveAgainItems = prepared.transfer.items.map((item) => ({
            itemId: item.id, quantity: item.preparedQuantity,
        }));
        const verifyAgainItems = prepared.transfer.items.map((item) => ({
            itemId: item.id, quantity: item.preparedQuantity,
        }));
        await expect(service.receive(ids.actor!, prepared.transfer.id, receiveAgainItems))
            .rejects.toThrow('INVENTORY_TRANSFER_STATE_INVALID');
        await expect(service.verify(ids.actor!, prepared.transfer.id, verifyAgainItems))
            .rejects.toThrow('INVENTORY_TRANSFER_STATE_INVALID');

        const alternateSettlementKey = `BE004-MULTI-SETTLE-ALT-${token}`;
        await expect(service.settle(ids.actor!, prepared.transfer.id, alternateSettlementKey))
            .rejects.toThrow('INVENTORY_TRANSFER_STATE_INVALID');
        // A failed transaction must roll back its newly inserted operation.
        expect(await prisma.inventoryOperation.count({
            where: { operationKey: alternateSettlementKey },
        })).toBe(0);
        expect(await prisma.stockMovement.count({
            where: { operationKey: alternateSettlementKey },
        })).toBe(0);
        expect(await prisma.stockTransferAcceptance.count({
            where: { operationKey: alternateSettlementKey },
        })).toBe(0);
        expect(await prisma.stockTransferAcceptance.count({
            where: { operationKey: settlementKey },
        })).toBe(2);
        expect(await prisma.stockMovement.count({
            where: { operationKey: settlementKey },
        })).toBe(2);
        const finalTransfer = await prisma.stockTransfer.findUniqueOrThrow({
            where: { id: prepared.transfer.id }, include: { items: true },
        });
        expect(finalTransfer.status).toBe('COMPLETED');
        expect(finalTransfer.items.map((item) => ({
            id: item.id,
            receivedQuantity: item.receivedQuantity,
            verifiedQuantity: item.verifiedQuantity,
        }))).toEqual(completedSnapshot);

        const destinationBalances = await prisma.stockBalance.findMany({ where: { locationId: ids.pushcartLocation } });
        expect(destinationBalances.reduce((n, x) => n + x.quantityOnHand, 0)).toBe(15);
        const sourceBalances = await prisma.stockBalance.findMany({ where: { locationId: ids.warehouseLocation } });
        expect(sourceBalances.reduce((n, x) => n + x.quantityOnHand, 0)).toBe(5);
        expect(sourceBalances.reduce((n, x) => n + x.quantityHeld, 0)).toBe(0);

        // CONCURRENT_SETTLEMENT_REGRESSION: distinct keys competing to settle
        // a second, verified transfer. Only one may commit stock activation.
        const racePrepared = await service.prepare(ids.actor!, {
            operationKey: racePrepareKey,
            referenceCode: `MULTI-RACE-${token}`,
            warehouseId: ids.warehouse!,
            pushcartId: ids.pushcart!,
            items: [{ productId: ids.product!, quantity: 2 }],
        });
        expect(racePrepared.transfer.items).toHaveLength(1);
        await service.dispatch(ids.actor!, racePrepared.transfer.id, raceDispatchKey);
        const raceItems = racePrepared.transfer.items.map((item) => ({
            itemId: item.id, quantity: item.preparedQuantity,
        }));
        await service.receive(ids.actor!, racePrepared.transfer.id, raceItems);
        await service.verify(ids.actor!, racePrepared.transfer.id, raceItems);

        const distinctKeyRace = await Promise.allSettled([
            service.settle(ids.actor!, racePrepared.transfer.id, raceSettlementKeyA),
            service.settle(ids.actor!, racePrepared.transfer.id, raceSettlementKeyB),
        ]);
        expect(distinctKeyRace.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
        expect(distinctKeyRace.filter((x) => x.status === 'rejected')).toHaveLength(1);
        const raceKeys = [raceSettlementKeyA, raceSettlementKeyB];
        const winningOps = await prisma.inventoryOperation.findMany({
            where: { operationKey: { in: raceKeys } },
        });
        expect(winningOps).toHaveLength(1);
        expect(await prisma.stockTransferAcceptance.count({
            where: { operationKey: { in: raceKeys } },
        })).toBe(1);
        expect(await prisma.stockMovement.count({
            where: { operationKey: { in: raceKeys } },
        })).toBe(1);
        expect((await prisma.stockTransfer.findUniqueOrThrow({
            where: { id: racePrepared.transfer.id },
        })).status).toBe('COMPLETED');
        expect((await prisma.stockBalance.findMany({
            where: { locationId: ids.pushcartLocation! },
        })).reduce((total, row) => total + row.quantityOnHand, 0)).toBe(17);
        expect((await prisma.stockBalance.findMany({
            where: { locationId: ids.warehouseLocation! },
        })).reduce((total, row) => total + row.quantityOnHand, 0)).toBe(3);
    });
    it('RESOLUTION_REQUEST_APPROVAL_REGRESSION: stages decisions without stock credit', async () => {
        // 3 units remain at warehouse after normal + concurrent transfer tests.
        const prepared = await service.prepare(ids.actor!, {
            operationKey: resolutionPrepareKey, referenceCode: `MULTI-RES-${token}`,
            warehouseId: ids.warehouse!, pushcartId: ids.pushcart!,
            items: [{ productId: ids.product!, quantity: 3 }],
        });
        await service.dispatch(ids.actor!, prepared.transfer.id, resolutionDispatchKey);
        const item = prepared.transfer.items[0];
        await service.receive(ids.actor!, prepared.transfer.id, [{ itemId: item.id, quantity: 1 }]);
        await service.verify(ids.actor!, prepared.transfer.id, [{
            itemId: item.id, quantity: 1, discrepancyReason: 'Two units not received',
        }]);
        const before = await prisma.stockMovement.count();
        const balancesBefore = await prisma.stockBalance.findMany({ where: { locationId: ids.pushcartLocation! } });
        const key = `BE004-RES-REQ-${token}`;
        const input = { requestKey: key, resolutionType: 'APPROVED_DISCREPANCY' as const,
            quantity: 2, reason: 'Two units missing during transport' };
        const requested = await service.requestResolution(ids.actor!, item.id, input);
        expect(requested.replayed).toBe(false);
        expect(requested.resolution.status).toBe('PENDING');
        expect((await service.requestResolution(ids.actor!, item.id, input)).replayed).toBe(true);
        await expect(service.requestResolution(ids.actor!, item.id, { ...input, quantity: 1 }))
            .rejects.toThrow('INVENTORY_IDEMPOTENCY_CONFLICT');
        await expect(service.requestResolution(ids.actor!, item.id, { ...input, requestKey: `${key}-excess`, quantity: 1 }))
            .rejects.toThrow('INVENTORY_TRANSFER_RESOLUTION_QUANTITY_INVALID');
        await expect(service.decideResolution(ids.actor!, requested.resolution.id, 'APPROVE'))
            .rejects.toThrow('INVENTORY_PERMISSION_DENIED');
        // Separately assigned, authorized Checker makes the decision.
        const checkerRole = await prisma.role.findUniqueOrThrow({ where: { code: 'CHECKER' } });
        await prisma.userRole.create({ data: { userId: ids.issuer!, roleId: checkerRole.id } });
        await prisma.warehouseStaffAssignment.create({ data: {
            userId: ids.issuer!, warehouseId: ids.warehouse!, assignedById: ids.actor!,
            startsAt: new Date(Date.now() - 60000),
        } });
        await prisma.inventoryPermissionGrant.create({ data: {
            userId: ids.issuer!, grantedById: ids.actor!, locationId: ids.pushcartLocation!,
            action: 'DISCREPANCY_SETTLEMENT', reason: 'Test reviewer',
        } });
        const rejected = await service.decideResolution(ids.issuer!, requested.resolution.id, 'REJECT', 'Investigate further');
        expect(rejected.resolution.status).toBe('REJECTED');
        const replacement = await service.requestResolution(ids.actor!, item.id, {
            ...input, requestKey: `${key}-replacement`,
        });
        const approved = await service.decideResolution(ids.issuer!, replacement.resolution.id, 'APPROVE');
        expect(approved.resolution.status).toBe('APPROVED');
        await expect(service.decideResolution(ids.issuer!, replacement.resolution.id, 'APPROVE'))
            .rejects.toThrow('INVENTORY_TRANSFER_STATE_INVALID');
        expect(await prisma.stockMovement.count()).toBe(before);
        expect(await prisma.stockBalance.findMany({ where: { locationId: ids.pushcartLocation! } }))
            .toEqual(balancesBefore);
        expect((await prisma.stockTransfer.findUniqueOrThrow({ where: { id: prepared.transfer.id } })).status)
            .toBe('VERIFIED');
        expect(await prisma.stockTransferAcceptance.count({ where: { transferItemId: item.id } })).toBe(0);
        await expect(service.settle(ids.actor!, prepared.transfer.id, `BE004-RES-BLOCK-${token}`))
            .rejects.toThrow('INVENTORY_TRANSFER_DISCREPANCY_REQUIRES_RESOLUTION');
    });

});
