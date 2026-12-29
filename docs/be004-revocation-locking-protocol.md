# BE004 — Concurrent Authorization Revocation Protocol

Status: PARTIALLY IMPLEMENTED — INTERNAL LOCKING ONLY (warehouse deactivation & admin role-change locking policy still open)

## 1. Scope

Applies initially to warehouse STOCK_ADJUSTMENT.

Covers:
- InventoryPermissionGrant
- WarehouseStaffAssignment
- InventoryTransactionService
- Idempotent replay
- P2002 recovery
- Concurrent revocation

Does not enable inventory HTTP endpoints.

## 2. Security Invariant

A stock adjustment cannot commit using authorization
that was revoked before the operation acquired its
authorization locks.

If adjustment obtains its authorization locks first,
a conflicting revocation must not complete until
the adjustment transaction releases those locks.

Once revocation commits, subsequent new operations
and replays must be denied.

## 3. Authorization Locking

Proposed lock order:

1. Actor and inventory location validation.
2. Matching permission-grant row.
3. Matching warehouse-assignment row.
4. Revalidation of grant and assignment.
5. Operation registry lookup.
6. Stock mutation and movement creation.

Candidate SQL:
SELECT ... FROM inventory_permission_grants
WHERE ... FOR SHARE;

SELECT ... FROM warehouse_staff_assignments
WHERE ... FOR SHARE;

The selected rows must be valid at operation time.

The same rows remain locked until transaction end.

Never lock an arbitrary grant when multiple matching
grants exist without deterministic selection.

## 4. Revocation

Grant revocation:
- Requires separate administrative authorization.
- Targets a concrete grant ID.
- Updates revoked_at in a database transaction.
- Must not bypass row-lock conflict semantics.
- Must not physically delete audit history.

Assignment revocation:
- Targets a concrete assignment ID.
- Updates revoked_at in a database transaction.
- Must respect the same concurrency protocol.

Never grant permission merely because an actor has
RIDER or CHECKER role.

## 5. Isolation and Retry

Normal stock transaction currently uses SERIALIZABLE.

P2002 recovery currently uses a separate transaction.

Both paths must enforce equivalent authorization
and locking guarantees.

A serialization failure must trigger bounded retry
of the complete authorization and stock operation,
not merely the final write.

Retries must use fresh authorization decisions.

## 6. Required Concurrency Scenarios

A. Revocation commits before adjustment starts:
   adjustment denied.

B. Adjustment locks permission first:
   revocation waits until adjustment finishes.

C. Revocation locks permission first:
   adjustment waits or encounters a retryable
   transaction failure; no unauthorized commit.

D. Grant revoked during idempotent replay:
   replay must follow the authorization protocol.

E. Warehouse assignment revoked concurrently:
   same safety expectations as grant revocation.

F. Multiple eligible permission grants:
   deterministic authorization behavior.

G. Deadlock or serialization failure:
   no partial balance, registry or ledger writes.

## 7. Non-Goals

This step does not implement:
- Administrative grant provisioning
- Rider-pushcart custody policies
- Transfer lifecycle
- Overlapping assignment prevention
- Public inventory endpoints

## 8. Release Gate

Do not enable stock-adjustment endpoints until:
- Locking is implemented on all required paths.
- Revocation path uses a compatible protocol.
- Concurrency integration tests pass.
- Actor and location authorization are verified.
- No ledger or stock inconsistencies remain.
