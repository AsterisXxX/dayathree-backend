# DAYATHREE — Inventory Domain v1

Status: DRAFT — pending domain and migration review
Branch: feat/be004-inventory-foundation
Baseline: 4670e24

## 1. Scope

Inventory foundation for Kopi Kuy:

- Product and SKU master data
- Warehouse and pushcart identity
- Batch and expiry tracking
- Stock movement audit trail
- Warehouse-to-pushcart stock transfer
- Rider receipt and Checker verification

## 2. Proposed Entities

### Product
- id: UUID primary key
- sku: unique business identifier
- name: product name
- isActive: active/inactive
- createdAt, updatedAt

### Warehouse
- id: UUID primary key
- code: unique warehouse code
- name: warehouse name
- isActive
- createdAt, updatedAt

### Pushcart
- id: UUID primary key
- code: unique pushcart code
- isActive
- createdAt, updatedAt

### InventoryBatch
- Product reference
- Batch/production code
- Expiry date
- Quantity and storage location
- Availability/verification state

### StockMovement
- Product and batch reference
- Source and destination
- Movement type and quantity
- Actor, reason and reference
- Timestamp and audit metadata

### StockTransfer
- Warehouse and destination pushcart
- Status and responsible actors
- Preparation, receipt and verification timestamps
- Immutable transaction reference

### StockTransferItem
- Transfer and product/batch reference
- Prepared, received and verified quantities
- Discrepancy information

### StockVerification
- Transfer or inventory reference
- Checker identity
- Verification result
- Discrepancy, reason and timestamp

## 3. Security and Consistency

- All staff inventory APIs require valid sessions.
- Role checks must be combined with resource ownership.
- Stock cannot become negative.
- Mutations must be atomic and idempotent.
- Every confirmed mutation requires an audit trail.
- Stock received by Rider stays unavailable until
  the required verification is completed.
- FEFO should guide batch selection where applicable.

## 4. Open Design Decisions

- Which item types require batch and expiry tracking?
- What is the authoritative unit for each SKU?
- How are Rider-to-pushcart assignments represented?
- Can a pushcart change assigned Rider during a shift?
- Which Checker actions require Master Account approval?
- What event makes transferred stock available for sale?
- How are stock differences and rejected items handled?

## 5. Implementation Gates

1. Review domain and business rules.
2. Review Prisma schema and generated SQL.
3. Apply migration to development PostgreSQL.
4. Test constraints, transactions and rollback.
5. Implement authorized NestJS APIs.
6. Run security and regression tests.
7. Integrate the verified APIs into Flutter.
8. Commit and push the reviewed implementation.

No database migration is authorized by this draft.

## 6. Inventory Invariants — Proposed

### 6.1 Quantity and Units
- Each product has one authoritative base inventory unit.
- Quantities are non-negative integers in base units.
- Pack/carton conversion must be explicit if supported.
- A product cannot silently change its base unit
  after inventory transactions exist.

### 6.2 Batch and Expiration
- Batch-tracked products require a production/batch code.
- Expiration dates belong to inventory batches.
- FEFO selection prioritizes earliest valid expiry.
- Expired stock must not become sellable automatically.
- Non-batch products may require a separate policy.

### 6.3 Stock Availability
- Physical stock and sellable stock are distinct.
- Prepared transfers do not create sellable cart stock.
- Rider receipt records actual quantities.
- Checker verification determines whether stock
  can become available for sale.
- Pending, rejected and expired stock is not sellable.

### 6.4 Movement Integrity
- Every confirmed stock mutation produces an audit event.
- Movement quantities must be positive.
- Source stock cannot become negative.
- Transfers must not create duplicate inventory.
- Transfer completion and ledger changes are atomic.
- Retry of the same business operation must not
  apply stock movements twice.

### 6.5 Authorization
- RIDER actions require active session and assignment
  to the relevant pushcart.
- CHECKER actions require active session and
  explicitly granted operational scope.
- MASTER_ACCOUNT permissions remain pending
  role design and policy implementation.
- Authentication alone never grants inventory access.

### 6.6 Concurrency
- Concurrent transfers must not oversubtract stock.
- Concurrent verification requests must not
  activate the same stock twice.
