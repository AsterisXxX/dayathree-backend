import {
  CatalogStockBalance,
  evaluateCatalogStock,
  getCatalogBusinessDate,
} from './catalog-availability.policy';

export interface CatalogAssignment {
  id: string;
  riderUserId: string;
  pushcartId: string;
  startsAt: Date;
  endsAt: Date | null;
  revokedAt: Date | null;
  riderActive: boolean;
  riderRoles: readonly string[];
}

export interface CatalogPushcart {
  id: string;
  code: string;
  isActive: boolean;
}

export interface CatalogBalance extends CatalogStockBalance {
  id: string;
  locationId: string;
  batchId: string;
  pushcartId: string | null;
  warehouseId: string | null;
  productId: string;
}

export interface CatalogEligibilityInput {
  now: Date;
  activeProductIds: readonly string[];
  pushcarts: readonly CatalogPushcart[];
  assignments: readonly CatalogAssignment[];
  balances: readonly CatalogBalance[];
}

export interface EligibleCatalogPushcart {
  id: string;
  code: string;
  quantities: ReadonlyMap<string, number>;
}

export interface CatalogEligibilityResult {
  businessDate: string;
  pushcarts: readonly EligibleCatalogPushcart[];
  quantities: ReadonlyMap<string, number>;
  diagnostics: {
    ambiguousAssignments: number;
    invalidAssignments: number;
    rejectedBalances: number;
    duplicateBalances: number;
  };
}

function validDate(value: unknown): value is Date {
  return value instanceof Date &&
    Number.isFinite(value.getTime());
}

function increment(
  map: Map<string, number>,
  key: string,
  amount: number,
): void {
  const next = (map.get(key) ?? 0) + amount;

  if (!Number.isSafeInteger(next) || next < 0) {
    throw new RangeError('Catalog aggregation overflow');
  }

  map.set(key, next);
}

function countKeys(
  values: readonly string[],
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const value of values) {
    increment(counts, value, 1);
  }

  return counts;
}

export function buildCatalogEligibility(
  input: CatalogEligibilityInput,
): CatalogEligibilityResult {
  const businessDate = getCatalogBusinessDate(input.now);
  const now = input.now.getTime();

  const diagnostics = {
    ambiguousAssignments: 0,
    invalidAssignments: 0,
    rejectedBalances: 0,
    duplicateBalances: 0,
  };

  const products = new Set(input.activeProductIds);
  const cartCounts = countKeys(
    input.pushcarts.map((cart) => cart.id),
  );

  const activeCarts = new Map(
    input.pushcarts
      .filter((cart) =>
        cart.isActive &&
        cartCounts.get(cart.id) === 1,
      )
      .map((cart) => [cart.id, cart]),
  );

  // Count all current assignments before filtering rider
  // or cart eligibility, so conflicts cannot be hidden.
  const currentAssignments = input.assignments.filter((row) => {
    if (
      !validDate(row.startsAt) ||
      (row.endsAt !== null &&
        (!validDate(row.endsAt) ||
          row.endsAt <= row.startsAt))
    ) {
      diagnostics.invalidAssignments++;
      return false;
    }

    return row.revokedAt === null &&
      row.startsAt.getTime() <= now &&
      (row.endsAt === null ||
        row.endsAt.getTime() > now);
  });

  const riderCounts = countKeys(
    currentAssignments.map((row) => row.riderUserId),
  );

  const assignmentCartCounts = countKeys(
    currentAssignments.map((row) => row.pushcartId),
  );

  const assignmentIdCounts = countKeys(
    currentAssignments.map((row) => row.id),
  );

  const eligible = new Map<
    string,
    {
      id: string;
      code: string;
      quantities: Map<string, number>;
    }
  >();

  for (const row of currentAssignments) {
    if (
      riderCounts.get(row.riderUserId) !== 1 ||
      assignmentCartCounts.get(row.pushcartId) !== 1 ||
      assignmentIdCounts.get(row.id) !== 1
    ) {
      diagnostics.ambiguousAssignments++;
      continue;
    }

    const cart = activeCarts.get(row.pushcartId);

    if (
      !cart ||
      !row.riderActive ||
      !row.riderRoles.includes('RIDER')
    ) {
      continue;
    }

    eligible.set(cart.id, {
      id: cart.id,
      code: cart.code,
      quantities: new Map(),
    });
  }

  const balanceIds = countKeys(
    input.balances.map((row) => row.id),
  );

  const balanceKey = (row: CatalogBalance): string =>
    JSON.stringify([
      row.locationId,
      row.batchId,
      row.bucket,
    ]);

  const balanceKeys = countKeys(
    input.balances.map(balanceKey),
  );

  const quantities = new Map<string, number>();

  for (const productId of products) {
    quantities.set(productId, 0);
  }

  for (const row of input.balances) {
    if (
      balanceIds.get(row.id) !== 1 ||
      balanceKeys.get(balanceKey(row)) !== 1
    ) {
      diagnostics.duplicateBalances++;
      continue;
    }

    const cart = row.pushcartId === null
      ? undefined
      : eligible.get(row.pushcartId);

    if (
      !cart ||
      row.warehouseId !== null ||
      !products.has(row.productId)
    ) {
      diagnostics.rejectedBalances++;
      continue;
    }

    const result = evaluateCatalogStock(
      row,
      businessDate,
    );

    if (!result.accepted) {
      diagnostics.rejectedBalances++;
      continue;
    }

    increment(
      cart.quantities,
      row.productId,
      result.availableQuantity,
    );

    increment(
      quantities,
      row.productId,
      result.availableQuantity,
    );
  }

  return {
    businessDate,
    pushcarts: [...eligible.values()].filter(
      (cart) =>
        [...cart.quantities.values()].some(
          (quantity) => quantity > 0,
        ),
    ),
    quantities,
    diagnostics,
  };
}

export interface CatalogRequestedItem {
  productId: string;
  qty: number;
}

export function findEligibleCatalogPushcarts(
  result: CatalogEligibilityResult,
  items: readonly CatalogRequestedItem[],
): { id: string; code: string }[] {
  if (items.length === 0) {
    return [];
  }

  const demand = new Map<string, number>();

  for (const item of items) {
    if (
      !result.quantities.has(item.productId) ||
      !Number.isSafeInteger(item.qty) ||
      item.qty <= 0
    ) {
      throw new RangeError('Invalid catalog demand');
    }

    increment(demand, item.productId, item.qty);
  }

  return result.pushcarts
    .filter((cart) =>
      [...demand].every(
        ([id, qty]) =>
          (cart.quantities.get(id) ?? 0) >= qty,
      ),
    )
    .map(({ id, code }) => ({ id, code }))
    .sort((a, b) =>
      a.code.localeCompare(b.code) ||
      a.id.localeCompare(b.id),
    );
}
