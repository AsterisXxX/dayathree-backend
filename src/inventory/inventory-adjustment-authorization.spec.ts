import { Prisma } from '@prisma/client';
import { assertStockAdjustmentAuthorized } from './inventory-adjustment-authorization';

describe('BE004 Warehouse Adjustment Authorization', () => {
  const now = new Date('2026-12-09T10:00:00Z');
  const actorUserId = 'test-actor';
  const locationId = 'test-location';

  const makeTx = () => {
    const userFind = jest.fn().mockResolvedValue({
      isActive: true,
    });

    const locationFind = jest.fn().mockResolvedValue({
      warehouseId: 'test-warehouse',
      pushcartId: null,
      warehouse: { isActive: true },
    });

    const grantFind = jest.fn().mockResolvedValue([
      { id: 'test-grant' },
    ]);

    const assignmentFind = jest.fn().mockResolvedValue([
      { id: 'test-assignment' },
    ]);

    const rawQuery = jest.fn().mockResolvedValue([
      { id: 'test-locked-row' },
    ]);

    const tx = {
      $queryRaw: rawQuery,
      user: { findUnique: userFind },
      inventoryLocation: { findUnique: locationFind },
      inventoryPermissionGrant: { findMany: grantFind },
      warehouseStaffAssignment: {
        findMany: assignmentFind,
      },
    } as unknown as Prisma.TransactionClient;

    return {
      tx,
      userFind,
      locationFind,
      grantFind,
      assignmentFind,
    };
  };

  it('rejects a missing actor', async () => {
    const { tx, userFind } = makeTx();

    await expect(
      assertStockAdjustmentAuthorized(
        tx, '', locationId, now,
      ),
    ).rejects.toThrow('INVENTORY_AUTHORIZATION_DENIED');

    expect(userFind).not.toHaveBeenCalled();
  });

  it('rejects inactive actors', async () => {
    const { tx, userFind, grantFind } = makeTx();
    userFind.mockResolvedValue({ isActive: false });

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow('INVENTORY_ACTOR_NOT_ACTIVE');

    expect(grantFind).not.toHaveBeenCalled();
  });

  it('denies pushcart adjustment', async () => {
    const { tx, locationFind, grantFind } = makeTx();

    locationFind.mockResolvedValue({
      warehouseId: null,
      pushcartId: 'test-pushcart',
      warehouse: null,
    });

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow('INVENTORY_SCOPE_NOT_AUTHORIZED');

    expect(grantFind).not.toHaveBeenCalled();
  });

  it('rejects actors without an active grant', async () => {
    const { tx, grantFind, assignmentFind } = makeTx();
    grantFind.mockResolvedValue([]);

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

    expect(assignmentFind).not.toHaveBeenCalled();
  });

  it('rejects actors without warehouse assignment', async () => {
    const { tx, assignmentFind } = makeTx();
    assignmentFind.mockResolvedValue([]);

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow(
      'INVENTORY_WAREHOUSE_SCOPE_DENIED',
    );
  });

  it('accepts matching active grant and assignment', async () => {
    const { tx, grantFind, assignmentFind } = makeTx();

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).resolves.toBeUndefined();

    expect(grantFind).toHaveBeenCalledWith({
      where: {
        userId: actorUserId,
        action: 'STOCK_ADJUSTMENT',
        locationId,
        revokedAt: null,
        grantedAt: { lte: now },
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: now } },
        ],
      },
      orderBy: { id: 'asc' },
      take: 2,
      select: { id: true },
    });

    expect(assignmentFind).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: actorUserId,
          warehouseId: 'test-warehouse',
          revokedAt: null,
        }),
      }),
    );
  });

  it('rejects multiple eligible permission grants', async () => {
    const { tx, grantFind, assignmentFind } = makeTx();

    grantFind.mockResolvedValue([
      { id: 'grant-one' },
      { id: 'grant-two' },
    ]);

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow('INVENTORY_PERMISSION_DENIED');

    expect(assignmentFind).not.toHaveBeenCalled();
    expect(grantFind).toHaveBeenCalledWith(
      expect.objectContaining({ take: 2 }),
    );
  });

  it('rejects multiple eligible warehouse assignments', async () => {
    const { tx, assignmentFind } = makeTx();

    assignmentFind.mockResolvedValue([
      { id: 'assignment-one' },
      { id: 'assignment-two' },
    ]);

    await expect(
      assertStockAdjustmentAuthorized(
        tx, actorUserId, locationId, now,
      ),
    ).rejects.toThrow(
      'INVENTORY_WAREHOUSE_SCOPE_DENIED',
    );

    expect(assignmentFind).toHaveBeenCalledWith(
      expect.objectContaining({ take: 2 }),
    );
  });


  it('locks the target user before checking permission grants and assignments', async () => {
    const {
      tx,
      grantFind,
      assignmentFind,
    } = makeTx();

    const rawQuery = tx.$queryRaw as jest.Mock;

    await assertStockAdjustmentAuthorized(
      tx,
      actorUserId,
      locationId,
      now,
    );

    const statements = rawQuery.mock.calls.map(
      (call: unknown[]) => {
        const template = call[0];

        return Array.isArray(template)
          ? template.join(' ')
          : String(template);
      },
    );

    // Expected order:
    // 1. Target user's coordination row.
    // 2. Active warehouse coordination row.
    // 3. Eligible permission-grant row.
    // 4. Eligible warehouse-assignment row.
    expect(statements).toHaveLength(4);

    expect(statements[0]).toMatch(
      /FROM\s+"users"/i,
    );
    expect(statements[0]).toMatch(
      /FOR\s+SHARE/i,
    );

    expect(statements[1]).toMatch(
      /FROM\s+"warehouses"/i,
    );
    expect(statements[1]).toMatch(
      /FOR\s+SHARE/i,
    );

    expect(statements[2]).toMatch(
      /FROM\s+"inventory_permission_grants"/i,
    );
    expect(statements[2]).toMatch(
      /FOR\s+SHARE/i,
    );

    expect(statements[3]).toMatch(
      /FROM\s+"warehouse_staff_assignments"/i,
    );
    expect(statements[3]).toMatch(
      /FOR\s+SHARE/i,
    );

    expect(
      grantFind.mock.invocationCallOrder[0],
    ).toBeGreaterThan(
      rawQuery.mock.invocationCallOrder[0],
    );

    expect(
      assignmentFind.mock.invocationCallOrder[0],
    ).toBeGreaterThan(
      rawQuery.mock.invocationCallOrder[0],
    );

    console.log(
      'BE004_TARGET_USER_LOCK_ORDER=PASS',
    );
  });

});