- Use database transactions and appropriate
  locking or conditional updates.
- Idempotency keys must be scoped and unique.

### 6.7 Audit Trail
- Record actor, action, timestamp, resource reference,
  quantity change and reason where applicable.
- Record before/after values for authorized corrections.
- Do not expose sensitive session credentials in logs.

## 7. Design Status

All invariants above are engineering proposals
derived from the SOW operational requirements.

They are not yet accepted business policy,
database constraints or implemented functionality.

Prisma schema and SQL migration require separate
review before database changes are applied.

## 8. Proposed Inventory Data Architecture

### 8.1 Product
Product stores SKU identity, product name, base inventory
unit, active status, and timestamps.

The authoritative base unit must be defined before
transactional inventory implementation.

### 8.2 InventoryBatch
InventoryBatch represents production or expiry identity.

A batch belongs to one product and may be distributed
across multiple inventory locations.

Batch identity does not directly represent current
stock quantity.

### 8.3 InventoryLocation
InventoryLocation represents a physical or logical
inventory location, such as a warehouse or pushcart.

Warehouse and pushcart master records may reference
an inventory location.

### 8.4 StockBalance
StockBalance represents the quantity of one product
and batch at one location.

The final balance structure must distinguish stock
available for sale from stock awaiting verification.

Non-negative quantity constraints must be enforced
at the database level, not only in API validation.

### 8.5 StockMovement
StockMovement records confirmed inventory changes
with immutable references to the business operation,
actor, reason, quantity, location, and batch.

Movement recording and balance changes must occur
within the same database transaction.

### 8.6 Transfer Lifecycle
Proposed lifecycle:

DRAFT
  -> PREPARED
  -> RECEIVED
  -> VERIFIED
  -> COMPLETED

Rejection, discrepancy, and cancellation transitions
require separate business rules.

A transfer must not increase sellable stock before
the required receipt and verification are complete.

### 8.7 Pending Implementation Decisions
- Final product base units and conversions.
- Whether all inventory products use batches.
- Physical versus reserved/pending balance model.
- Rider assignment and pushcart ownership.
- Checker authorization scope.
- Master Account post-shift correction policy.
- Transfer cancellation and discrepancy resolution.

These remain proposed and are not approved schema
or finalized business policy.

## 9. Transfer Quantity and Reconciliation Invariants

Status: DESIGN REVIEW — not yet implemented or migrated.

### 9.1 Quantity semantics

- preparedQuantity: quantity allocated during preparation.
- dispatchedQuantity: actual quantity leaving the warehouse.
- receivedQuantity: physical quantity reported at destination.
- verifiedQuantity: quantity accepted after verification.
- Null quantities mean the stage has not yet been recorded.
- Zero quantities represent an explicitly recorded zero.

### 9.2 Required integrity rules

- preparedQuantity >= 0.
- Non-null dispatchedQuantity >= 0.
- Non-null receivedQuantity >= 0.
- Non-null verifiedQuantity >= 0.
- Dispatched quantity must not exceed prepared quantity without
  an authorized, auditable preparation revision.
- A discrepancy does not automatically become stock loss.
- Expired batches must not become sellable inventory.
- Transfer completion requires accounting for every dispatched unit.

### 9.3 Inventory lifecycle

DRAFT:
- No physical stock movement.
- Transfer data may be prepared.

PREPARED:
- Warehouse stock is reserved using quantityHeld.
- Reservation must not exceed available stock.
- No destination stock is credited.

IN_TRANSIT:
- Dispatch is recorded once.
- Warehouse on-hand and held quantities are reduced atomically.
- Dispatched goods remain accountable through the transfer.
- Destination stock is not yet sellable.

RECEIVED:
- Actual received quantities are recorded.
- Differences remain visible and unresolved.

VERIFIED:
- Authorized Checker verification is recorded.
- Verified quantities are not automatically equivalent to
  all dispatched quantities.
- Any remaining discrepancy requires explicit resolution.

COMPLETED:
- All dispatched quantities must be reconciled.
- Crediting destination inventory must be idempotent.
- No unresolved in-transit quantity may remain.

