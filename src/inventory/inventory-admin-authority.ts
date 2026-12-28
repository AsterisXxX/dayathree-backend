import { Prisma } from '@prisma/client';

const UUID_PATTERN =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * BE004 internal administrative authority guard.
 *
 * Must execute inside the same transaction as the
 * future administrative mutation.
 *
 * The issuer ID must originate from trusted session
 * context, never from an untrusted request body.
 *
 * Role assignment locking is enforced here.
 * Full role-management locking remains a release gate.
 */
export async function assertInventoryAdministrator(
  tx: Prisma.TransactionClient,
  issuerUserId: string,
): Promise<void> {
  if (
    typeof issuerUserId !== 'string' ||
    !UUID_PATTERN.test(issuerUserId)
  ) {
    throw new Error('INVENTORY_ADMIN_DENIED');
  }

  const administrators = await tx.$queryRaw<
    Array<{ id: string }>
  >`
    SELECT u."id"
    FROM "users" AS u
    INNER JOIN "user_roles" AS ur
      ON ur."user_id" = u."id"
    INNER JOIN "roles" AS r
      ON r."id" = ur."role_id"
    WHERE u."id" = ${issuerUserId}::uuid
      AND u."is_active" = TRUE
      AND r."code" = 'ADMIN'
    FOR SHARE OF u, ur
  `;

  if (administrators.length !== 1) {
    throw new Error('INVENTORY_ADMIN_DENIED');
  }
}
