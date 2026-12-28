import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { InventoryGrantProvisioningService } from '../src/inventory/inventory-grant-provisioning.service';

describe('BE004 Real Concurrent Grant Provisioning', () => {
  it('serializes duplicate grant provisioning for one subject', async () => {
    const source = process.env.DATABASE_URL;

    if (!source) {
      throw new Error('DATABASE_URL_MISSING');
    }

    const url = new URL(source);

    if (
      !['postgresql:', 'postgres:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost'].includes(url.hostname) ||
      url.port !== '5433' ||
      !['/dayathree', '/dayathree_be004_test'].includes(
        url.pathname,
      )
    ) {
      throw new Error('UNEXPECTED_DATABASE_CONFIGURATION');
    }

    url.pathname = '/dayathree_be004_test';
    url.searchParams.set('schema', 'public');

    const options = {
      datasources: {
        db: { url: url.toString() },
      },
    };

    const prismaA = new PrismaClient(options);
    const prismaB = new PrismaClient(options);

    const token = randomUUID();

    let issuerId: string | undefined;
    let subjectId: string | undefined;
    let roleId: string | undefined;
    let warehouseId: string | undefined;
    let locationId: string | undefined;

    let signalSubjectLock!: () => void;
    const subjectLocked = new Promise<void>((resolve) => {
      signalSubjectLock = resolve;
    });

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    let first:
      | ReturnType<
          InventoryGrantProvisioningService['createAdjustmentGrant']
        >
      | undefined;

    let second:
      | ReturnType<
          InventoryGrantProvisioningService['createAdjustmentGrant']
        >
      | undefined;

    let gateTimeout: ReturnType<typeof setTimeout> | undefined;

    try {
      const db = await prismaA.$queryRaw<
        Array<{ database: string }>
      >`
        SELECT current_database() AS database
      `;

      if (db[0]?.database !== 'dayathree_be004_test') {
        throw new Error('TEST_DATABASE_GUARD_FAILED');
      }

      const counts = await prismaA.$queryRaw<
        Array<{ total: number }>
      >`
        SELECT (
          (SELECT count(*) FROM users) +
          (SELECT count(*) FROM roles) +
          (SELECT count(*) FROM user_roles) +
          (SELECT count(*) FROM warehouses) +
          (SELECT count(*) FROM inventory_locations) +
          (SELECT count(*) FROM inventory_permission_grants) +
          (SELECT count(*) FROM stock_balances) +
          (SELECT count(*) FROM stock_movements) +
          (SELECT count(*) FROM inventory_operations)
        )::integer AS total
      `;

      if (counts[0]?.total !== 0) {
        throw new Error('TEST_DATABASE_NOT_EMPTY');
      }

      const role = await prismaA.role.create({
        data: {
          code: 'ADMIN',
          name: 'BE004 Temporary Test Administrator',
        },
      });
      roleId = role.id;

      const issuer = await prismaA.user.create({
        data: {
          email: `be004-admin-${token}@example.invalid`,
          fullName: 'BE004 Test Administrator',
          passwordHash: 'test-only-not-a-real-password',
          isActive: true,
        },
      });
      issuerId = issuer.id;

      const subject = await prismaA.user.create({
        data: {
          email: `be004-subject-${token}@example.invalid`,
          fullName: 'BE004 Test Subject',
          passwordHash: 'test-only-not-a-real-password',
          isActive: true,
        },
      });
      subjectId = subject.id;

      await prismaA.userRole.create({
        data: {
          userId: issuerId,
          roleId,
        },
      });

      const warehouse = await prismaA.warehouse.create({
        data: {
          code: `BE004-GRANT-${token}`,
          name: 'BE004 Test Warehouse',
        },
      });
      warehouseId = warehouse.id;

      const location = await prismaA.inventoryLocation.create({
        data: { warehouseId },
      });
      locationId = location.id;

      console.log('ADMIN_TEST_FIXTURE=CREATED');

      let signaled = false;

      const instrumentedDb = {
        $transaction: (
          callback: (tx: any) => Promise<any>,
          transactionOptions: any,
        ) =>
          prismaA.$transaction(async (tx) => {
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
                      sql.includes('FROM "users"') &&
                      sql.includes('FOR UPDATE')
                    ) {
                      signaled = true;
                      signalSubjectLock();
                      await firstGate;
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
          }, transactionOptions),
      };

      const serviceA = new InventoryGrantProvisioningService(
        instrumentedDb as unknown as PrismaService,
      );

      const serviceB = new InventoryGrantProvisioningService(
        prismaB as unknown as PrismaService,
      );

      const command = {
        issuerUserId: issuerId,
        subjectUserId: subjectId,
        locationId,
        startsAt: new Date('2026-12-09T10:00:00Z'),
        endsAt: new Date('2027-01-09T10:00:00Z'),
        reason: 'BE004 real concurrent grant test',
      };

      first = serviceA.createAdjustmentGrant(command);
      void first.catch(() => undefined);

      await Promise.race([
        subjectLocked,
        first.then(
          () => {
            throw new Error('FIRST_COMMITTED_BEFORE_LOCK_GATE');
          },
          (error) => {
            throw error;
          },
        ),
        new Promise<never>((_, reject) => {
          gateTimeout = setTimeout(
            () => reject(new Error('SUBJECT_LOCK_GATE_TIMEOUT')),
            5000,
          );
        }),
      ]);

      if (gateTimeout !== undefined) {
        clearTimeout(gateTimeout);
        gateTimeout = undefined;
      }

      console.log('FIRST_SUBJECT_FOR_UPDATE_ACQUIRED=PASS');

      second = serviceB.createAdjustmentGrant(command);
      void second.catch(() => undefined);

      // Verify an actual PostgreSQL lock wait, rather than
      // assuming the contender has reached its query.
      let blocked = false;

      for (let attempt = 0; attempt < 100; attempt++) {
        const waiting = await prismaA.$queryRaw<
          Array<{ total: number }>
        >`
          SELECT count(*)::integer AS total
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND wait_event_type = 'Lock'
            AND query ILIKE '%users%'
            AND query ILIKE '%FOR UPDATE%'
        `;

        if ((waiting[0]?.total ?? 0) > 0) {
          blocked = true;
          break;
        }

        await new Promise<void>((resolve) =>
          setTimeout(resolve, 50),
        );
      }

      if (!blocked) {
        throw new Error('SECOND_SUBJECT_LOCK_WAIT_NOT_OBSERVED');
      }

      console.log('SECOND_PROVISIONING_LOCK_WAIT=PASS');

      releaseFirst();

      const firstResult = await first;
      expect(firstResult.id).toBeTruthy();

      console.log('FIRST_GRANT_COMMITTED=PASS');

      await expect(second).rejects.toThrow(
        'INVENTORY_GRANT_INTERVAL_OVERLAP',
      );

      console.log('SECOND_DUPLICATE_GRANT_DENIED=PASS');

      const grants = await prismaA.inventoryPermissionGrant.findMany({
        where: {
          userId: subjectId,
          action: 'STOCK_ADJUSTMENT',
          locationId,
        },
      });

      expect(grants).toHaveLength(1);
      expect(grants[0].id).toBe(firstResult.id);

      expect(await prismaA.stockMovement.count()).toBe(0);
      expect(await prismaA.inventoryOperation.count()).toBe(0);
      expect(await prismaA.stockBalance.count()).toBe(0);

      console.log('GRANT_CARDINALITY_EXACTLY_ONE=PASS');
      console.log('INVENTORY_MUTATION=NONE');
    } finally {
      if (gateTimeout !== undefined) {
        clearTimeout(gateTimeout);
      }

      releaseFirst();

      if (first) {
        await first.catch(() => undefined);
      }

      if (second) {
        await second.catch(() => undefined);
      }

      try {
        if (subjectId) {
          await prismaA.inventoryPermissionGrant.deleteMany({
            where: { userId: subjectId },
          });
        }

        if (locationId) {
          await prismaA.inventoryLocation.delete({
            where: { id: locationId },
          });
        }

        if (warehouseId) {
          await prismaA.warehouse.delete({
            where: { id: warehouseId },
          });
        }

        if (issuerId && roleId) {
          await prismaA.userRole.deleteMany({
            where: { userId: issuerId, roleId },
          });
        }

        if (roleId) {
          await prismaA.role.delete({
            where: { id: roleId },
          });
        }

        if (subjectId) {
          await prismaA.user.delete({
            where: { id: subjectId },
          });
        }

        if (issuerId) {
          await prismaA.user.delete({
            where: { id: issuerId },
          });
        }

        console.log('ADMIN_TEST_FIXTURE=CLEANED');
      } finally {
        await Promise.all([
          prismaA.$disconnect(),
          prismaB.$disconnect(),
        ]);
      }
    }
  }, 30000);
});