CANCELLED / REJECTED:
- Before dispatch: release reservations atomically.
- After dispatch: require a separate approved return or
  discrepancy-resolution process.
- Status changes alone must never silently restore stock.

### 9.4 Reconciliation equation

For each dispatched transfer item:

dispatched_quantity
  = accepted_destination_quantity
  + returned_source_quantity
  + approved_discrepancy_resolution_quantity
  + outstanding_quantity

All quantities on the right must be nonnegative.

The accepted, returned, resolved, and outstanding quantities
must represent mutually exclusive physical/accounting outcomes.

receivedQuantity and verifiedQuantity are observations or
approvals, not additional additive stock buckets.

### 9.5 Atomicity and audit

- Balance updates and corresponding ledger entries must commit
  in one PostgreSQL transaction.
- The transfer operation needs an idempotency boundary.
- Stock movements must use unique event keys.
- Concurrent reservations must not oversell stock.
- Every stock adjustment needs an authorized actor and reason.
- Ledger history must not be editable through operational APIs.
- Rider-to-pushcart assignment must be validated before receipt.
- Checker role and warehouse scope must be validated.
- Completion and reversal must be independently testable.

### 9.6 Open design gates

Before migration:

1. Decide how returns and discrepancy resolutions are stored.
2. Define the exact point when destination stock is credited.
3. Define how pending/received stock remains unsellable.
4. Define whether dispatchedQuantity may exceed preparedQuantity
   through an explicit revision workflow.
5. Define the Rider-pushcart assignment model.
6. Define allowed state transitions and actor permissions.
7. Design database CHECK constraints and reconciliation tests.

No migration or production enablement is authorized by this
design note alone.

## 10. Transfer Discrepancy Resolution Design

Status: PROPOSED — pending implementation review.

### 10.1 Storage decision

Use a separate StockTransferResolution model to record
individual transfer discrepancy resolutions.

Proposed fields:

- id: unique resolution identifier.
- transferItemId: associated transfer item.
- resolutionType: classification of resolution.
- quantity: positive integer quantity.
- reason: mandatory explanation.
- approvedById: authorized approving user.
- requestKey: unique identity of the resolution request.
- settlementOperationKey: nullable reference to the
  InventoryOperation that settles the resolution.
- PENDING, APPROVED and REJECTED resolutions must not
  have a settlementOperationKey.
- SETTLED resolutions must reference a completed
  InventoryOperation with the appropriate operation type.
- createdAt: resolution timestamp.

Proposed resolution types:

- RETURNED_TO_SOURCE
- APPROVED_DISCREPANCY

Accepted destination quantity remains part of the verified
transfer process and must not be counted twice.

### 10.2 Reconciliation

For each dispatched transfer item:

outstanding =
    dispatched
    - accepted_destination
    - returned_source
    - approved_discrepancy

A completed transfer requires outstanding = 0.

Negative outstanding values are invalid.

Resolution records must not double-count the same physical
units or allow duplicate stock credits.

### 10.3 Atomicity

- Every resolution must have an idempotency boundary.
- Return-to-source stock credits and ledger writes must
  commit atomically.
- Approved discrepancies must preserve actor, reason,
  quantity, and audit evidence.
- Resolution records must not be silently overwritten.
- Reversals require explicit compensating operations.
- Completion must be protected against concurrent writes.

### 10.4 Remaining design requirements

Before migration or operational enablement:

1. Define approval permissions and warehouse scope.
2. Define the handling of damaged and expired returns.
3. Decide how stock pending verification is represented.
4. Define settlement timestamps and lifecycle transitions.
5. Define source and destination ledger linkage.
6. Define concurrency and duplicate-request tests.
7. Determine whether resolution records need a status
   before approval and settlement.
8. Define the physical custody of goods during transit.

This section documents a proposed design, not an
implemented database or service guarantee.

## 11. Stock Transit Accounting Contract

Status: DESIGN REVIEW — not yet implemented or migrated.

### 11.1 Stock ownership and transit

- PREPARED reserves warehouse inventory.
- Reservation increases quantityHeld, not quantityOnHand.
- Dispatch atomically reduces warehouse quantityOnHand
  and releases the corresponding reservation.
