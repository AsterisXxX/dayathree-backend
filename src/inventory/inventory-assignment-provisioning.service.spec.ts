import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryAssignmentProvisioningService } from './inventory-assignment-provisioning.service';

describe('BE004 Warehouse Assignment Provisioning', () => {
  const issuerUserId = '11111111-1111-4111-8111-111111111111';
  const subjectUserId = '22222222-2222-4222-8222-222222222222';
  const warehouseId = '33333333-3333-4333-8333-333333333333';

  const startsAt = new Date('2026-12-10T10:00:00Z');
  const endsAt = new Date('2026-12-11T10:00:00Z');

  const command = () => ({
    issuerUserId,
    subjectUserId,
    warehouseId,
    startsAt,
    endsAt,
  });

  function makeService() {
    const rawQuery = jest.fn()
      .mockResolvedValueOnce([{ id: issuerUserId }])
      .mockResolvedValueOnce([{ id: subjectUserId }])
      .mockResolvedValueOnce([{ id: warehouseId }]);

    const overlapFind = jest.fn().mockResolvedValue(null);

    const assignmentCreate = jest.fn().mockResolvedValue({
      id: 'created-assignment',
    });

    const tx = {
      $queryRaw: rawQuery,
      warehouseStaffAssignment: {
        findFirst: overlapFind,
        create: assignmentCreate,
      },
    };

    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    const service = new InventoryAssignmentProvisioningService({
      $transaction: transaction,
    } as unknown as PrismaService);

    return {
      service,
      transaction,
      rawQuery,
      overlapFind,
      assignmentCreate,
    };
  }

  it('rejects malformed command without transaction', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createWarehouseAssignment({
        ...command(),
        warehouseId: 'invalid',
      }),
    ).rejects.toThrow(
      'INVENTORY_ASSIGNMENT_INVALID_COMMAND',
    );

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects self-assignment', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createWarehouseAssignment({
        ...command(),
        subjectUserId: issuerUserId,
      }),
    ).rejects.toThrow(
      'INVENTORY_ADMIN_SELF_ASSIGNMENT_DENIED',
    );

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects self-assignment with mixed-case UUIDs', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createWarehouseAssignment({
        ...command(),
        subjectUserId: '11111111-1111-4111-8111-11111111111A',
        issuerUserId: '11111111-1111-4111-8111-11111111111a',
      }),
    ).rejects.toThrow(
      'INVENTORY_ADMIN_SELF_ASSIGNMENT_DENIED',
    );

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects unauthorized administrator', async () => {
    const { service, rawQuery, assignmentCreate } =
      makeService();

    rawQuery.mockReset().mockResolvedValue([]);

    await expect(
      service.createWarehouseAssignment(command()),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');

    expect(rawQuery).toHaveBeenCalledTimes(1);
    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it('rejects inactive subject', async () => {
    const { service, rawQuery, assignmentCreate } =
      makeService();

    rawQuery.mockReset()
      .mockResolvedValueOnce([{ id: issuerUserId }])
      .mockResolvedValueOnce([]);

    await expect(
      service.createWarehouseAssignment(command()),
    ).rejects.toThrow(
      'INVENTORY_ASSIGNMENT_SUBJECT_DENIED',
    );

    expect(rawQuery).toHaveBeenCalledTimes(2);
    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it('rejects inactive warehouse', async () => {
    const { service, rawQuery, assignmentCreate } =
      makeService();

    rawQuery.mockReset()
      .mockResolvedValueOnce([{ id: issuerUserId }])
      .mockResolvedValueOnce([{ id: subjectUserId }])
      .mockResolvedValueOnce([]);

    await expect(
      service.createWarehouseAssignment(command()),
    ).rejects.toThrow(
      'INVENTORY_ASSIGNMENT_WAREHOUSE_DENIED',
    );

    expect(rawQuery).toHaveBeenCalledTimes(3);
    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it('rejects overlapping assignment intervals', async () => {
    const { service, overlapFind, assignmentCreate } =
      makeService();

    overlapFind.mockResolvedValue({
      id: 'existing-assignment',
    });

    await expect(
      service.createWarehouseAssignment(command()),
    ).rejects.toThrow(
      'INVENTORY_ASSIGNMENT_INTERVAL_OVERLAP',
    );

    expect(overlapFind).toHaveBeenCalledWith({
      where: {
        userId: subjectUserId,
        warehouseId,
        revokedAt: null,
        startsAt: { lt: endsAt },
        OR: [
          { endsAt: null },
          { endsAt: { gt: startsAt } },
        ],
      },
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    expect(assignmentCreate).not.toHaveBeenCalled();
  });

  it('creates assignment after admin, subject and warehouse locks', async () => {
    const {
      service,
      transaction,
      rawQuery,
      overlapFind,
      assignmentCreate,
    } = makeService();

    const result =
      await service.createWarehouseAssignment(command());

    expect(result.id).toBe('created-assignment');

    expect(transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      }),
    );

    expect(rawQuery).toHaveBeenCalledTimes(3);

    const adminSQL = rawQuery.mock.calls[0][0].join(' ');
    const subjectSQL = rawQuery.mock.calls[1][0].join(' ');
    const warehouseSQL = rawQuery.mock.calls[2][0].join(' ');

    expect(adminSQL).toMatch(/FOR\s+SHARE\s+OF\s+u,\s*ur/i);
    expect(subjectSQL).toMatch(/FROM\s+"users"/i);
    expect(subjectSQL).toMatch(/FOR\s+UPDATE/i);
    expect(warehouseSQL).toMatch(/FROM\s+"warehouses"/i);
    expect(warehouseSQL).toMatch(/FOR\s+SHARE/i);

    expect(assignmentCreate).toHaveBeenCalledWith({
      data: {
        userId: subjectUserId,
        warehouseId,
        assignedById: issuerUserId,
        startsAt,
        endsAt,
      },
    });

    expect(
      rawQuery.mock.invocationCallOrder[2],
    ).toBeLessThan(
      overlapFind.mock.invocationCallOrder[0],
    );

    expect(
      overlapFind.mock.invocationCallOrder[0],
    ).toBeLessThan(
      assignmentCreate.mock.invocationCallOrder[0],
    );

    console.log('ASSIGNMENT_LOCK_ORDER=PASS');
  });

  it('supports open-ended assignments', async () => {
    const { service, overlapFind, assignmentCreate } =
      makeService();

    await service.createWarehouseAssignment({
      ...command(),
      endsAt: null,
    });

    expect(overlapFind).toHaveBeenCalledWith({
      where: {
        userId: subjectUserId,
        warehouseId,
        revokedAt: null,
        OR: [
          { endsAt: null },
          { endsAt: { gt: startsAt } },
        ],
      },
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    expect(assignmentCreate).toHaveBeenCalled();
  });

  it('rejects invalid assignment interval', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createWarehouseAssignment({
        ...command(),
        endsAt: startsAt,
      }),
    ).rejects.toThrow(
      'INVENTORY_ASSIGNMENT_INVALID_COMMAND',
    );

    expect(transaction).not.toHaveBeenCalled();
  });
});
