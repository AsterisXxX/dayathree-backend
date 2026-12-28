# BE004 — Authorization Cardinality Policy

Status: PROPOSED — IMPLEMENTATION PENDING

## Scope

This policy applies to warehouse STOCK_ADJUSTMENT.

It governs InventoryPermissionGrant and
WarehouseStaffAssignment.

## Permission Grant Cardinality

For one user, action, and inventory location,
no more than one grant should be eligible at
the same instant.

Historical, expired, and revoked grants remain
stored for audit purposes.

Grant eligibility requires:
- revokedAt is null
- grantedAt <= evaluation time
- expiresAt is null or > evaluation time

Overlapping eligible grants must be rejected
by provisioning.

Existing ambiguous data must fail closed during
stock authorization until remediated.

## Warehouse Assignment Cardinality

For one user and warehouse, assignment validity
periods must not overlap while unrevoked.

Assignment eligibility requires:
- revokedAt is null
- startsAt <= evaluation time
- endsAt is null or > evaluation time

Assignment history remains preserved.

Provisioning must reject overlapping periods.
Existing ambiguous data must fail closed.

## Revocation Semantics

Record revocation targets a concrete grant or
assignment ID.

Scope-wide access removal must revoke every
currently eligible record within the intended
scope, using a transactionally safe protocol.

Revoking one record must not be represented as
scope-wide removal while another eligible record
still exists.

## Concurrency Requirements

Stock transactions must hold authorization locks
until their transaction ends.

Provisioning and revocation must follow compatible
locking and serialization rules.

Validation must be repeated on transaction retry.

Concurrent duplicate provisioning must not bypass
cardinality checks.

## Database Enforcement

Do not introduce a simple permanent unique index
over user, action, and location: historical records
are intentionally retained.

Do not assume a basic unique index can prevent
overlapping assignment time ranges.

Evaluate database-level constraints and transactional
provisioning controls before enabling writes.

## Required Tests

1. Duplicate eligible grants denied.
2. Historical expired or revoked grants allowed.
3. Overlapping assignments denied.
4. Non-overlapping assignments allowed.
5. Revoking one record cannot silently claim
   scope-wide access removal.
6. Concurrent provisioning cannot create duplicates.
7. Denial causes no balance, registry, or ledger change.
8. Grant and assignment revocation retain audit history.

## Release Boundary

No production migration, inventory API activation,
or administrative provisioning endpoint is authorized
by this document.

This policy remains proposed until implemented,
tested, and reviewed.