- Dispatched units remain accountable through transfer items.
- Receipt alone does not make units sellable.
- Verified quantities become eligible for destination credit
  only through an idempotent, authorized settlement.
- Destination stock must not be credited twice.
- Expired or otherwise blocked batches remain unsellable.

### 11.2 Outstanding accounting

Per transfer item:

outstanding =
  dispatchedQuantity
  - acceptedSettledQuantity
  - returnedSettledQuantity
  - discrepancySettledQuantity

Outstanding must never be negative.

Approval alone does not count as settlement.

Received and verified quantities represent observations
and decisions, not independent additive inventory buckets.

Discrepancy settlement must explicitly classify the
accounting outcome. It is not automatically a physical
return, a sale, or a confirmed loss.

### 11.3 Conservation and reconciliation

For each dispatched batch, every unit must remain attributable
to one mutually exclusive outcome:

- Still outstanding in transit/reconciliation.
- Accepted into destination inventory.
- Physically returned and settled at source.
- Resolved through an authorized discrepancy adjustment.

The system must preserve an auditable explanation for
adjustments and physical losses.

### 11.4 Transaction boundaries

All balance, ledger, and transfer state changes must be
atomic within PostgreSQL transactions.

Required guards:

- Row locking or equivalent concurrency protection.
- Idempotency for dispatch, receipt, settlement, and reversal.
- Authorization and scope validation.
- No negative available inventory.
- No completion while outstanding units remain.
- No silent transfer cancellation after dispatch.
- Explicit compensation rather than ledger rewriting.

### 11.5 Database constraints to design

- InventoryLocation: exactly one warehouse or pushcart.
- StockBalance: onHand >= 0.
- StockBalance: held >= 0 and held <= onHand.
- StockMovement: before/after values consistent with deltas.
- StockMovement: nonnegative before/after balances.
- StockMovement: at least one delta nonzero.
- StockTransferItem: all non-null quantities >= 0.
- StockTransferResolution: quantity > 0.
- Resolution status and settledAt must agree.

Cross-row conservation, actor authorization, lifecycle
transitions and transaction idempotency require additional
service/database design, not CHECK constraints alone.

### 11.6 Remaining blockers before migration

1. Confirm how settled accepted quantity is recorded.
2. Confirm whether verifiedQuantity always equals the amount
   finally credited to destination inventory.
3. Define how returned goods are inspected and quarantined.
4. Decide whether approval and settlement require separate actors.
5. Confirm Rider-to-pushcart assignment.
6. Design stock ledger linkage for every settlement.
7. Produce and inspect final migration SQL.
8. Add negative, concurrent and duplicate-request tests.

Do not enable production stock mutation based solely on
this document.

## 12. Return Settlement and Zero Acceptance

Status: DESIGN REVIEW — not yet implemented or migrated.

### 12.1 Zero acceptance

- StockTransferAcceptance must have quantity > 0.
- If no destination stock is accepted, no acceptance
  record is created.
- Zero acceptance is not equivalent to a missing receipt.
- Completion requires all dispatched units to be
  reconciled through settled returns or discrepancy
  resolutions.
- An accepted quantity of zero must not cause a
  fictitious destination credit.
- The absence of an acceptance record cannot alone prove
  that zero acceptance was verified; the verified
  transfer state and quantity must also be checked.

### 12.2 Return to source

- RETURNED_TO_SOURCE requires an actual physical return.
- Approval alone does not restore warehouse stock.
- Physical return receipt must be confirmed before
  settlement can be completed.
- Return settlement must be idempotent.
- Returned quantity must not exceed outstanding quantity.
- A settled return must be traceable to its transfer item,
  actor, operation key and stock ledger records.

### 12.3 Condition of returned goods

- Returned goods require condition and expiration checks.
- Damaged or expired goods must not automatically become
  sellable warehouse inventory.
- A separate quarantine/non-sellable mechanism may be
  required before enabling return settlement.
- Batch identity must be preserved.
- Returned goods must not silently modify the original
  dispatch ledger event.

### 12.4 Approved discrepancies

