import {
  buildCatalogEligibility,
  findEligibleCatalogPushcarts,
  CatalogAssignment,
  CatalogBalance,
  CatalogEligibilityInput,
} from './catalog-eligibility.engine';

const now = new Date('2026-12-31T04:00:00Z');

function assignment(
  patch: Partial<CatalogAssignment> = {},
): CatalogAssignment {
  return {
    id: 'assignment-1',
    riderUserId: 'rider-1',
    pushcartId: 'cart-1',
    startsAt: new Date('2026-12-31T00:00:00Z'),
    endsAt: null,
    revokedAt: null,
    riderActive: true,
    riderRoles: ['RIDER'],
    ...patch,
  };
}

function balance(
  patch: Partial<CatalogBalance> = {},
): CatalogBalance {
  return {
    id: 'balance-1',
    locationId: 'location-1',
    batchId: 'batch-1',
    pushcartId: 'cart-1',
    warehouseId: null,
    productId: 'product-1',
    quantityOnHand: 10,
    quantityHeld: 2,
    bucket: 'AVAILABLE',
    expiresAt: new Date('2026-12-31T00:00:00Z'),
    ...patch,
  };
}

function input(
  patch: Partial<CatalogEligibilityInput> = {},
): CatalogEligibilityInput {
  return {
    now,
    activeProductIds: ['product-1', 'product-2'],
    pushcarts: [
      { id: 'cart-1', code: 'C01', isActive: true },
      { id: 'cart-2', code: 'C02', isActive: true },
    ],
    assignments: [assignment()],
    balances: [balance()],
    ...patch,
  };
}

function secondAssignment(): CatalogAssignment {
  return assignment({
    id: 'assignment-2',
    riderUserId: 'rider-2',
    pushcartId: 'cart-2',
  });
}

