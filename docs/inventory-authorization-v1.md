# DAYATHREE BE004 — Inventory Authorization Design

Status: PARTIALLY IMPLEMENTED — INTERNAL AUTHORIZATION ONLY (no public/admin HTTP endpoints; not approved for production)

## 1. Security Principles

- Deny all inventory mutations by default.
- Authentication does not imply inventory permission.
- Role membership does not imply unrestricted location access.
- Permissions must be scoped to individual actions and locations.
- Authorization must be checked at mutation time.
- Revocation must take effect without requiring a new login.
- Authorization must also cover idempotency replay.
- No inventory mutation API may be enabled before
  enforcement and database tests are complete.

## 2. Existing Authentication

Current roles:

- RIDER
- CHECKER

Existing authentication provides:

- User identity
- Active account status
- Staff session validation
- Role membership

MASTER_ACCOUNT is not yet implemented.

Do not create or assign new administrative roles
until provisioning and permission boundaries are defined.

## 3. Proposed InventoryPermissionGrant

Purpose:
Explicitly authorize a user to perform an inventory action
within a defined location scope.

Candidate fields:

- id
- userId
- action
- locationId
- grantedById
- grantedAt
- expiresAt (nullable)
- revokedAt (nullable)
- reason

Rules:

- Only active, unexpired, unrevoked grants are valid.
- Grant action must match the requested operation.
- Grant location must match the operation's actual location.
- Permission grants must not be self-issued.
- Grant creation and revocation require separate authority.
- Administrative grant authority is not defined in BE004 yet.
- Historical grants must remain auditable.

## 4. Proposed RiderPushcartAssignment

Purpose:
Track physical and operational responsibility for a pushcart.

Candidate fields:

- id
- riderUserId
- pushcartId
- assignedById
- startsAt
- endsAt (nullable)
- revokedAt (nullable)
- createdAt

Rules:

- Only an authorized Rider may receive a pushcart assignment.
- Assignment must be active at operation time.
- A revoked assignment is immediately invalid for new actions.
- Assignment history must remain available.
- Concurrent overlapping assignments must be prevented
  according to the operational custody policy.
- Reassignment must not bypass in-progress transfer reconciliation.
- Final policy for multiple Riders per pushcart is pending.

## 5. Proposed WarehouseStaffAssignment

Purpose:
Define warehouse operational scope for staff.

Candidate fields:

- id
- userId
- warehouseId
- assignedById
- startsAt
- endsAt (nullable)
- revokedAt (nullable)
- createdAt

Rules:

- Only active assignments grant warehouse scope.
- Warehouse scope alone is insufficient for stock adjustment.
- Permission and warehouse assignment must both be valid.
- Assignment revocation must prevent new mutations.
- Reassignment must preserve audit history.

## 6. Authorization Evaluation

A mutation is allowed only when all required conditions hold:

1. Actor identity exists.
2. User account is active.
3. Action permission is active.
4. Operation location matches permission scope.
5. Required Rider/warehouse assignment is active.
6. Relevant business-state restrictions pass.
7. The transaction still observes valid authorization
   before mutating stock.

For idempotent replay:

- Confirm the actor is active and authorized.
- Confirm operation identity and request hash match.
- Never create additional stock movements during replay.

For transaction conflicts:

- Recheck authorization in the retry/recovery path.
- Never treat a retry as permission to bypass policy.

## 7. Action Boundaries

STOCK_ADJUSTMENT:
- Requires explicit administrative permission and scope.
- RIDER or CHECKER alone is insufficient.

TRANSFER_DISPATCH:
- Requires explicit dispatch permission and source scope.

TRANSFER_RECEIPT:
- Requires RIDER identity and active pushcart assignment.
- Additional permissions may be required.

TRANSFER_VERIFICATION:
- Requires CHECKER identity and authorized verification scope.

DISCREPANCY_SETTLEMENT:
- Requires explicit settlement permission and approval evidence.

QUARANTINE_RELEASE:
- Requires explicit release permission, location scope,
  and stock eligibility checks.

## 8. Decisions Pending

1. Administrative permission provisioning authority.
2. Whether multiple Riders may share one pushcart per shift.
3. Whether Checkers may manage multiple warehouses.
4. Scope of dispatch and stock adjustment permissions.
5. Expiration and reassignment policies.
6. Required approval workflow for discrepancies.
7. Database enforcement of overlapping assignments.
8. Whether permission grants are direct-to-user or
   later supplemented by role-based permission templates.

## 9. Implementation Boundary

This document is a design proposal only.

No authorization tables have been added to Prisma.
No migration has been generated or applied.
No grants have been provisioned.
No inventory endpoint is authorized for use.

Existing InventoryTransactionService is internal-only
and not yet permission-enforced.