- APPROVED_DISCREPANCY does not mean physical return.
- Approval requires an authorized actor and reason.
- Settlement needs explicit accounting evidence.
- Discrepancy settlement cannot create stock.
- Compensating entries must be used for later corrections.

### 12.5 Outstanding quantities

For each transfer item:

outstanding =
    dispatchedQuantity
    - acceptedSettledQuantity
    - returnedSettledQuantity
    - discrepancySettledQuantity

Completion requires outstanding = 0.

Only SETTLED resolutions count toward returned or
discrepancy-settled quantities.

PENDING, APPROVED and REJECTED resolutions do not
decrease outstanding quantity.

### 12.6 Remaining implementation gates

Before implementing return APIs:

1. Define physical return confirmation fields.
2. Define quarantine versus sellable stock accounting.
3. Define return receipt authorization and scope.
4. Define the idempotent return ledger operation.
5. Define rules for expired and damaged batch handling.
6. Test zero acceptance and full-return scenarios.
7. Test concurrent settlement and duplicate requests.
8. Ensure completion checks aggregate settled outcomes
   within a transaction-safe boundary.

This document does not authorize direct inventory mutation.

## 13. Atomic Stock Operations and Idempotency

Status: DESIGN REVIEW — not yet implemented or migrated.

### 13.1 Atomic balance mutation

Every stock operation must execute as one PostgreSQL
transaction containing:

1. Authorization and operational scope validation.
2. Operation idempotency claim or verification.
3. Locking of affected balances and business records.
4. Quantity and lifecycle precondition checks.
5. All required stock balance updates.
6. Corresponding StockMovement ledger insertions.
7. Transfer, acceptance, or resolution state updates.
8. Atomic commit or complete rollback.

No partial stock operation may be committed.

### 13.2 Quarantine release

For a release of Q units:

- Source: QUARANTINED balance decreases by Q.
- Destination: AVAILABLE balance increases by Q.
- Both balances belong to the same location and batch.
- Both movements share the same operationKey.
- Each movement has a distinct eventKey.
- Total physical quantity remains unchanged.
- The source held quantity must remain zero.
- Expired or otherwise blocked batches cannot be released.
- Release requires authorized inspection evidence.

### 13.3 Operation-level idempotency

A unique StockMovement.eventKey prevents duplication of
one individual ledger entry, but not necessarily duplication
of an entire multi-entry stock operation.

Proposed solution: operation-level idempotency registry.

Registry responsibilities:

- Unique operationKey.
- Operation type and scoped business target.
- Stable request payload fingerprint.
- Completion result or replay reference.
- Conflict detection for reused keys with changed inputs.

The operation claim and stock mutations must be committed
atomically. A failed transaction must not leave a committed
operation claim without a corresponding outcome.

An already completed matching operation returns its
recorded result without applying balances again.

A reused operation key with different inputs must be
rejected as a conflict.

### 13.4 Concurrency

- Lock all affected rows in a deterministic order.
- Prevent two concurrent requests from overspending
  the same AVAILABLE quantity.
- Prevent concurrent duplicate transfer settlements.
- Validate outstanding quantities within the same
  transaction that records settlement.
- Treat unique constraint conflicts as expected
  concurrency outcomes.
- Define retry handling for deadlock/serialization errors.
- Do not read-check-write without appropriate locking
  or conditional updates.

### 13.5 Ledger integrity

- Persist before, delta and after quantities.
- All ledger entries must match committed balance changes.
- Do not edit or delete historical entries through APIs.
- Use compensating operations for corrections.
- Couple every multi-entry operation with one shared
  operationKey and individually unique eventKeys.
- Preserve actor, scope and reason/evidence.

### 13.6 Remaining design gates

Before any stock mutation endpoint is enabled:

1. Select idempotency registry schema and lifecycle.
2. Define canonical payload fingerprint rules.
3. Define locking for nonexistent destination balance rows.
4. Define accepted retry behavior and failure recovery.
5. Design tests for concurrent duplicate requests.
6. Design tests for partial failure and rollback.
7. Define authorization for quarantine releases.
8. Validate the full operation against PostgreSQL.

The current JavaScript invariant tests do not prove
database-level concurrency or exactly-once effects.