describe('CAT-V1 eligibility engine', () => {
  it('aggregates available stock and preserves zero products', () => {
    const result = buildCatalogEligibility(input());

    expect(result.businessDate).toBe('2026-12-31');
    expect(result.quantities.get('product-1')).toBe(8);
    expect(result.quantities.get('product-2')).toBe(0);
    expect(result.pushcarts).toHaveLength(1);
  });

  it('accepts assignment starting exactly now', () => {
    const result = buildCatalogEligibility(input({
      assignments: [assignment({ startsAt: now })],
    }));

    expect(result.pushcarts).toHaveLength(1);
  });

  it.each([
    { startsAt: new Date('2027-01-01T00:00:00Z') },
    { endsAt: now },
    { endsAt: new Date('2026-12-31T03:00:00Z') },
    { revokedAt: now },
    { riderActive: false },
    { riderRoles: ['CHECKER'] },
    { riderRoles: [] },
    { startsAt: new Date('invalid') },
    { endsAt: new Date('2026-12-30T00:00:00Z') },
  ])('excludes invalid or ineligible assignment %#', (patch) => {
    const result = buildCatalogEligibility(input({
      assignments: [assignment(patch)],
    }));

    expect(result.pushcarts).toHaveLength(0);
    expect(result.quantities.get('product-1')).toBe(0);
  });

  it('excludes inactive cart', () => {
    const result = buildCatalogEligibility(input({
      pushcarts: [
        { id: 'cart-1', code: 'C01', isActive: false },
      ],
    }));

    expect(result.pushcarts).toHaveLength(0);
  });

  it('excludes overlapping assignments on one cart', () => {
    const result = buildCatalogEligibility(input({
      assignments: [
        assignment(),
        assignment({
          id: 'assignment-2',
          riderUserId: 'rider-2',
        }),
      ],
    }));

    expect(result.pushcarts).toHaveLength(0);
    expect(result.diagnostics.ambiguousAssignments).toBe(2);
  });

  it('excludes one rider assigned to multiple carts', () => {
    const result = buildCatalogEligibility(input({
      assignments: [
        assignment(),
        assignment({
          id: 'assignment-2',
          pushcartId: 'cart-2',
        }),
      ],
    }));

    expect(result.pushcarts).toHaveLength(0);
  });

  it('does not hide conflicts behind inactive rider filters', () => {
    const result = buildCatalogEligibility(input({
      assignments: [
        assignment(),
        assignment({
          id: 'assignment-2',
          riderUserId: 'rider-2',
          riderActive: false,
        }),
      ],
    }));

    expect(result.pushcarts).toHaveLength(0);
  });

  it('ignores historical assignments when checking overlaps', () => {
    const result = buildCatalogEligibility(input({
      assignments: [
        assignment(),
        assignment({
          id: 'historical',
          endsAt: now,
        }),
      ],
    }));

    expect(result.pushcarts).toHaveLength(1);
  });

  it.each([
    { warehouseId: 'warehouse-1', pushcartId: null },
    { warehouseId: 'warehouse-1' },
    { pushcartId: 'cart-2' },
    { productId: 'inactive-product' },
    { bucket: 'QUARANTINE' },
    { bucket: 'DAMAGED' },
    { expiresAt: new Date('2026-12-30T00:00:00Z') },
    { quantityOnHand: -1 },
    { quantityHeld: 11 },
    { quantityHeld: 10 },
  ])('excludes unavailable balance %#', (patch) => {
    const result = buildCatalogEligibility(input({
      balances: [balance(patch)],
    }));

    expect(result.quantities.get('product-1')).toBe(0);
    expect(result.pushcarts).toHaveLength(0);
  });

  it('aggregates distinct batches', () => {
    const result = buildCatalogEligibility(input({
      balances: [
        balance(),
        balance({
          id: 'balance-2',
          batchId: 'batch-2',
          quantityOnHand: 5,
          quantityHeld: 0,
        }),
      ],
    }));

    expect(result.quantities.get('product-1')).toBe(13);
  });

  it('excludes duplicate balance IDs', () => {
    const result = buildCatalogEligibility(input({
      balances: [balance(), balance()],
    }));

    expect(result.quantities.get('product-1')).toBe(0);
    expect(result.diagnostics.duplicateBalances).toBe(2);
  });

  it('excludes duplicate logical balance keys', () => {
    const result = buildCatalogEligibility(input({
      balances: [
        balance(),
        balance({ id: 'different-id' }),
      ],
    }));

    expect(result.quantities.get('product-1')).toBe(0);
  });

  it('rejects unsafe aggregate overflow', () => {
    expect(() => buildCatalogEligibility(input({
      balances: [
        balance({
          quantityOnHand: Number.MAX_SAFE_INTEGER,
          quantityHeld: 0,
        }),
        balance({
          id: 'balance-2',
          batchId: 'batch-2',
        }),
      ],
    }))).toThrow(RangeError);
  });

  it('returns zero stock for an empty inventory', () => {
    const result = buildCatalogEligibility(input({
      balances: [],
    }));

    expect(result.quantities.get('product-1')).toBe(0);
    expect(result.pushcarts).toHaveLength(0);
  });

  it('does not confuse aggregate stock with cart feasibility', () => {
    const result = buildCatalogEligibility(input({
      assignments: [assignment(), secondAssignment()],
      balances: [
        balance(),
        balance({
          id: 'balance-2',
          locationId: 'location-2',
          pushcartId: 'cart-2',
          productId: 'product-2',
          batchId: 'batch-2',
        }),
      ],
    }));

    expect(result.quantities.get('product-1')).toBe(8);
    expect(result.quantities.get('product-2')).toBe(8);

    expect(findEligibleCatalogPushcarts(result, [
      { productId: 'product-1', qty: 1 },
      { productId: 'product-2', qty: 1 },
    ])).toEqual([]);
  });

  it('returns only carts fulfilling every requested item', () => {
    const result = buildCatalogEligibility(input({
      balances: [
        balance(),
        balance({
          id: 'balance-2',
          batchId: 'batch-2',
          productId: 'product-2',
        }),
      ],
    }));

    expect(findEligibleCatalogPushcarts(result, [
      { productId: 'product-1', qty: 8 },
      { productId: 'product-2', qty: 2 },
    ])).toEqual([{ id: 'cart-1', code: 'C01' }]);
  });

  it('combines duplicate requested products', () => {
    const result = buildCatalogEligibility(input());

    expect(findEligibleCatalogPushcarts(result, [
      { productId: 'product-1', qty: 5 },
      { productId: 'product-1', qty: 4 },
    ])).toEqual([]);
  });

  it.each([0, -1, 1.5, Infinity, NaN])(
    'rejects invalid demand %s',
    (qty) => {
      expect(() => findEligibleCatalogPushcarts(
        buildCatalogEligibility(input()),
        [{ productId: 'product-1', qty }],
      )).toThrow(RangeError);
    },
  );

  it('rejects unknown requested products', () => {
    expect(() => findEligibleCatalogPushcarts(
      buildCatalogEligibility(input()),
      [{ productId: 'unknown', qty: 1 }],
    )).toThrow(RangeError);
  });

  it('does not offer carts for empty demand', () => {
    expect(findEligibleCatalogPushcarts(
      buildCatalogEligibility(input()),
      [],
    )).toEqual([]);
  });
});
