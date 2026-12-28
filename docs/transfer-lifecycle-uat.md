# Transfer Lifecycle — UAT Checklist

**Target branch:** `feat/be004-inventory-foundation`  
**Environment:** isolated UAT database only. Do not run these cases against production.

## Preconditions
- Create an active warehouse and pushcart, each with an inventory location.
- Create an active product and at least three batches with distinct expiry dates.
- Seed AVAILABLE balances at the warehouse location.
- Grant the test users `TRANSFER_DISPATCH`, `TRANSFER_RECEIPT`, `TRANSFER_VERIFICATION`, and `DISCREPANCY_SETTLEMENT` on the appropriate locations.
- Use unique operation keys per scenario.

## Happy path
1. Prepare a transfer for a product quantity spanning at least two batches.
2. Confirm allocation follows earliest expiry first; batches without expiry are last.
3. Confirm prepare reserves stock by increasing `quantity_held` without reducing `quantity_on_hand`.
4. Dispatch once; confirm source on-hand and held quantities both decrease by the dispatched quantity.
5. Receive each transfer item at the pushcart; confirm the transfer moves to RECEIVED.
6. Verify exact quantities; confirm the transfer moves to VERIFIED.
7. Settle; confirm destination AVAILABLE balances increase by verified quantities, one acceptance and one movement per positive item, and status becomes COMPLETED.

## Negative and concurrency cases
- Insufficient available stock: prepare fails and leaves no transfer, operation, reservation, or ledger residue.
- Expired batches are not allocated.
- Duplicate operation key with a different payload is rejected.
- Repeated dispatch with the same operation key does not dispatch twice.
- Dispatch without a valid source-location grant is denied.
- Receive and verify without their destination-location grants are denied.
- Receive quantity greater than dispatched is rejected.
- Verify quantity greater than received is rejected.
- A discrepancy requires a reason; current settlement intentionally blocks any item whose verified quantity differs from dispatched quantity until a resolution workflow is implemented.
- Concurrent prepare/dispatch/settle requests must not create negative stock, duplicate movements, or duplicate acceptance.
- Repeated receive/verify calls after state transition are rejected rather than silently applied.

## Regression checks
- Existing BE004 products, warehouses, pushcarts, batches, balances, movements, grants, warehouse assignments, and adjustments remain available.
- Existing inventory API routes and authorization behavior remain unchanged.
- Verify ledger before/after quantities reconcile with every transfer stock mutation.

## Release gate
Record the UAT database snapshot, actor IDs, request/response payloads, operation keys, and ledger evidence. Do not deploy to production until UAT passes and discrepancy-resolution behavior is explicitly accepted or implemented.
