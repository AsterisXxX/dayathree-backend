import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryGrantProvisioningService } from './inventory-grant-provisioning.service';

describe('BE004 Internal Grant Provisioning', () => {
  const issuerUserId = '11111111-1111-4111-8111-111111111111';
  const subjectUserId = '22222222-2222-4222-8222-222222222222';
  const locationId = '33333333-3333-4333-8333-333333333333';
  const startsAt = new Date('2026-12-09T10:00:00Z');
  const endsAt = new Date('2026-12-10T10:00:00Z');

  const command = () => ({
    issuerUserId,
    subjectUserId,
    locationId,
    startsAt,
    endsAt,
    reason: 'Approved warehouse inventory access',
  });

  function makeService() {
    const rawQuery = jest.fn()
      .mockResolvedValueOnce([{ id: issuerUserId }])
      .mockResolvedValueOnce([{ id: subjectUserId }])
      .mockResolvedValueOnce([{ id: 'test-warehouse' }]);

    const locationFind = jest.fn().mockResolvedValue({
      warehouseId: 'test-warehouse',
      pushcartId: null,
      warehouse: { isActive: true },
    });

    const overlapFind = jest.fn().mockResolvedValue(null);

    const grantCreate = jest.fn().mockResolvedValue({
      id: 'created-grant',
    });

    const tx = {
      $queryRaw: rawQuery,
      inventoryLocation: { findUnique: locationFind },
      inventoryPermissionGrant: {
        findFirst: overlapFind,
        create: grantCreate,
      },
    };

    const transaction = jest.fn(
      async (callback: (client: typeof tx) => Promise<unknown>) =>
        callback(tx),
    );

    const service = new InventoryGrantProvisioningService({
      $transaction: transaction,
    } as unknown as PrismaService);

    return {
      service,
      transaction,
      rawQuery,
      locationFind,
      overlapFind,
      grantCreate,
    };
  }

  it('rejects malformed command without opening a transaction', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createAdjustmentGrant({
        ...command(),
        subjectUserId: 'invalid',
      }),
    ).rejects.toThrow('INVENTORY_GRANT_INVALID_COMMAND');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects self-provisioning', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createAdjustmentGrant({
        ...command(),
        subjectUserId: issuerUserId,
      }),
    ).rejects.toThrow('INVENTORY_ADMIN_SELF_GRANT_DENIED');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects self-provisioning with mixed-case UUIDs', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createAdjustmentGrant({
        ...command(),
        subjectUserId: '11111111-1111-4111-8111-11111111111A',
        issuerUserId: '11111111-1111-4111-8111-11111111111a',
      }),
    ).rejects.toThrow('INVENTORY_ADMIN_SELF_GRANT_DENIED');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects inactive or unauthorized administrator', async () => {
    const { service, rawQuery, grantCreate } = makeService();
    rawQuery.mockReset().mockResolvedValue([]);

    await expect(
      service.createAdjustmentGrant(command()),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');

    expect(grantCreate).not.toHaveBeenCalled();
  });

  it('rejects overlapping grant intervals', async () => {
    const { service, overlapFind, grantCreate } = makeService();
    overlapFind.mockResolvedValue({ id: 'existing-grant' });

    await expect(
      service.createAdjustmentGrant(command()),
    ).rejects.toThrow('INVENTORY_GRANT_INTERVAL_OVERLAP');

    expect(grantCreate).not.toHaveBeenCalled();
  });

  it('rejects invalid time interval', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.createAdjustmentGrant({
        ...command(),
        endsAt: startsAt,
      }),
    ).rejects.toThrow('INVENTORY_GRANT_INVALID_COMMAND');

    expect(transaction).not.toHaveBeenCalled();
  });

  it('creates a grant after admin and subject locks', async () => {
    const {
      service,
      transaction,
      rawQuery,
      overlapFind,
      grantCreate,
    } = makeService();

    const result =
      await service.createAdjustmentGrant(command());

    expect(result.id).toBe('created-grant');

    expect(transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      }),
    );

    expect(rawQuery).toHaveBeenCalledTimes(3);

    const issuerSQL = rawQuery.mock.calls[0][0].join(' ');
    const subjectSQL = rawQuery.mock.calls[1][0].join(' ');
    const warehouseSQL = rawQuery.mock.calls[2][0].join(' ');

    expect(issuerSQL).toMatch(/FOR\s+SHARE\s+OF\s+u,\s*ur/i);
    expect(subjectSQL).toMatch(/FROM\s+"users"/i);
    expect(subjectSQL).toMatch(/FOR\s+UPDATE/i);
    expect(warehouseSQL).toMatch(/FROM\s+"warehouses"/i);
    expect(warehouseSQL).toMatch(/FOR\s+SHARE/i);

    expect(overlapFind).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: subjectUserId,
          action: 'STOCK_ADJUSTMENT',
          locationId,
          revokedAt: null,
          grantedAt: { lt: endsAt },
        }),
      }),
    );

    expect(grantCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: subjectUserId,
        grantedById: issuerUserId,
        grantedAt: startsAt,
        expiresAt: endsAt,
      }),
    });

    expect(
      rawQuery.mock.invocationCallOrder[2],
    ).toBeLessThan(
      overlapFind.mock.invocationCallOrder[0],
    );

    expect(
      overlapFind.mock.invocationCallOrder[0],
    ).toBeLessThan(
      grantCreate.mock.invocationCallOrder[0],
    );
  });
});
