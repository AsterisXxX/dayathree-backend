const assert = require('node:assert/strict');

function moveBucket(available, quarantined, quantity) {
  assert(Number.isSafeInteger(available) && available >= 0);
  assert(Number.isSafeInteger(quarantined) && quarantined >= 0);
  assert(Number.isSafeInteger(quantity) && quantity > 0);
  assert(quantity <= quarantined);

  const nextAvailable = available + quantity;
  const nextQuarantined = quarantined - quantity;

  assert(Number.isSafeInteger(nextAvailable));
  assert.equal(
    nextAvailable + nextQuarantined,
    available + quarantined
  );

  return {
    available: nextAvailable,
    quarantined: nextQuarantined,
    movements: [
      { bucket: 'QUARANTINED', deltaOnHand: -quantity },
      { bucket: 'AVAILABLE', deltaOnHand: quantity },
    ],
  };
}

function outstanding(dispatched, accepted, returned, resolved) {
  const values = [dispatched, accepted, returned, resolved];

  for (const value of values) {
    assert(Number.isSafeInteger(value) && value >= 0);
  }

  const remaining = dispatched - accepted - returned - resolved;
  assert(remaining >= 0, 'Reconciliation exceeds dispatched quantity');

  return remaining;
}

const released = moveBucket(20, 5, 3);

assert.equal(released.available, 23);
assert.equal(released.quarantined, 2);
assert.equal(
  released.movements.reduce((sum, m) => sum + m.deltaOnHand, 0),
  0
);
console.log('BUCKET_CONSERVATION=PASS');

assert.throws(() => moveBucket(20, 5, 6));
assert.throws(() => moveBucket(20, 5, 0));
console.log('INVALID_BUCKET_RELEASE=REJECTED');

assert.equal(outstanding(28, 25, 2, 0), 1);
assert.equal(outstanding(28, 25, 2, 1), 0);
assert.equal(outstanding(28, 0, 28, 0), 0);
console.log('TRANSFER_RECONCILIATION=PASS');

assert.throws(() => outstanding(28, 25, 2, 2));
console.log('OVER_SETTLEMENT=REJECTED');

console.log('INVENTORY_INVARIANTS_CHECK=PASS');
