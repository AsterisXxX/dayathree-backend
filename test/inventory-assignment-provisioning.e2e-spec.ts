import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { InventoryAssignmentProvisioningService } from '../src/inventory/inventory-assignment-provisioning.service';

describe('BE004 Real Concurrent Assignment Provisioning', () => {
  it('serializes overlapping warehouse assignments for one subject', async () => {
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

    let issuerAId: string | undefined;
    let issuerBId: string | undefined;
    let subjectId: string | undefined;
    let roleId: string | undefined;
    let warehouseId: string | undefined;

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
          InventoryAssignmentProvisioningService['createWarehouseAssignment']
        >
      | undefined;

    let second:
      | ReturnType<
          InventoryAssignmentProvisioningService['createWarehouseAssignment']
        >
      | undefined;

    let gateTimeout: ReturnType<typeof setTimeout> | undefined;

    try {
      // 1. Strict database identity guard.
      const db = await prismaA.$queryRaw<
        Array<{ database: string }>
      >`
        SELECT current_database() AS database
      `;

      if (db[0]?.database !== 'dayathree_be004_test') {
        throw new Error('TEST_DATABASE_GUARD_FAILED');
      }

      // 2. Require an isolated test database.
      const counts = await prismaA.$queryRaw<
        Array<{ total: number }>
      >`
        SELECT (
          (SELECT count(*) FROM users) +
          (SELECT count(*) FROM roles) +
          (SELECT count(*) FROM user_roles) +
          (SELECT count(*) FROM warehouses) +
          (SELECT count(*) FROM warehouse_staff_assignments)
        )::integer AS total
      `;

      if (counts[0]?.total !== 0) {
        throw new Error('TEST_DATABASE_NOT_EMPTY');
      }

      // 3. Create two independent administrators.
      const role = await prismaA.role.create({
        data: {
          code: 'ADMIN',
          name: 'BE004 Temporary Test Administrator',
        },
      });

      roleId = role.id;

      const adminA = await prismaA.user.create({
        data: {
          email: `be004-admin-a-${token}@example.invalid`,
          fullName: 'BE004 Administrator A',
          passwordHash: 'test-only-not-a-real-password',
          isActive: true,
        },
      });

      issuerAId = adminA.id;

      const adminB = await prismaA.user.create({
        data: {
          email: `be004-admin-b-${token}@example.invalid`,
          fullName: 'BE004 Administrator B',
          passwordHash: 'test-only-not-a-real-password',
          isActive: true,
        },
      });

      issuerBId = adminB.id;

      const subject = await prismaA.user.create({
        data: {
          email: `be004-subject-${token}@example.invalid`,
          fullName: 'BE004 Assignment Test Subject',
          passwordHash: 'test-only-not-a-real-password',
          isActive: true,
        },
      });

      subjectId = subject.id;

      await prismaA.userRole.createMany({
        data: [
          { userId: issuerAId, roleId },
          { userId: issuerBId, roleId },
        ],
      });

      const warehouse = await prismaA.warehouse.create({
        data: {
          code: `BE004-ASSIGN-${token}`,
          name: 'BE004 Assignment Test Warehouse',
        },
      });

      warehouseId = warehouse.id;

      console.log('ASSIGNMENT_TEST_FIXTURE=CREATED');

      // 4. Instrument only Transaction A.
      // The real PostgreSQL lock is acquired before the gate.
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

      const serviceA =
        new InventoryAssignmentProvisioningService(
          instrumentedDb as unknown as PrismaService,
        );

      const serviceB =
        new InventoryAssignmentProvisioningService(
          prismaB as unknown as PrismaService,
        );

      const startsAt = new Date('2026-12-10T10:00:00Z');
      const endsAt = new Date('2027-01-10T10:00:00Z');

      const commandA = {
        issuerUserId: issuerAId,
        subjectUserId: subjectId,
        warehouseId,
        startsAt,
        endsAt,
      };

      const commandB = {
        ...commandA,
        issuerUserId: issuerBId,
      };

      // 5. Start Transaction A and wait for its actual row lock.
      first = serviceA.createWarehouseAssignment(commandA);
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

      // 6. Start Transaction B against the same subject.
      second = serviceB.createWarehouseAssignment(commandB);
      void second.catch(() => undefined);

      // 7. Observe real PostgreSQL lock contention.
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

      console.log('SECOND_ASSIGNMENT_LOCK_WAIT=PASS');

      // 8. Allow Transaction A to commit.
      releaseFirst();

      const firstResult = await first;

      expect(firstResult.id).toBeTruthy();
      expect(firstResult.userId).toBe(subjectId);
      expect(firstResult.warehouseId).toBe(warehouseId);
      expect(firstResult.assignedById).toBe(issuerAId);

      console.log('FIRST_ASSIGNMENT_COMMITTED=PASS');

      // 9. Transaction B must reject the overlapping assignment.
      await expect(second).rejects.toThrow(
        'INVENTORY_ASSIGNMENT_INTERVAL_OVERLAP',
      );

      console.log('SECOND_OVERLAPPING_ASSIGNMENT_DENIED=PASS');

      // 10. Verify exact database cardinality.
      const assignments =
        await prismaA.warehouseStaffAssignment.findMany({
          where: {
            userId: subjectId,
            warehouseId,
            revokedAt: null,
          },
        });

      expect(assignments).toHaveLength(1);
      expect(assignments[0].id).toBe(firstResult.id);
      expect(assignments[0].assignedById).toBe(issuerAId);

      console.log('ASSIGNMENT_CARDINALITY_EXACTLY_ONE=PASS');

    } finally {
      if (gateTimeout !== undefined) {
        clearTimeout(gateTimeout);
      }

      // Always release the test gate before cleanup.
      releaseFirst();

      if (first) {
        await first.catch(() => undefined);
      }

      if (second) {
        await second.catch(() => undefined);
      }

      try {
        if (subjectId) {
          await prismaA.warehouseStaffAssignment.deleteMany({
            where: { userId: subjectId },
          });
        }

        const issuerIds = [issuerAId, issuerBId].filter(
          (id): id is string => Boolean(id),
        );

        if (issuerIds.length > 0) {
          await prismaA.userRole.deleteMany({
            where: { userId: { in: issuerIds } },
          });
        }

        if (roleId) {
          await prismaA.role.delete({
            where: { id: roleId },
          });
        }

        if (warehouseId) {
          await prismaA.warehouse.delete({
            where: { id: warehouseId },
          });
        }

        if (subjectId) {
          await prismaA.user.delete({
            where: { id: subjectId },
          });
        }

        if (issuerAId) {
          await prismaA.user.delete({
            where: { id: issuerAId },
          });
        }

        if (issuerBId) {
          await prismaA.user.delete({
            where: { id: issuerBId },
          });
        }

        console.log('ASSIGNMENT_TEST_FIXTURE=CLEANED');
      } finally {
        await Promise.all([
          prismaA.$disconnect(),
          prismaB.$disconnect(),
        ]);
      }
    }
  }, 30000);
});
