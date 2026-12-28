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
    const prepareKey = `BE004-MULTI-PREP-${token}`;
    const dispatchKey = `BE004-MULTI-DISP-${token}`;
    const settlementKey = `BE004-MULTI-SETTLE-${token}`;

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
        if (schema[0]?.count !== 19) {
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
                    where: { referenceCode: `MULTI-${token}` }, select: { id: true },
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
                        operationKey: { in: [prepareKey, dispatchKey, settlementKey] },
                    }
                });
                await prisma.inventoryOperation.deleteMany({
                    where: {
                        operationKey: { in: [prepareKey, dispatchKey, settlementKey] },
                    }
                });
                if (ids.actor) await prisma.inventoryPermissionGrant.deleteMany({ where: { userId: ids.actor } });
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

        const dispatched = await service.dispatch(ids.actor!, prepared.transfer.id, dispatchKey);
        expect(dispatched.transfer.status).toBe('IN_TRANSIT');
        const received = await service.receive(ids.actor!, prepared.transfer.id,
            prepared.transfer.items.map((item) => ({ itemId: item.id, quantity: item.preparedQuantity })));
        expect(received.transfer.status).toBe('RECEIVED');
        const verified = await service.verify(ids.actor!, prepared.transfer.id,
            prepared.transfer.items.map((item) => ({ itemId: item.id, quantity: item.preparedQuantity })));
        expect(verified.transfer.status).toBe('VERIFIED');

        const settled = await service.settle(ids.actor!, prepared.transfer.id, settlementKey);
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
        const destinationBalances = await prisma.stockBalance.findMany({ where: { locationId: ids.pushcartLocation } });
        expect(destinationBalances.reduce((n, x) => n + x.quantityOnHand, 0)).toBe(15);
        const sourceBalances = await prisma.stockBalance.findMany({ where: { locationId: ids.warehouseLocation } });
        expect(sourceBalances.reduce((n, x) => n + x.quantityOnHand, 0)).toBe(5);
        expect(sourceBalances.reduce((n, x) => n + x.quantityHeld, 0)).toBe(0);
    });
});
