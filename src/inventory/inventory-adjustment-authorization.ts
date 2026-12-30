import { Prisma } from '@prisma/client';

/**
 * BE004 warehouse adjustment authorization.
 *
 * Must run inside the inventory transaction.
 * Denies all pushcart adjustments pending a separate policy.
 *
 * Permission provisioning is not implemented here.
 */
export async function assertStockAdjustmentAuthorized(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  locationId: string,
  at: Date = new Date(),
): Promise<void> {
  if (!actorUserId || !locationId) {
    throw new Error('INVENTORY_AUTHORIZATION_DENIED');
  }

  const actor = await tx.user.findUnique({
    where: { id: actorUserId },
    select: { isActive: true },
  });

  if (!actor?.isActive) {
    throw new Error('INVENTORY_ACTOR_NOT_ACTIVE');
  }

  // Coordinate stock adjustments with future administrative
  // grant/assignment mutations for this authorization subject.
  //
  // Administrative writers must acquire a conflicting FOR UPDATE
  // lock on the same users row before changing permissions.
  //
  // Recheck activity as part of the locked query: the earlier
  // findUnique result alone is not sufficient under concurrency.
  const lockedUsers = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "users"
    WHERE "id" = ${actorUserId}::uuid
      AND "is_active" = TRUE
    FOR SHARE
  `;

  if (lockedUsers.length !== 1) {
    throw new Error('INVENTORY_ACTOR_NOT_ACTIVE');
  }

  const location = await tx.inventoryLocation.findUnique({
    where: { id: locationId },
    select: {
      warehouseId: true,
      pushcartId: true,
      warehouse: {
        select: { isActive: true },
      },
    },
  });

  if (
    !location ||
    !location.warehouseId ||
    location.pushcartId ||
    !location.warehouse?.isActive
  ) {
    throw new Error('INVENTORY_SCOPE_NOT_AUTHORIZED');
  }

  // Coordinate with future warehouse deactivation using the same
  // lock order: actor user -> warehouse -> grant -> assignment.
  const lockedWarehouses = await tx.$queryRaw<
    Array<{ id: string }>
  >`
    SELECT "id"
    FROM "warehouses"
    WHERE "id" = ${location.warehouseId}::uuid
      AND "is_active" = TRUE
    FOR SHARE
  `;

  if (lockedWarehouses.length !== 1) {
    throw new Error('INVENTORY_SCOPE_NOT_AUTHORIZED');
  }

  const effectiveAt = at instanceof Date ? at : new Date(at);

  const grants = await tx.inventoryPermissionGrant.findMany({
    where: {
      userId: actorUserId,
      action: 'STOCK_ADJUSTMENT',
      locationId,
      revokedAt: null,
      grantedAt: { lte: effectiveAt },
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: effectiveAt } },
      ],
    },
    orderBy: { id: 'asc' },
      take: 2,
      select: { id: true },
  });

  if (grants.length !== 1) {
    throw new Error('INVENTORY_PERMISSION_DENIED');
  }

  const effectiveIso = effectiveAt.toISOString();
  const lockedGrants = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id"
    FROM "inventory_permission_grants"
    WHERE "id" = ${grants[0].id}::uuid
      AND "user_id" = ${actorUserId}::uuid
      AND "action" = 'STOCK_ADJUSTMENT'::"InventoryPermissionAction"
      AND "location_id" = ${locationId}::uuid
      AND "revoked_at" IS NULL
      AND "granted_at" <= (${effectiveIso}::timestamptz AT TIME ZONE 'UTC')
      AND (
        "expires_at" IS NULL
        OR "expires_at" > (${effectiveIso}::timestamptz AT TIME ZONE 'UTC')
      )
    FOR SHARE
  `;

  if (lockedGrants.length !== 1) {
    throw new Error('INVENTORY_PERMISSION_DENIED');
  }

  const assignments =
    await tx.warehouseStaffAssignment.findMany({
      where: {
        userId: actorUserId,
        warehouseId: location.warehouseId,
        revokedAt: null,
        startsAt: { lte: effectiveAt },
        OR: [
          { endsAt: null },
          { endsAt: { gt: effectiveAt } },
        ],
      },
      orderBy: { id: 'asc' },
      take: 2,
      select: { id: true },
    });

  if (assignments.length !== 1) {
    throw new Error('INVENTORY_WAREHOUSE_SCOPE_DENIED');
  }

  const lockedAssignments = await tx.$queryRaw<
    Array<{ id: string }>
  >`
    SELECT "id"
    FROM "warehouse_staff_assignments"
    WHERE "id" = ${assignments[0].id}::uuid
      AND "user_id" = ${actorUserId}::uuid
      AND "warehouse_id" = ${location.warehouseId}::uuid
      AND "revoked_at" IS NULL
      AND "starts_at" <= (${effectiveIso}::timestamptz AT TIME ZONE 'UTC')
      AND (
        "ends_at" IS NULL
        OR "ends_at" > (${effectiveIso}::timestamptz AT TIME ZONE 'UTC')
      )
    FOR SHARE
  `;

  if (lockedAssignments.length !== 1) {
    throw new Error(
      'INVENTORY_WAREHOUSE_SCOPE_DENIED',
    );
  }
}
