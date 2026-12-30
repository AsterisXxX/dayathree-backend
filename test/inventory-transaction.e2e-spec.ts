import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { InventoryTransactionService } from '../src/inventory/inventory-transaction.service';

describe('BE004 Atomic Inventory Transaction', () => {
  const source = process.env.DATABASE_URL;

  if (!source) {
    throw new Error('DATABASE_URL_MISSING');
  }

  const url = new URL(source);

  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.port !== '5433' ||
    !['/dayathree', '/dayathree_be004_test'].includes(
      url.pathname,
    )
  ) {
    throw new Error('UNEXPECTED_DATABASE_CONFIGURATION');
  }

  url.pathname = '/dayathree_be004_test';
  url.searchParams.set('schema', 'public');

  const prisma = new PrismaClient({
    datasources: {
      db: { url: url.toString() },
    },
  });

  const service = new InventoryTransactionService(
    prisma as unknown as PrismaService,
  );

  const token = randomUUID();
  const successKey = `BE004-IT-SUCCESS-${token}`;
  const oversellKey = `BE004-IT-OVERSELL-${token}`;
  const concurrencyKeyA = `BE004-IT-RACE-A-${token}`;
  const concurrencyKeyB = `BE004-IT-RACE-B-${token}`;
  const failureKey = `BE004-IT-ROLLBACK-${token}`;
  const sameKey = `BE004-IT-SAME-${token}`;
  const conflictKey = `BE004-IT-CONFLICT-${token}`;

  let gatePassed = false;
  let actorId: string | undefined;
  let issuerId: string | undefined;
  let productId: string | undefined;
  let warehouseId: string | undefined;
  let locationId: string | undefined;
  let batchId: string | undefined;
  let balanceId: string | undefined;

  beforeAll(async () => {
    const rows = await prisma.$queryRaw<
      Array<{ database: string }>
    >`
      SELECT current_database() AS database
    `;

    if (
      rows.length !== 1 ||
      rows[0].database !== 'dayathree_be004_test'
    ) {
      throw new Error('TEST_DATABASE_GUARD_FAILED');
    }

    const schema = await prisma.$queryRaw<
      Array<{ total: number }>
    >`
      SELECT count(*)::integer AS total
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
    `;

    if ((schema[0]?.total ?? 0) < 25) {
      throw new Error('TEST_SCHEMA_GUARD_FAILED');
    }

    const counts = await prisma.$queryRaw<
      Array<{ balances: number; movements: number;
              operations: number }>
    >`
      SELECT
        (SELECT count(*)::integer
         FROM stock_balances) AS balances,
        (SELECT count(*)::integer
         FROM stock_movements) AS movements,
        (SELECT count(*)::integer
         FROM inventory_operations) AS operations
    `;

    if (
      counts[0]?.balances !== 0 ||
      counts[0]?.movements !== 0 ||
      counts[0]?.operations !== 0
    ) {
      throw new Error('TEST_DATABASE_NOT_EMPTY');
    }

    gatePassed = true;

    const actor = await prisma.user.create({
      data: {
        email: `be004-actor-${token}@example.invalid`,
        fullName: 'BE004 Integration Actor',
        passwordHash: 'test-only-not-a-real-password',
        isActive: true,
      },
    });

    actorId = actor.id;

    const issuer = await prisma.user.create({
      data: {
        email: `be004-issuer-${token}@example.invalid`,
        fullName: 'BE004 Test Grant Issuer',
        passwordHash: 'test-only-not-a-real-password',
        isActive: true,
      },
    });

    issuerId = issuer.id;

    const product = await prisma.product.create({
      data: {
        sku: `BE004-IT-${token}`,
        name: 'Integration Test Product',
        baseUnit: 'PCS',
      },
    });
    productId = product.id;

    const warehouse = await prisma.warehouse.create({
      data: {
        code: `BE004-IT-${token}`,
        name: 'Integration Test Warehouse',
      },
    });
    warehouseId = warehouse.id;

    const location = await prisma.inventoryLocation.create({
      data: { warehouseId },
    });
    locationId = location.id;

    await prisma.inventoryPermissionGrant.create({
      data: {
        userId: actorId!,
        action: 'STOCK_ADJUSTMENT',
        locationId,
        grantedById: issuerId!,
        reason: 'BE004 isolated integration fixture',
      },
    });

    await prisma.warehouseStaffAssignment.create({
      data: {
        userId: actorId!,
        warehouseId: warehouseId!,
        assignedById: issuerId!,
        startsAt: new Date(Date.now() - 60000),
      },
    });

    const batch = await prisma.inventoryBatch.create({
      data: {
        productId,
        batchCode: `BE004-IT-${token}`,
      },
    });
    batchId = batch.id;

    const balance = await prisma.stockBalance.create({
      data: {
        locationId,
        batchId,
        quantityOnHand: 10,
        quantityHeld: 2,
      },
    });
    balanceId = balance.id;

    console.log('BE004_TEST_FIXTURE=CREATED');
  });

  afterAll(async () => {
    try {
      if (gatePassed) {
        await prisma.stockMovement.deleteMany({
          where: {
            operationKey: {
              in: [
              successKey,
              oversellKey,
              concurrencyKeyA,
              concurrencyKeyB,
              failureKey,
              sameKey,
              conflictKey,
            ],
            },
          },
        });

        await prisma.inventoryOperation.deleteMany({
          where: {
            operationKey: {
              in: [
              successKey,
              oversellKey,
              concurrencyKeyA,
              concurrencyKeyB,
              failureKey,
              sameKey,
              conflictKey,
            ],
            },
          },
        });

        if (locationId && actorId) {
          await prisma.inventoryPermissionGrant.deleteMany({
            where: { userId: actorId, locationId },
          });
        }

        if (warehouseId && actorId) {
          await prisma.warehouseStaffAssignment.deleteMany({
            where: { userId: actorId, warehouseId },
          });
        }

        if (balanceId) {
          await prisma.stockBalance.deleteMany({
            where: { id: balanceId },
          });
        }

        if (batchId) {
          await prisma.inventoryBatch.deleteMany({
            where: { id: batchId },
          });
        }

        if (locationId) {
          await prisma.inventoryLocation.deleteMany({
            where: { id: locationId },
          });
        }

        if (warehouseId) {
          await prisma.warehouse.deleteMany({
            where: { id: warehouseId },
          });
        }

        if (productId) {
          await prisma.product.deleteMany({
            where: { id: productId },
          });
        }

        if (actorId) {
          await prisma.user.deleteMany({
            where: { id: actorId },
          });
        }

        if (issuerId) {
          await prisma.user.deleteMany({
            where: { id: issuerId },
          });
        }

        console.log('BE004_TEST_FIXTURE=CLEANED');
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it('commits once, replays safely, rejects conflicts and overselling',
    async () => {
      if (!balanceId) {
        throw new Error('BALANCE_FIXTURE_MISSING');
      }

      const command = {
        operationKey: successKey,
        balanceId,
        deltaOnHand: 3,
        deltaHeld: 0,
        reason: 'BE004 integration receipt adjustment',
        actorUserId: actorId!,
      };

      await expect(
        service.adjustExistingBalance({
          ...command,
          actorUserId: null,
        }),
      ).rejects.toThrow('INVENTORY_ACTOR_REQUIRED');

      await expect(
        service.adjustExistingBalance({
          ...command,
          actorUserId: randomUUID(),
        }),
      ).rejects.toThrow('INVENTORY_ACTOR_NOT_ACTIVE');

      expect(
        await prisma.inventoryOperation.count({
          where: { operationKey: successKey },
        }),
      ).toBe(0);

      console.log('ACTOR_IDENTITY_REJECTION=PASS');

      const first = await service.adjustExistingBalance(
        command,
      );

      expect(first.replayed).toBe(false);
      expect(first.onHandAfter).toBe(13);
      expect(first.heldAfter).toBe(2);

      const stored = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(stored.quantityOnHand).toBe(13);
      expect(stored.quantityHeld).toBe(2);

      const movement = await prisma.stockMovement.findUniqueOrThrow({
        where: { id: first.movementId },
      });

      expect(movement.deltaOnHand).toBe(3);
      expect(movement.onHandBefore).toBe(10);
      expect(movement.onHandAfter).toBe(13);
      expect(movement.operationKey).toBe(successKey);

      const registry =
        await prisma.inventoryOperation.findUniqueOrThrow({
          where: { operationKey: successKey },
        });

      expect(registry.requestHash).toMatch(/^[a-f0-9]{64}$/);
      console.log('ATOMIC_ADJUSTMENT=PASS');

      const replay = await service.adjustExistingBalance(
        command,
      );

      expect(replay.replayed).toBe(true);
      expect(replay.movementId).toBe(first.movementId);

      expect(
        await prisma.stockMovement.count({
          where: { operationKey: successKey },
        }),
      ).toBe(1);

      console.log('IDEMPOTENT_REPLAY=PASS');

      await expect(
        service.adjustExistingBalance({
          ...command,
          reason: 'Changed payload with same key',
        }),
      ).rejects.toThrow('INVENTORY_IDEMPOTENCY_CONFLICT');

      console.log('OPERATION_KEY_CONFLICT=PASS');

      await expect(
        service.adjustExistingBalance({
          ...command,
          operationKey: oversellKey,
          deltaOnHand: -20,
        }),
      ).rejects.toThrow('INVALID_STOCK_RESULT');

      expect(
        await prisma.inventoryOperation.count({
          where: { operationKey: oversellKey },
        }),
      ).toBe(0);

      expect(
        await prisma.stockMovement.count({
          where: { operationKey: oversellKey },
        }),
      ).toBe(0);

      const finalBalance =
        await prisma.stockBalance.findUniqueOrThrow({
          where: { id: balanceId },
        });

      expect(finalBalance.quantityOnHand).toBe(13);
      expect(finalBalance.quantityHeld).toBe(2);

      console.log('OVERSELL_REJECTION_ATOMIC=PASS');

      // Two simultaneous deductions against the same balance.
      const beforeRace = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(beforeRace.quantityOnHand).toBe(13);
      expect(beforeRace.quantityHeld).toBe(2);

      const concurrentCommands = [
        {
          ...command,
          operationKey: concurrencyKeyA,
          deltaOnHand: -9,
          reason: 'BE004 concurrent deduction A',
        },
        {
          ...command,
          operationKey: concurrencyKeyB,
          deltaOnHand: -9,
          reason: 'BE004 concurrent deduction B',
        },
      ];

      const outcomes = await Promise.allSettled(
        concurrentCommands.map((item) =>
          service.adjustExistingBalance(item),
        ),
      );

      const successful = outcomes.filter(
        (item) => item.status === 'fulfilled',
      );

      const rejected = outcomes.filter(
        (item) => item.status === 'rejected',
      );

      expect(successful).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const rejection = rejected[0];
      if (rejection.status !== 'rejected') {
        throw new Error('EXPECTED_REJECTION_MISSING');
      }

      expect(rejection.reason).toBeInstanceOf(Error);
      expect(rejection.reason.message).toBe(
        'INVALID_STOCK_RESULT',
      );

      const afterRace = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(afterRace.quantityOnHand).toBe(4);
      expect(afterRace.quantityHeld).toBe(2);

      const raceOperations = await prisma.inventoryOperation.count({
        where: {
          operationKey: {
            in: [concurrencyKeyA, concurrencyKeyB],
          },
        },
      });

      const raceMovements = await prisma.stockMovement.count({
        where: {
          operationKey: {
            in: [concurrencyKeyA, concurrencyKeyB],
          },
        },
      });

      expect(raceOperations).toBe(1);
      expect(raceMovements).toBe(1);

      console.log('CONCURRENT_DEDUCTION_ONE_WINNER=PASS');
      console.log('CONCURRENT_OVERSELL_PREVENTION=PASS');
      console.log('CONCURRENT_LEDGER_CONSISTENCY=PASS');

      // Inject a real PostgreSQL unique violation during
      // ledger creation, after the balance update.
      const originalEventKey =
        `${successKey}:movement:0`;

      const collisionEventKey =
        `${failureKey}:movement:0`;

      await prisma.stockMovement.update({
        where: { id: first.movementId },
        data: { eventKey: collisionEventKey },
      });

      try {
        const beforeFailure =
          await prisma.stockBalance.findUniqueOrThrow({
            where: { id: balanceId },
          });

        expect(beforeFailure.quantityOnHand).toBe(4);
        expect(beforeFailure.quantityHeld).toBe(2);

        await expect(
          service.adjustExistingBalance({
            ...command,
            operationKey: failureKey,
            deltaOnHand: 1,
            deltaHeld: 0,
            reason: 'BE004 forced ledger failure',
          }),
        ).rejects.toMatchObject({
          code: 'P2002',
        });

        console.log('FORCED_LEDGER_FAILURE=PASS');

        const afterFailure =
          await prisma.stockBalance.findUniqueOrThrow({
            where: { id: balanceId },
          });

        expect(afterFailure.quantityOnHand).toBe(
          beforeFailure.quantityOnHand,
        );

        expect(afterFailure.quantityHeld).toBe(
          beforeFailure.quantityHeld,
        );

        expect(
          await prisma.inventoryOperation.count({
            where: { operationKey: failureKey },
          }),
        ).toBe(0);

        expect(
          await prisma.stockMovement.count({
            where: { operationKey: failureKey },
          }),
        ).toBe(0);

        console.log('BALANCE_ROLLBACK=PASS');
        console.log('REGISTRY_ROLLBACK=PASS');
        console.log('LEDGER_ROLLBACK=PASS');
        console.log('ATOMIC_FAILURE_ROLLBACK=PASS');
      } finally {
        // Restore the original test ledger event key.
        await prisma.stockMovement.update({
          where: { id: first.movementId },
          data: { eventKey: originalEventKey },
        });
      }


    },
  );

  it('executes concurrent identical requests only once', async () => {
    if (!balanceId) {
      throw new Error('BALANCE_FIXTURE_MISSING');
    }

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    expect(before.quantityOnHand).toBe(4);

    const command = {
      operationKey: sameKey,
      balanceId,
      deltaOnHand: 1,
      deltaHeld: 0,
      reason: 'Concurrent identical operation',
      actorUserId: actorId!,
    };

    const outcomes = await Promise.allSettled([
      service.adjustExistingBalance(command),
      service.adjustExistingBalance(command),
    ]);

    const rejected = outcomes.filter(
      (result) => result.status === 'rejected',
    );

    if (rejected.length > 0) {
      throw new Error(
        `CONCURRENT_REPLAY_UNEXPECTED_REJECTION: ${
          rejected.map((result) =>
            result.status === 'rejected'
              ? String(result.reason)
              : ''
          ).join('; ')
        }`,
      );
    }

    const results = outcomes.map((result) => {
      if (result.status !== 'fulfilled') {
        throw new Error('UNEXPECTED_REJECTION');
      }
      return result.value;
    });

    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect(results.filter((r) => r.replayed)).toHaveLength(1);
    expect(results[0].movementId).toBe(results[1].movementId);

    const after = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    expect(after.quantityOnHand).toBe(
      before.quantityOnHand + 1,
    );

    expect(
      await prisma.inventoryOperation.count({
        where: { operationKey: sameKey },
      }),
    ).toBe(1);

    expect(
      await prisma.stockMovement.count({
        where: { operationKey: sameKey },
      }),
    ).toBe(1);

    console.log('CONCURRENT_IDENTICAL_ONE_COMMIT=PASS');
    console.log('CONCURRENT_IDENTICAL_ONE_REPLAY=PASS');
    console.log('CONCURRENT_IDENTICAL_LEDGER=PASS');
  });

  it('rejects concurrent conflicting payloads with one key', async () => {
    if (!balanceId) {
      throw new Error('BALANCE_FIXTURE_MISSING');
    }

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const base = {
      operationKey: conflictKey,
      balanceId,
      deltaHeld: 0,
      reason: 'Concurrent conflicting operation',
      actorUserId: actorId!,
    };

    const outcomes = await Promise.allSettled([
      service.adjustExistingBalance({
        ...base,
        deltaOnHand: 1,
      }),
      service.adjustExistingBalance({
        ...base,
        deltaOnHand: 2,
      }),
    ]);

    const success = outcomes.filter(
      (result) => result.status === 'fulfilled',
    );

    const failures = outcomes.filter(
      (result) => result.status === 'rejected',
    );

    expect(success).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const failure = failures[0];
    if (failure.status !== 'rejected') {
      throw new Error('EXPECTED_CONFLICT_MISSING');
    }

    expect(failure.reason).toBeInstanceOf(Error);
    expect(failure.reason.message).toBe(
      'INVENTORY_IDEMPOTENCY_CONFLICT',
    );

    const winner = success[0];
    if (winner.status !== 'fulfilled') {
      throw new Error('EXPECTED_SUCCESS_MISSING');
    }

    expect(winner.value.replayed).toBe(false);

    const after = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const movement = await prisma.stockMovement.findFirstOrThrow({
      where: { operationKey: conflictKey },
    });

    expect(after.quantityOnHand).toBe(
      before.quantityOnHand + movement.deltaOnHand,
    );

    expect(winner.value.movementId).toBe(movement.id);

    expect(
      await prisma.inventoryOperation.count({
        where: { operationKey: conflictKey },
      }),
    ).toBe(1);

    expect(
      await prisma.stockMovement.count({
        where: { operationKey: conflictKey },
      }),
    ).toBe(1);

    console.log('CONCURRENT_CONFLICT_REJECTED=PASS');
    console.log('CONCURRENT_CONFLICT_SINGLE_COMMIT=PASS');
    console.log('CONCURRENT_CONFLICT_LEDGER=PASS');
  });

  it('rejects replay after the actor is deactivated', async () => {
    if (!actorId || !balanceId) {
      throw new Error('ACTOR_FIXTURE_MISSING');
    }

    const command = {
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    };

    const movementsBefore =
      await prisma.stockMovement.count({
        where: { operationKey: successKey },
      });

    const balanceBefore =
      await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

    await prisma.user.update({
      where: { id: actorId },
      data: { isActive: false },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_ACTOR_NOT_ACTIVE');

      expect(
        await prisma.stockMovement.count({
          where: { operationKey: successKey },
        }),
      ).toBe(movementsBefore);

      const balanceAfter =
        await prisma.stockBalance.findUniqueOrThrow({
          where: { id: balanceId },
        });

      expect(balanceAfter.quantityOnHand).toBe(
        balanceBefore.quantityOnHand,
      );
      expect(balanceAfter.quantityHeld).toBe(
        balanceBefore.quantityHeld,
      );

      console.log('INACTIVE_ACTOR_REPLAY=PASS');
      console.log('INACTIVE_ACTOR_NO_MUTATION=PASS');
    } finally {
      await prisma.user.update({
        where: { id: actorId },
        data: { isActive: true },
      });
    }
  });


  it('denies invalid grants, assignments and cross-actor replay', async () => {
    if (
      !actorId ||
      !issuerId ||
      !warehouseId ||
      !locationId ||
      !balanceId
    ) {
      throw new Error('AUTHORIZATION_FIXTURE_MISSING');
    }

    const grant =
      await prisma.inventoryPermissionGrant.findFirstOrThrow({
        where: {
          userId: actorId,
          locationId,
          action: 'STOCK_ADJUSTMENT',
        },
      });

    const assignment =
      await prisma.warehouseStaffAssignment.findFirstOrThrow({
        where: {
          userId: actorId,
          warehouseId,
        },
      });

    const original = {
      action: grant.action,
      grantedAt: grant.grantedAt,
      expiresAt: grant.expiresAt,
      revokedAt: grant.revokedAt,
    };

    const baselineBalance =
      await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

    const baselineMovements =
      await prisma.stockMovement.count();

    const baselineOperations =
      await prisma.inventoryOperation.count();

    const command = {
      operationKey: `BE004-AUTH-DENY-${randomUUID()}`,
      balanceId,
      deltaOnHand: 1,
      deltaHeld: 0,
      reason: 'Authorization denial integration test',
      actorUserId: actorId,
    };

    const assertUnchanged = async () => {
      const balance =
        await prisma.stockBalance.findUniqueOrThrow({
          where: { id: balanceId },
        });

      expect(balance.quantityOnHand).toBe(
        baselineBalance.quantityOnHand,
      );
      expect(balance.quantityHeld).toBe(
        baselineBalance.quantityHeld,
      );

      expect(await prisma.stockMovement.count()).toBe(
        baselineMovements,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        baselineOperations,
      );
    };

    // 1. Revoked permission.
    await prisma.inventoryPermissionGrant.update({
      where: { id: grant.id },
      data: { revokedAt: new Date() },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      await assertUnchanged();
      console.log('REVOKED_GRANT_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: original.revokedAt },
      });
    }

    // 2. Expired permission.
    await prisma.inventoryPermissionGrant.update({
      where: { id: grant.id },
      data: {
        grantedAt: new Date(Date.now() - 120000),
        expiresAt: new Date(Date.now() - 60000),
      },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      await assertUnchanged();
      console.log('EXPIRED_GRANT_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: {
          grantedAt: original.grantedAt,
          expiresAt: original.expiresAt,
        },
      });
    }

    // 3. Permission for a different inventory action.
    await prisma.inventoryPermissionGrant.update({
      where: { id: grant.id },
      data: { action: 'TRANSFER_DISPATCH' },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      await assertUnchanged();
      console.log('WRONG_ACTION_GRANT_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { action: original.action },
      });
    }

    // 4. Revoked warehouse assignment.
    await prisma.warehouseStaffAssignment.update({
      where: { id: assignment.id },
      data: { revokedAt: new Date() },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow(
        'INVENTORY_WAREHOUSE_SCOPE_DENIED',
      );

      await assertUnchanged();
      console.log('REVOKED_WAREHOUSE_SCOPE_DENIED=PASS');
    } finally {
      await prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: { revokedAt: assignment.revokedAt },
      });
    }

    // 5. Second authorized actor must not replay
    //    the first actor's committed operation.
    //
    // The original fixture issuer is temporarily
    // authorized only for this isolated test.
    await prisma.inventoryPermissionGrant.create({
      data: {
        userId: issuerId,
        grantedById: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
        reason: 'Cross-actor replay isolation test',
      },
    });

    try {
      await prisma.warehouseStaffAssignment.create({
        data: {
          userId: issuerId,
          assignedById: actorId,
          warehouseId,
          startsAt: new Date(Date.now() - 60000),
        },
      });

      await expect(
        service.adjustExistingBalance({
          ...command,
          operationKey: successKey,
          deltaOnHand: 3,
          reason: 'BE004 integration receipt adjustment',
          actorUserId: issuerId,
        }),
      ).rejects.toThrow('INVENTORY_IDEMPOTENCY_CONFLICT');

      await assertUnchanged();
      console.log('CROSS_ACTOR_REPLAY_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.deleteMany({
        where: {
          userId: issuerId,
          locationId,
          reason: 'Cross-actor replay isolation test',
        },
      });

      await prisma.warehouseStaffAssignment.deleteMany({
        where: {
          userId: issuerId,
          warehouseId,
        },
      });
    }

    console.log('AUTHORIZATION_DENIAL_MATRIX=PASS');
    console.log('AUTHORIZATION_DENIAL_NO_MUTATION=PASS');
  });


  it('rejects replay when permission or assignment is no longer valid', async () => {
    if (!actorId || !warehouseId || !locationId || !balanceId) {
      throw new Error('REPLAY_AUTH_FIXTURE_MISSING');
    }

    const grant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
      where: {
        userId: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
      },
    });

    const assignment =
      await prisma.warehouseStaffAssignment.findFirstOrThrow({
        where: {
          userId: actorId,
          warehouseId,
        },
      });

    const command = {
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    };

    const beforeBalance = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const beforeMovements = await prisma.stockMovement.count();
    const beforeOperations = await prisma.inventoryOperation.count();

    const assertNoMutation = async () => {
      const current = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(current.quantityOnHand).toBe(
        beforeBalance.quantityOnHand,
      );
      expect(current.quantityHeld).toBe(
        beforeBalance.quantityHeld,
      );
      expect(await prisma.stockMovement.count()).toBe(
        beforeMovements,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        beforeOperations,
      );
    };

    // 1. Revoke permission AFTER the operation was committed.
    await prisma.inventoryPermissionGrant.update({
      where: { id: grant.id },
      data: { revokedAt: new Date() },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      await assertNoMutation();
      console.log('REVOKED_PERMISSION_REPLAY_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: grant.revokedAt },
      });
    }

    // 2. Permission starts in the future.
    await prisma.inventoryPermissionGrant.update({
      where: { id: grant.id },
      data: {
        grantedAt: new Date(Date.now() + 60000),
      },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      await assertNoMutation();
      console.log('FUTURE_PERMISSION_REPLAY_DENIED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { grantedAt: grant.grantedAt },
      });
    }

    // 3. Assignment has ended.
    await prisma.warehouseStaffAssignment.update({
      where: { id: assignment.id },
      data: {
        startsAt: new Date(Date.now() - 120000),
        endsAt: new Date(Date.now() - 60000),
      },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow(
        'INVENTORY_WAREHOUSE_SCOPE_DENIED',
      );

      await assertNoMutation();
      console.log('ENDED_ASSIGNMENT_REPLAY_DENIED=PASS');
    } finally {
      await prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: {
          startsAt: assignment.startsAt,
          endsAt: assignment.endsAt,
        },
      });
    }

    // 4. Assignment does not start until later.
    await prisma.warehouseStaffAssignment.update({
      where: { id: assignment.id },
      data: {
        startsAt: new Date(Date.now() + 60000),
        endsAt: null,
      },
    });

    try {
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow(
        'INVENTORY_WAREHOUSE_SCOPE_DENIED',
      );

      await assertNoMutation();
      console.log('FUTURE_ASSIGNMENT_REPLAY_DENIED=PASS');
    } finally {
      await prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: {
          startsAt: assignment.startsAt,
          endsAt: assignment.endsAt,
        },
      });
    }

    console.log('REPLAY_AUTHORIZATION_REVOCATION_MATRIX=PASS');
    console.log('REPLAY_AUTHORIZATION_NO_MUTATION=PASS');
  });


  it('rejects adjustment after concurrent grant revocation wins the lock', async () => {
    if (!actorId || !locationId || !balanceId) {
      throw new Error('CONCURRENCY_FIXTURE_MISSING');
    }

    const grant =
      await prisma.inventoryPermissionGrant.findFirstOrThrow({
        where: {
          userId: actorId,
          locationId,
          action: 'STOCK_ADJUSTMENT',
          revokedAt: null,
        },
      });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const operationKey = `BE004-REVOKE-RACE-${randomUUID()}`;

    let signalLock!: () => void;
    let rejectLock!: (reason: unknown) => void;

    const lockAcquired = new Promise<void>((resolve, reject) => {
      signalLock = resolve;
      rejectLock = reject;
    });

    let releaseLock!: () => void;

    const holdLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    let adjustment:
      | ReturnType<typeof service.adjustExistingBalance>
      | undefined;

    const revocation = prisma.$transaction(
      async (tx) => {
        await tx.inventoryPermissionGrant.update({
          where: { id: grant.id },
          data: { revokedAt: new Date() },
        });

        signalLock();

        // Keep the revocation transaction open until the
        // adjustment is observed waiting on PostgreSQL locks.
        await holdLock;
      },
      { maxWait: 5000, timeout: 15000 },
    );

    void revocation.catch(rejectLock);

    try {
      await lockAcquired;
      console.log('REVOCATION_ROW_LOCK_ACQUIRED=PASS');

      adjustment = service.adjustExistingBalance({
        operationKey,
        balanceId,
        deltaOnHand: 1,
        deltaHeld: 0,
        reason: 'Concurrent revoked grant safety test',
        actorUserId: actorId,
      });

      // Attach a rejection handler immediately; the actual
      // assertion happens after releasing the revocation.
      void adjustment.catch(() => undefined);

      let observedBlocked = false;

      for (let i = 0; i < 100; i++) {
        const rows = await prisma.$queryRaw<
          Array<{ blocked: number }>
        >`
          SELECT count(*)::integer AS blocked
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%inventory_permission_grants%'
            AND query ILIKE '%FOR SHARE%'
        `;

        if ((rows[0]?.blocked ?? 0) > 0) {
          observedBlocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!observedBlocked) {
        throw new Error(
          'CONCURRENT_AUTHORIZATION_LOCK_WAIT_NOT_OBSERVED',
        );
      }

      console.log('ADJUSTMENT_WAITING_ON_REVOKED_GRANT=PASS');

      // Allow revocation to COMMIT, not ROLLBACK.
      releaseLock();
      await revocation;

      await expect(adjustment).rejects.toThrow(
        'INVENTORY_PERMISSION_DENIED',
      );

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(
        before.quantityOnHand,
      );
      expect(after.quantityHeld).toBe(
        before.quantityHeld,
      );

      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );

      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      expect(await prisma.stockMovement.count({
        where: { operationKey },
      })).toBe(0);

      expect(await prisma.inventoryOperation.count({
        where: { operationKey },
      })).toBe(0);

      console.log('CONCURRENT_GRANT_REVOCATION_FIRST=PASS');
      console.log('CONCURRENT_REVOCATION_NO_STOCK_MUTATION=PASS');
    } finally {
      // Always release transaction A before cleanup.
      releaseLock();
      await revocation.catch(() => undefined);

      // Ensure the adjustment has settled before restoring.
      if (adjustment) {
        await adjustment.catch(() => undefined);
      }

      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: grant.revokedAt },
      });

      console.log('CONCURRENT_GRANT_FIXTURE_RESTORED=PASS');
    }
  });


  it('rejects adjustment after concurrent warehouse assignment revocation wins the lock', async () => {
    if (!actorId || !warehouseId || !balanceId) {
      throw new Error('CONCURRENCY_FIXTURE_MISSING');
    }

    const assignment =
      await prisma.warehouseStaffAssignment.findFirstOrThrow({
        where: {
          userId: actorId,
          warehouseId,
          revokedAt: null,
        },
      });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const operationKey = `BE004-ASSIGN-REVOKE-RACE-${randomUUID()}`;

    let signalLock!: () => void;
    let rejectLock!: (reason: unknown) => void;

    const lockAcquired = new Promise<void>((resolve, reject) => {
      signalLock = resolve;
      rejectLock = reject;
    });

    let releaseLock!: () => void;

    const holdLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    let adjustment:
      | ReturnType<typeof service.adjustExistingBalance>
      | undefined;

    const revocation = prisma.$transaction(
      async (tx) => {
        await tx.warehouseStaffAssignment.update({
          where: { id: assignment.id },
          data: { revokedAt: new Date() },
        });

        signalLock();

        // Keep the revocation transaction open until the
        // adjustment is observed waiting on PostgreSQL locks.
        await holdLock;
      },
      { maxWait: 5000, timeout: 15000 },
    );

    void revocation.catch(rejectLock);

    try {
      await lockAcquired;
      console.log('ASSIGNMENT_REVOCATION_ROW_LOCK_ACQUIRED=PASS');

      adjustment = service.adjustExistingBalance({
        operationKey,
        balanceId,
        deltaOnHand: 1,
        deltaHeld: 0,
        reason: 'Concurrent revoked assignment safety test',
        actorUserId: actorId,
      });

      // Attach a rejection handler immediately; the actual
      // assertion happens after releasing the revocation.
      void adjustment.catch(() => undefined);

      let observedBlocked = false;

      for (let i = 0; i < 100; i++) {
        const rows = await prisma.$queryRaw<
          Array<{ blocked: number }>
        >`
          SELECT count(*)::integer AS blocked
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%warehouse_staff_assignments%'
            AND query ILIKE '%FOR SHARE%'
        `;

        if ((rows[0]?.blocked ?? 0) > 0) {
          observedBlocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!observedBlocked) {
        throw new Error(
          'CONCURRENT_AUTHORIZATION_LOCK_WAIT_NOT_OBSERVED',
        );
      }

      console.log('ADJUSTMENT_WAITING_ON_REVOKED_ASSIGNMENT=PASS');

      // Allow revocation to COMMIT, not ROLLBACK.
      releaseLock();
      await revocation;

      await expect(adjustment).rejects.toThrow(
        'INVENTORY_WAREHOUSE_SCOPE_DENIED',
      );

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(
        before.quantityOnHand,
      );
      expect(after.quantityHeld).toBe(
        before.quantityHeld,
      );

      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );

      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      expect(await prisma.stockMovement.count({
        where: { operationKey },
      })).toBe(0);

      expect(await prisma.inventoryOperation.count({
        where: { operationKey },
      })).toBe(0);

      console.log('CONCURRENT_ASSIGNMENT_REVOCATION_FIRST=PASS');
      console.log('CONCURRENT_ASSIGNMENT_NO_STOCK_MUTATION=PASS');
    } finally {
      // Always release transaction A before cleanup.
      releaseLock();
      await revocation.catch(() => undefined);

      // Ensure the adjustment has settled before restoring.
      if (adjustment) {
        await adjustment.catch(() => undefined);
      }

      await prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: { revokedAt: assignment.revokedAt },
      });

      console.log('CONCURRENT_ASSIGNMENT_FIXTURE_RESTORED=PASS');
    }
  });

  it('holds authorization locks before allowing grant revocation', async () => {
    if (!actorId || !locationId || !balanceId) {
      throw new Error('LOCK_FIRST_FIXTURE_MISSING');
    }

    const grant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
      where: {
        userId: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
        revokedAt: null,
      },
    });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    let signalLocks!: () => void;
    const locksAcquired = new Promise<void>((resolve) => {
      signalLocks = resolve;
    });

    let releaseAdjustment!: () => void;
    const adjustmentGate = new Promise<void>((resolve) => {
      releaseAdjustment = resolve;
    });

    let signaled = false;

    // This wrapper intercepts the completed assignment FOR SHARE.
    // The actual query still executes inside the real Prisma transaction.
    const instrumentedDb = {
      $transaction: (
        callback: (tx: any) => Promise<any>,
        options: any,
      ) =>
        prisma.$transaction(async (tx) => {
          const wrappedTx = new Proxy(tx, {
            get(target, property) {
              if (property === '$queryRaw') {
                return async (...args: any[]) => {
                  const raw = (target.$queryRaw as any).bind(target);
                  const result = await raw(...args);

                  const sql = Array.isArray(args[0])
                    ? args[0].join('')
                    : '';

                  if (
                    !signaled &&
                    sql.includes('FROM "warehouse_staff_assignments"') &&
                    sql.includes('FOR SHARE')
                  ) {
                    signaled = true;
                    signalLocks();
                    await adjustmentGate;
                  }

                  return result;
                };
              }

              const value = Reflect.get(target, property);
              return typeof value === 'function'
                ? value.bind(target)
                : value;
            },
          });

          return callback(wrappedTx);
        }, options),
    };

    const gatedService = new InventoryTransactionService(
      instrumentedDb as unknown as PrismaService,
    );

    const command = {
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    };

    let replay: ReturnType<
      typeof service.adjustExistingBalance
    > | undefined;

    let revocation: ReturnType<
      typeof prisma.inventoryPermissionGrant.update
    > | undefined;

    try {
      replay = gatedService.adjustExistingBalance(command);
      void replay.catch(() => undefined);

      // No timing guess: wait until the service has acquired
      // both authorization locks.
      let gateTimeout: ReturnType<typeof setTimeout> | undefined;

      try {
        await Promise.race([
          locksAcquired,
          new Promise<never>((_, reject) => {
            gateTimeout = setTimeout(
              () => reject(new Error('LOCK_FIRST_GATE_TIMEOUT')),
              5000,
            );
          }),
        ]);
      } finally {
        if (gateTimeout !== undefined) {
          clearTimeout(gateTimeout);
        }
      }

      console.log('SERVICE_AUTHORIZATION_LOCKS_HELD=PASS');

      revocation = prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: new Date() },
      });
      void revocation.catch(() => undefined);

      // Verify PostgreSQL actually reports a blocked UPDATE.
      let blocked = false;

      for (let i = 0; i < 100; i++) {
        const rows = await prisma.$queryRaw<
          Array<{ waiting: number }>
        >`
          SELECT count(*)::integer AS waiting
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%inventory_permission_grants%'
            AND query ILIKE '%UPDATE%'
        `;

        if ((rows[0]?.waiting ?? 0) > 0) {
          blocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!blocked) {
        throw new Error('REVOCATION_LOCK_WAIT_NOT_OBSERVED');
      }

      console.log('GRANT_REVOCATION_WAITING_ON_SERVICE=PASS');

      // Let the authorized replay finish and commit first.
      releaseAdjustment();

      const replayResult = await replay;
      expect(replayResult.replayed).toBe(true);

      console.log('AUTHORIZED_REPLAY_BEFORE_REVOCATION=PASS');

      await revocation;

      // After revocation commits, another replay must fail.
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      console.log('POST_REVOCATION_REPLAY_DENIED=PASS');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(before.quantityOnHand);
      expect(after.quantityHeld).toBe(before.quantityHeld);
      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      console.log('AUTHORIZATION_LOCK_FIRST_REPLAY=PASS');
      console.log('LOCK_FIRST_NO_STOCK_MUTATION=PASS');
    } finally {
      releaseAdjustment();

      if (replay) {
        await replay.catch(() => undefined);
      }

      if (revocation) {
        await revocation.catch(() => undefined);
      }

      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: grant.revokedAt },
      });

      console.log('LOCK_FIRST_GRANT_RESTORED=PASS');
    }
  });


  it('commits a new adjustment before concurrent grant revocation', async () => {
    if (!actorId || !locationId || !balanceId) {
      throw new Error('LOCK_FIRST_FIXTURE_MISSING');
    }

    const grant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
      where: {
        userId: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
        revokedAt: null,
      },
    });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    let signalLocks!: () => void;
    const locksAcquired = new Promise<void>((resolve) => {
      signalLocks = resolve;
    });

    let releaseAdjustment!: () => void;
    const adjustmentGate = new Promise<void>((resolve) => {
      releaseAdjustment = resolve;
    });

    let signaled = false;

    // This wrapper intercepts the completed assignment FOR SHARE.
    // The actual query still executes inside the real Prisma transaction.
    const instrumentedDb = {
      $transaction: (
        callback: (tx: any) => Promise<any>,
        options: any,
      ) =>
        prisma.$transaction(async (tx) => {
          const wrappedTx = new Proxy(tx, {
            get(target, property) {
              if (property === '$queryRaw') {
                return async (...args: any[]) => {
                  const raw = (target.$queryRaw as any).bind(target);
                  const result = await raw(...args);

                  const sql = Array.isArray(args[0])
                    ? args[0].join('')
                    : '';

                  if (
                    !signaled &&
                    sql.includes('FROM "warehouse_staff_assignments"') &&
                    sql.includes('FOR SHARE')
                  ) {
                    signaled = true;
                    signalLocks();
                    await adjustmentGate;
                  }

                  return result;
                };
              }

              const value = Reflect.get(target, property);
              return typeof value === 'function'
                ? value.bind(target)
                : value;
            },
          });

          return callback(wrappedTx);
        }, options),
    };

    const gatedService = new InventoryTransactionService(
      instrumentedDb as unknown as PrismaService,
    );

    const command = {
      operationKey: `BE004-LOCK-FIRST-COMMIT-${randomUUID()}`,
      balanceId,
      deltaOnHand: 1,
      deltaHeld: 0,
      reason: 'BE004 concurrent lock-first actual commit',
      actorUserId: actorId,
    };

    let replay: ReturnType<
      typeof service.adjustExistingBalance
    > | undefined;

    let revocation: ReturnType<
      typeof prisma.inventoryPermissionGrant.update
    > | undefined;

    try {
      replay = gatedService.adjustExistingBalance(command);
      void replay.catch(() => undefined);

      // No timing guess: wait until the service has acquired
      // both authorization locks.
      let gateTimeout: ReturnType<typeof setTimeout> | undefined;

      try {
        await Promise.race([
          locksAcquired,
          new Promise<never>((_, reject) => {
            gateTimeout = setTimeout(
              () => reject(new Error('LOCK_FIRST_COMMIT_GATE_TIMEOUT')),
              5000,
            );
          }),
        ]);
      } finally {
        if (gateTimeout !== undefined) {
          clearTimeout(gateTimeout);
        }
      }

      console.log('COMMIT_AUTHORIZATION_LOCKS_HELD=PASS');

      revocation = prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: new Date() },
      });
      void revocation.catch(() => undefined);

      // Verify PostgreSQL actually reports a blocked UPDATE.
      let blocked = false;

      for (let i = 0; i < 100; i++) {
        const rows = await prisma.$queryRaw<
          Array<{ waiting: number }>
        >`
          SELECT count(*)::integer AS waiting
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%inventory_permission_grants%'
            AND query ILIKE '%UPDATE%'
        `;

        if ((rows[0]?.waiting ?? 0) > 0) {
          blocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!blocked) {
        throw new Error('REVOCATION_LOCK_WAIT_NOT_OBSERVED');
      }

      console.log('GRANT_REVOCATION_WAITING_ON_COMMIT=PASS');

      // Let the authorized replay finish and commit first.
      releaseAdjustment();

      const commitResult = await replay;
      expect(commitResult.replayed).toBe(false);
      expect(commitResult.onHandAfter).toBe(
        before.quantityOnHand + 1,
      );

      console.log('ACTUAL_ADJUSTMENT_COMMITTED_FIRST=PASS');

      await revocation;

      // After revocation commits, another replay must fail.
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      console.log('POST_COMMIT_REVOCATION_REPLAY_DENIED=PASS');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(
        before.quantityOnHand + 1,
      );
      expect(after.quantityHeld).toBe(before.quantityHeld);

      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore + 1,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore + 1,
      );

      const movement =
        await prisma.stockMovement.findFirstOrThrow({
          where: { operationKey: command.operationKey },
        });

      expect(movement.deltaOnHand).toBe(1);
      expect(movement.onHandBefore).toBe(before.quantityOnHand);
      expect(movement.onHandAfter).toBe(after.quantityOnHand);
      expect(movement.id).toBe(commitResult.movementId);

      expect(await prisma.stockMovement.count({
        where: { operationKey: command.operationKey },
      })).toBe(1);

      expect(await prisma.inventoryOperation.count({
        where: { operationKey: command.operationKey },
      })).toBe(1);

      console.log('LOCK_FIRST_ACTUAL_COMMIT=PASS');
      console.log('LOCK_FIRST_LEDGER_EXACTLY_ONCE=PASS');
    } finally {
      releaseAdjustment();

      if (replay) {
        await replay.catch(() => undefined);
      }

      if (revocation) {
        await revocation.catch(() => undefined);
      }

      // Remove only the new operation created by this test.
      // Preserve the shared balance and all earlier test operations.
      await prisma.stockMovement.deleteMany({
        where: { operationKey: command.operationKey },
      });

      await prisma.inventoryOperation.deleteMany({
        where: { operationKey: command.operationKey },
      });

      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: grant.revokedAt },
      });

      console.log('LOCK_FIRST_COMMIT_FIXTURE_CLEANED=PASS');
      console.log('LOCK_FIRST_COMMIT_GRANT_RESTORED=PASS');
    }
  });

  it('commits a new adjustment before concurrent warehouse assignment revocation', async () => {
    if (!actorId || !warehouseId || !balanceId) {
      throw new Error('LOCK_FIRST_FIXTURE_MISSING');
    }

    const assignment =
      await prisma.warehouseStaffAssignment.findFirstOrThrow({
        where: {
          userId: actorId,
          warehouseId,
          revokedAt: null,
        },
      });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    let signalLocks!: () => void;
    const locksAcquired = new Promise<void>((resolve) => {
      signalLocks = resolve;
    });

    let releaseAdjustment!: () => void;
    const adjustmentGate = new Promise<void>((resolve) => {
      releaseAdjustment = resolve;
    });

    let signaled = false;

    // This wrapper intercepts the completed assignment FOR SHARE.
    // The actual query still executes inside the real Prisma transaction.
    const instrumentedDb = {
      $transaction: (
        callback: (tx: any) => Promise<any>,
        options: any,
      ) =>
        prisma.$transaction(async (tx) => {
          const wrappedTx = new Proxy(tx, {
            get(target, property) {
              if (property === '$queryRaw') {
                return async (...args: any[]) => {
                  const raw = (target.$queryRaw as any).bind(target);
                  const result = await raw(...args);

                  const sql = Array.isArray(args[0])
                    ? args[0].join('')
                    : '';

                  if (
                    !signaled &&
                    sql.includes('FROM "warehouse_staff_assignments"') &&
                    sql.includes('FOR SHARE')
                  ) {
                    signaled = true;
                    signalLocks();
                    await adjustmentGate;
                  }

                  return result;
                };
              }

              const value = Reflect.get(target, property);
              return typeof value === 'function'
                ? value.bind(target)
                : value;
            },
          });

          return callback(wrappedTx);
        }, options),
    };

    const gatedService = new InventoryTransactionService(
      instrumentedDb as unknown as PrismaService,
    );

    const command = {
      operationKey: `BE004-ASSIGN-LOCK-FIRST-COMMIT-${randomUUID()}`,
      balanceId,
      deltaOnHand: 1,
      deltaHeld: 0,
      reason: 'BE004 assignment lock-first actual commit',
      actorUserId: actorId,
    };

    let replay: ReturnType<
      typeof service.adjustExistingBalance
    > | undefined;

    let revocation: ReturnType<
      typeof prisma.warehouseStaffAssignment.update
    > | undefined;

    try {
      replay = gatedService.adjustExistingBalance(command);
      void replay.catch(() => undefined);

      // No timing guess: wait until the service has acquired
      // both authorization locks.
      let gateTimeout: ReturnType<typeof setTimeout> | undefined;

      try {
        await Promise.race([
          locksAcquired,
          new Promise<never>((_, reject) => {
            gateTimeout = setTimeout(
              () => reject(new Error('ASSIGNMENT_COMMIT_GATE_TIMEOUT')),
              5000,
            );
          }),
        ]);
      } finally {
        if (gateTimeout !== undefined) {
          clearTimeout(gateTimeout);
        }
      }

      console.log('ASSIGNMENT_COMMIT_LOCKS_HELD=PASS');

      revocation = prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: { revokedAt: new Date() },
      });
      void revocation.catch(() => undefined);

      // Verify PostgreSQL actually reports a blocked UPDATE.
      let blocked = false;

      for (let i = 0; i < 100; i++) {
        const rows = await prisma.$queryRaw<
          Array<{ waiting: number }>
        >`
          SELECT count(*)::integer AS waiting
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%warehouse_staff_assignments%'
            AND query ILIKE '%UPDATE%'
        `;

        if ((rows[0]?.waiting ?? 0) > 0) {
          blocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!blocked) {
        throw new Error('REVOCATION_LOCK_WAIT_NOT_OBSERVED');
      }

      console.log('ASSIGNMENT_REVOCATION_WAITING_ON_COMMIT=PASS');

      // Let the authorized replay finish and commit first.
      releaseAdjustment();

      const commitResult = await replay;
      expect(commitResult.replayed).toBe(false);
      expect(commitResult.onHandAfter).toBe(
        before.quantityOnHand + 1,
      );

      console.log('ASSIGNMENT_ADJUSTMENT_COMMITTED_FIRST=PASS');

      await revocation;

      // After revocation commits, another replay must fail.
      await expect(
        service.adjustExistingBalance(command),
      ).rejects.toThrow('INVENTORY_WAREHOUSE_SCOPE_DENIED');

      console.log('ASSIGNMENT_POST_REVOCATION_REPLAY_DENIED=PASS');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(
        before.quantityOnHand + 1,
      );
      expect(after.quantityHeld).toBe(before.quantityHeld);

      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore + 1,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore + 1,
      );

      const movement =
        await prisma.stockMovement.findFirstOrThrow({
          where: { operationKey: command.operationKey },
        });

      expect(movement.deltaOnHand).toBe(1);
      expect(movement.onHandBefore).toBe(before.quantityOnHand);
      expect(movement.onHandAfter).toBe(after.quantityOnHand);
      expect(movement.id).toBe(commitResult.movementId);

      expect(await prisma.stockMovement.count({
        where: { operationKey: command.operationKey },
      })).toBe(1);

      expect(await prisma.inventoryOperation.count({
        where: { operationKey: command.operationKey },
      })).toBe(1);

      console.log('ASSIGNMENT_LOCK_FIRST_ACTUAL_COMMIT=PASS');
      console.log('ASSIGNMENT_LOCK_FIRST_LEDGER_ONCE=PASS');
    } finally {
      releaseAdjustment();

      if (replay) {
        await replay.catch(() => undefined);
      }

      if (revocation) {
        await revocation.catch(() => undefined);
      }

      // Remove only the new operation created by this test.
      // Preserve the shared balance and all earlier test operations.
      await prisma.stockMovement.deleteMany({
        where: { operationKey: command.operationKey },
      });

      await prisma.inventoryOperation.deleteMany({
        where: { operationKey: command.operationKey },
      });

      await prisma.warehouseStaffAssignment.update({
        where: { id: assignment.id },
        data: { revokedAt: assignment.revokedAt },
      });

      console.log('ASSIGNMENT_COMMIT_FIXTURE_CLEANED=PASS');
      console.log('ASSIGNMENT_COMMIT_SCOPE_RESTORED=PASS');
    }
  });

  it('retries P2002 recovery serialization failures with fresh authorization', async () => {
    if (!actorId || !locationId || !balanceId) {
      throw new Error('RECOVERY_INJECTION_FIXTURE_MISSING');
    }

    const grant = await prisma.inventoryPermissionGrant.findFirstOrThrow({
      where: {
        userId: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
        revokedAt: null,
      },
    });

    const command = {
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    };

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const makeError = (
      code: string,
      sqlstate?: string,
    ) => new Prisma.PrismaClientKnownRequestError(
      'BE004 controlled recovery injection',
      {
        code,
        clientVersion: Prisma.prismaVersion.client,
        ...(sqlstate ? { meta: { code: sqlstate } } : {}),
      },
    );

    const runScenario = async (revokeBeforeRetry: boolean) => {
      let calls = 0;
      let recoveryGuardReached = false;
      let injectionCount = 0;
      let recoverySerializable = false;

      const injectedDb = {
        $transaction: async (
          callback: (tx: any) => Promise<any>,
          options?: any,
        ) => {
          calls += 1;

          // First primary attempt: simulate an operation-key collision.
          if (calls === 1) {
            throw makeError('P2002');
          }

          // Second attempt: execute the actual recovery callback
          // in PostgreSQL, inject SQLSTATE 40001 at its guard query.
          if (calls === 2) {
            recoverySerializable =
              options?.isolationLevel ===
              Prisma.TransactionIsolationLevel.Serializable;

            let intercepted = false;

            try {
              return await prisma.$transaction(async (tx) => {
                const wrappedTx = new Proxy(tx, {
                  get(target, property) {
                    if (property === '$queryRaw') {
                      return async (...args: any[]) => {
                        const sql = Array.isArray(args[0])
                          ? args[0].join('')
                          : '';

                        if (
                          !intercepted &&
                          sql.includes(
                            'FROM "inventory_permission_grants"',
                          ) &&
                          sql.includes('FOR SHARE')
                        ) {
                          intercepted = true;
                          recoveryGuardReached = true;
                          injectionCount += 1;
                          throw makeError('P2010', '40001');
                        }

                        return (target.$queryRaw as any)
                          .apply(target, args);
                      };
                    }

                    const value = Reflect.get(target, property);
                    return typeof value === 'function'
                      ? value.bind(target)
                      : value;
                  },
                });

                return callback(wrappedTx);
              }, options);
            } catch (error) {
              // Model a permission revocation that commits
              // between failed recovery and the next primary retry.
              if (revokeBeforeRetry) {
                await prisma.inventoryPermissionGrant.update({
                  where: { id: grant.id },
                  data: { revokedAt: new Date() },
                });
              }

              throw error;
            }
          }

          // Third attempt: unmodified real Prisma transaction.
          return prisma.$transaction(callback, options);
        },
      };

      const injectedService = new InventoryTransactionService(
        injectedDb as unknown as PrismaService,
      );

      if (revokeBeforeRetry) {
        await expect(
          injectedService.adjustExistingBalance(command),
        ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');
      } else {
        const result = await injectedService.adjustExistingBalance(
          command,
        );
        expect(result.replayed).toBe(true);
        expect(result.operationKey).toBe(successKey);
      }

      expect(calls).toBe(3);
      expect(recoverySerializable).toBe(true);
      expect(recoveryGuardReached).toBe(true);
      expect(injectionCount).toBe(1);
    };

    try {
      await runScenario(false);
      console.log('P2002_RECOVERY_40001_RETRY=PASS');
      console.log('P2002_RECOVERY_SERIALIZABLE_VERIFIED=PASS');

      await runScenario(true);
      console.log('P2002_RECOVERY_FRESH_AUTH_DENIED=PASS');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(before.quantityOnHand);
      expect(after.quantityHeld).toBe(before.quantityHeld);
      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      console.log('P2002_RECOVERY_NO_MUTATION=PASS');
      console.log('P2002_RECOVERY_FAILURE_INJECTION=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.update({
        where: { id: grant.id },
        data: { revokedAt: grant.revokedAt },
      });

      console.log('P2002_RECOVERY_FIXTURE_RESTORED=PASS');
    }
  });


  it('recovers from a real serializable operation-key collision', async () => {
    if (!balanceId || !actorId) {
      throw new Error('REAL_COLLISION_FIXTURE_MISSING');
    }

    const operationKey = `BE004-REAL-SERIALIZABLE-${randomUUID()}`;

    const command = {
      operationKey,
      balanceId,
      deltaOnHand: 1,
      deltaHeld: 0,
      reason: 'BE004 real concurrent collision',
      actorUserId: actorId,
    };

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const observedErrors: Array<{
      contender: string;
      code: string;
      sqlstate: string | undefined;
    }> = [];

    const deferred = () => {
      let resolve!: () => void;

      const promise = new Promise<void>((done) => {
        resolve = done;
      });

      return { promise, resolve };
    };

    const firstReady = deferred();
    const secondReady = deferred();
    const firstRelease = deferred();
    const secondRelease = deferred();

    const waitFor = async <T>(
      promise: Promise<T>,
      label: string,
    ): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        return await Promise.race([
          promise,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(label)),
              10000,
            );
          }),
        ]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    };

    const makeService = (
      contender: string,
      ready: ReturnType<typeof deferred>,
      release: ReturnType<typeof deferred>,
    ) => {
      let intercepted = false;

      const db = {
        $transaction: async (
          callback: (tx: any) => Promise<any>,
          options?: any,
        ) => {
          try {
            return await prisma.$transaction(async (tx) => {
              const operationDelegate = new Proxy(
                tx.inventoryOperation,
                {
                  get(target, property) {
                    if (property === 'create') {
                      return async (...args: any[]) => {
                        if (!intercepted) {
                          intercepted = true;
                          ready.resolve();
                          await release.promise;
                        }

                        return (target.create as any)
                          .apply(target, args);
                      };
                    }

                    const value = Reflect.get(target, property);

                    return typeof value === 'function'
                      ? value.bind(target)
                      : value;
                  },
                },
              );

              const wrappedTx = new Proxy(tx, {
                get(target, property) {
                  if (property === 'inventoryOperation') {
                    return operationDelegate;
                  }

                  const value = Reflect.get(target, property);

                  return typeof value === 'function'
                    ? value.bind(target)
                    : value;
                },
              });

              return callback(wrappedTx);
            }, options);
          } catch (error) {
            if (
              error instanceof Prisma.PrismaClientKnownRequestError
            ) {
              observedErrors.push({
                contender,
                code: error.code,
                sqlstate:
                  typeof error.meta?.code === 'string'
                    ? error.meta.code
                    : undefined,
              });
            }

            throw error;
          }
        },
      };

      return new InventoryTransactionService(
        db as unknown as PrismaService,
      );
    };

    const firstService = makeService(
      'FIRST',
      firstReady,
      firstRelease,
    );

    const secondService = makeService(
      'SECOND',
      secondReady,
      secondRelease,
    );

    let first:
      | ReturnType<typeof firstService.adjustExistingBalance>
      | undefined;

    let second:
      | ReturnType<typeof secondService.adjustExistingBalance>
      | undefined;

    try {
      first = firstService.adjustExistingBalance(command);
      second = secondService.adjustExistingBalance(command);

      // Prevent unhandled rejection during intentional gating.
      void first.catch(() => undefined);
      void second.catch(() => undefined);

      await waitFor(
        Promise.all([firstReady.promise, secondReady.promise]),
        'REAL_COLLISION_GATE_TIMEOUT',
      );

      console.log('REAL_COLLISION_BOTH_SNAPSHOTS_READY=PASS');

      // FIRST commits its operation registry and stock movement.
      firstRelease.resolve();

      const firstResult = await waitFor(
        first,
        'REAL_COLLISION_FIRST_COMMIT_TIMEOUT',
      );

      expect(firstResult.replayed).toBe(false);

      console.log('REAL_COLLISION_FIRST_COMMITTED=PASS');

      // SECOND now attempts to insert the same operation key
      // using its previously established transaction snapshot.
      secondRelease.resolve();

      const secondResult = await waitFor(
        second,
        'REAL_COLLISION_SECOND_RESULT_TIMEOUT',
      );

      expect(secondResult.replayed).toBe(true);
      expect(secondResult.operationKey).toBe(
        firstResult.operationKey,
      );
      expect(secondResult.movementId).toBe(
        firstResult.movementId,
      );

      const p2034Observed = observedErrors.some(
        (error) =>
          error.contender === 'SECOND' &&
          error.code === 'P2034',
      );

      console.log(
        'REAL_COLLISION_OBSERVED_ERRORS=' +
          JSON.stringify(observedErrors),
      );

      if (!p2034Observed) {
        throw new Error(
          'REAL_P2034_NOT_OBSERVED_REVIEW_DATABASE_CONFLICT',
        );
      }

      console.log('REAL_P2034_COLLISION_VERIFIED=PASS');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(
        before.quantityOnHand + 1,
      );
      expect(after.quantityHeld).toBe(before.quantityHeld);

      expect(await prisma.inventoryOperation.count({
        where: { operationKey },
      })).toBe(1);

      expect(await prisma.stockMovement.count({
        where: { operationKey },
      })).toBe(1);

      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore + 1,
      );
      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore + 1,
      );

      console.log('REAL_COLLISION_EXACTLY_ONCE=PASS');
      console.log('REAL_COLLISION_LEDGER_CONSISTENT=PASS');
    } finally {
      firstRelease.resolve();
      secondRelease.resolve();

      await Promise.allSettled(
        [first, second].filter(
          (item): item is NonNullable<typeof item> =>
            item !== undefined,
        ),
      );

      // Targeted cleanup: preserve every earlier operation.
      await prisma.$transaction(async (tx) => {
        await tx.stockMovement.deleteMany({
          where: { operationKey },
        });

        await tx.inventoryOperation.deleteMany({
          where: { operationKey },
        });

        await tx.stockBalance.update({
          where: { id: balanceId },
          data: {
            quantityOnHand: before.quantityOnHand,
            quantityHeld: before.quantityHeld,
          },
        });
      });

      console.log('REAL_COLLISION_FIXTURE_RESTORED=PASS');
    }
  });


  it('rejects a real PostgreSQL duplicate operation key', async () => {
    if (!balanceId || !actorId) {
      throw new Error('REAL_P2002_FIXTURE_MISSING');
    }

    const existing =
      await prisma.inventoryOperation.findUniqueOrThrow({
        where: { operationKey: successKey },
      });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const operationsBefore = await prisma.inventoryOperation.count();
    const movementsBefore = await prisma.stockMovement.count();

    let duplicateError: unknown;

    try {
      await prisma.inventoryOperation.create({
        data: {
          operationKey: existing.operationKey,
          operationType: existing.operationType,
          scopeKey: existing.scopeKey,
          requestHash: existing.requestHash,
          actorUserId: existing.actorUserId,
        },
      });
    } catch (error) {
      duplicateError = error;
    }

    expect(duplicateError).toBeInstanceOf(
      Prisma.PrismaClientKnownRequestError,
    );

    if (!(duplicateError instanceof Prisma.PrismaClientKnownRequestError)) {
      throw new Error('REAL_P2002_ERROR_CLASS_MISMATCH');
    }

    expect(duplicateError.code).toBe('P2002');

    console.log('REAL_POSTGRES_P2002_VERIFIED=PASS');

    const unchanged =
      await prisma.inventoryOperation.findUniqueOrThrow({
        where: { operationKey: successKey },
      });

    expect(unchanged.requestHash).toBe(existing.requestHash);
    expect(unchanged.scopeKey).toBe(existing.scopeKey);
    expect(unchanged.result).toEqual(existing.result);

    const replay = await service.adjustExistingBalance({
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    });

    expect(replay.replayed).toBe(true);

    const after = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    expect(after.quantityOnHand).toBe(before.quantityOnHand);
    expect(after.quantityHeld).toBe(before.quantityHeld);

    expect(await prisma.inventoryOperation.count()).toBe(
      operationsBefore,
    );

    expect(await prisma.stockMovement.count()).toBe(
      movementsBefore,
    );

    expect(await prisma.inventoryOperation.count({
      where: { operationKey: successKey },
    })).toBe(1);

    console.log('REAL_P2002_ORIGINAL_OPERATION_PRESERVED=PASS');
    console.log('REAL_P2002_NORMAL_REPLAY=PASS');
    console.log('REAL_P2002_NO_MUTATION=PASS');
  });


  it('rejects duplicate eligible permission grants without mutation', async () => {
    if (!actorId || !locationId || !balanceId) {
      throw new Error('CARDINALITY_FIXTURE_MISSING');
    }

    const original = await prisma.inventoryPermissionGrant.findFirstOrThrow({
      where: {
        userId: actorId,
        locationId,
        action: 'STOCK_ADJUSTMENT',
        revokedAt: null,
      },
    });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const duplicate = await prisma.inventoryPermissionGrant.create({
      data: {
        userId: original.userId,
        action: original.action,
        locationId: original.locationId,
        grantedById: original.grantedById,
        grantedAt: original.grantedAt,
        expiresAt: original.expiresAt,
        revokedAt: null,
        reason: 'BE004 duplicate-grant cardinality test',
      },
    });

    try {
      await expect(
        service.adjustExistingBalance({
          operationKey: successKey,
          balanceId,
          deltaOnHand: 3,
          deltaHeld: 0,
          reason: 'BE004 integration receipt adjustment',
          actorUserId: actorId,
        }),
      ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(before.quantityOnHand);
      expect(after.quantityHeld).toBe(before.quantityHeld);
      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      console.log('BE004_DUPLICATE_GRANT_FAIL_CLOSED=PASS');
    } finally {
      await prisma.inventoryPermissionGrant.delete({
        where: { id: duplicate.id },
      });
      console.log('BE004_DUPLICATE_GRANT_FIXTURE_CLEANED=PASS');
    }
  });

  it('rejects overlapping eligible warehouse assignments without mutation', async () => {
    if (!actorId || !warehouseId || !balanceId) {
      throw new Error('CARDINALITY_FIXTURE_MISSING');
    }

    const original = await prisma.warehouseStaffAssignment.findFirstOrThrow({
      where: {
        userId: actorId,
        warehouseId,
        revokedAt: null,
      },
    });

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });
    const movementsBefore = await prisma.stockMovement.count();
    const operationsBefore = await prisma.inventoryOperation.count();

    const duplicate = await prisma.warehouseStaffAssignment.create({
      data: {
        userId: original.userId,
        warehouseId: original.warehouseId,
        assignedById: original.assignedById,
        startsAt: original.startsAt,
        endsAt: original.endsAt,
        revokedAt: null,
      },
    });

    try {
      await expect(
        service.adjustExistingBalance({
          operationKey: successKey,
          balanceId,
          deltaOnHand: 3,
          deltaHeld: 0,
          reason: 'BE004 integration receipt adjustment',
          actorUserId: actorId,
        }),
      ).rejects.toThrow('INVENTORY_WAREHOUSE_SCOPE_DENIED');

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(before.quantityOnHand);
      expect(after.quantityHeld).toBe(before.quantityHeld);
      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );
      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      console.log('BE004_OVERLAPPING_ASSIGNMENT_FAIL_CLOSED=PASS');
    } finally {
      await prisma.warehouseStaffAssignment.delete({
        where: { id: duplicate.id },
      });
      console.log('BE004_OVERLAPPING_ASSIGNMENT_FIXTURE_CLEANED=PASS');
    }
  });


  it('holds the target user lock during a real service-level replay', async () => {
    if (!actorId || !balanceId) {
      throw new Error('SERVICE_USER_LOCK_FIXTURE_MISSING');
    }

    const before = await prisma.stockBalance.findUniqueOrThrow({
      where: { id: balanceId },
    });

    const operationsBefore = await prisma.inventoryOperation.count();
    const movementsBefore = await prisma.stockMovement.count();

    let signalLock!: () => void;
    const lockAcquired = new Promise<void>((resolve) => {
      signalLock = resolve;
    });

    let releaseService!: () => void;
    const serviceGate = new Promise<void>((resolve) => {
      releaseService = resolve;
    });

    let signaled = false;

    const instrumentedDb = {
      $transaction: (
        callback: (tx: any) => Promise<any>,
        options: any,
      ) =>
        prisma.$transaction(async (tx) => {
          const wrappedTx = new Proxy(tx, {
            get(target, property) {
              if (property === '$queryRaw') {
                return async (...args: any[]) => {
                  const raw = (target.$queryRaw as any).bind(target);

                  // Execute the actual PostgreSQL query first.
                  const result = await raw(...args);

                  const sql = Array.isArray(args[0])
                    ? args[0].join('')
                    : '';

                  if (
                    !signaled &&
                    sql.includes('FROM "users"') &&
                    sql.includes('FOR SHARE')
                  ) {
                    signaled = true;
                    signalLock();

                    // The actual Prisma transaction remains open.
                    await serviceGate;
                  }

                  return result;
                };
              }

              const value = Reflect.get(target, property);

              return typeof value === 'function'
                ? value.bind(target)
                : value;
            },
          });

          return callback(wrappedTx);
        }, options),
    };

    const gatedService = new InventoryTransactionService(
      instrumentedDb as unknown as PrismaService,
    );

    const command = {
      operationKey: successKey,
      balanceId,
      deltaOnHand: 3,
      deltaHeld: 0,
      reason: 'BE004 integration receipt adjustment',
      actorUserId: actorId,
    };

    let replay:
      | ReturnType<typeof service.adjustExistingBalance>
      | undefined;

    let gateTimeout:
      | ReturnType<typeof setTimeout>
      | undefined;

    try {
      replay = gatedService.adjustExistingBalance(command);

      // Avoid an unhandled rejection while waiting for the lock.
      void replay.catch(() => undefined);

      await Promise.race([
        lockAcquired,
        new Promise<never>((_, reject) => {
          gateTimeout = setTimeout(
            () => reject(new Error(
              'SERVICE_USER_LOCK_GATE_TIMEOUT',
            )),
            5000,
          );
        }),
      ]);

      if (gateTimeout !== undefined) {
        clearTimeout(gateTimeout);
        gateTimeout = undefined;
      }

      console.log(
        'SERVICE_TARGET_USER_FOR_SHARE_HELD=PASS',
      );

      let conflict: unknown;

      try {
        // This query cannot reuse the connection currently held
        // by the open Prisma interactive transaction.
        await prisma.$queryRaw`
          SELECT "id"
          FROM "users"
          WHERE "id" = ${actorId}::uuid
          FOR UPDATE NOWAIT
        `;
      } catch (error) {
        conflict = error;
      }

      if (
        !(conflict instanceof
          Prisma.PrismaClientKnownRequestError)
      ) {
        throw new Error(
          'SERVICE_USER_LOCK_EXPECTED_PRISMA_CONFLICT',
        );
      }

      expect(conflict.code).toBe('P2010');
      expect(conflict.meta?.code).toBe('55P03');

      console.log(
        'SERVICE_USER_LOCK_EXCLUSIVE_CONFLICT=PASS',
      );

      // Let the actual service transaction finish.
      releaseService();

      const replayResult = await replay;

      expect(replayResult.replayed).toBe(true);
      expect(replayResult.operationKey).toBe(successKey);

      console.log(
        'SERVICE_USER_LOCK_REPLAY_COMMITTED=PASS',
      );

      const rows = await prisma.$queryRaw<
        Array<{ id: string }>
      >`
        SELECT "id"
        FROM "users"
        WHERE "id" = ${actorId}::uuid
        FOR UPDATE NOWAIT
      `;

      expect(rows).toHaveLength(1);
      expect(rows[0].id).toBe(actorId);

      console.log(
        'SERVICE_USER_LOCK_RELEASED=PASS',
      );

      const after = await prisma.stockBalance.findUniqueOrThrow({
        where: { id: balanceId },
      });

      expect(after.quantityOnHand).toBe(before.quantityOnHand);
      expect(after.quantityHeld).toBe(before.quantityHeld);

      expect(await prisma.inventoryOperation.count()).toBe(
        operationsBefore,
      );

      expect(await prisma.stockMovement.count()).toBe(
        movementsBefore,
      );

      console.log(
        'SERVICE_USER_LOCK_NO_MUTATION=PASS',
      );
    } finally {
      if (gateTimeout !== undefined) {
        clearTimeout(gateTimeout);
      }

      releaseService();

      if (replay) {
        await replay.catch(() => undefined);
      }
    }
  });

});
