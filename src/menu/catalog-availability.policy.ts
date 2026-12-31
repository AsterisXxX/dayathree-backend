export const CATALOG_TIME_ZONE = 'Asia/Jakarta';

export type AvailabilityRejection =
  | 'INVALID_BALANCE'
  | 'INELIGIBLE_BUCKET'
  | 'INVALID_EXPIRY'
  | 'EXPIRED';

export interface CatalogStockBalance {
  quantityOnHand: number;
  quantityHeld: number;
  bucket: string;
  expiresAt: Date | null;
}

export interface AvailabilityResult {
  availableQuantity: number;
  accepted: boolean;
  rejection: AvailabilityRejection | null;
}

function isValidDate(value: unknown): value is Date {
  return value instanceof Date &&
    Number.isFinite(value.getTime());
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return isValidDate(date) &&
    date.toISOString().slice(0, 10) === value;
}

export function getCatalogBusinessDate(now: Date): string {
  if (!isValidDate(now)) {
    throw new RangeError('Invalid catalog snapshot date');
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CATALOG_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const part = (type: string): string => {
    const value = parts.find((entry) => entry.type === type);

    if (!value) {
      throw new RangeError('Missing calendar date component');
    }

    return value.value;
  };

  const result =
    `${part('year')}-${part('month')}-${part('day')}`;

  if (!isCalendarDate(result)) {
    throw new RangeError('Invalid catalog business date');
  }

  return result;
}

/**
 * Prisma @db.Date represents a calendar date.
 * Preserve its UTC date components rather than treating
 * midnight UTC as the actual expiry instant.
 */
export function getBatchExpiryDate(
  expiresAt: Date,
): string {
  if (!isValidDate(expiresAt)) {
    throw new RangeError('Invalid batch expiry date');
  }

  const value = expiresAt.toISOString().slice(0, 10);

  if (!isCalendarDate(value)) {
    throw new RangeError('Invalid batch expiry calendar date');
  }

  return value;
}

function reject(
  rejection: AvailabilityRejection,
): AvailabilityResult {
  return {
    availableQuantity: 0,
    accepted: false,
    rejection,
  };
}

export function evaluateCatalogStock(
  balance: CatalogStockBalance,
  businessDate: string,
): AvailabilityResult {
  if (!isCalendarDate(businessDate)) {
    throw new RangeError('Invalid catalog business date');
  }

  const { quantityOnHand, quantityHeld } = balance;

  if (
    !Number.isSafeInteger(quantityOnHand) ||
    !Number.isSafeInteger(quantityHeld) ||
    quantityOnHand < 0 ||
    quantityHeld < 0 ||
    quantityHeld > quantityOnHand
  ) {
    return reject('INVALID_BALANCE');
  }

  if (balance.bucket !== 'AVAILABLE') {
    return reject('INELIGIBLE_BUCKET');
  }

  if (balance.expiresAt !== null) {
    if (!isValidDate(balance.expiresAt)) {
      return reject('INVALID_EXPIRY');
    }

    let expiryDate: string;

    try {
      expiryDate = getBatchExpiryDate(balance.expiresAt);
    } catch {
      return reject('INVALID_EXPIRY');
    }

    if (expiryDate < businessDate) {
      return reject('EXPIRED');
    }
  }

  return {
    availableQuantity: quantityOnHand - quantityHeld,
    accepted: true,
    rejection: null,
  };
}

export function sumCatalogAvailability(
  results: readonly AvailabilityResult[],
): number {
  let total = 0;

  for (const result of results) {
    if (!result.accepted) {
      continue;
    }

    if (
      !Number.isSafeInteger(result.availableQuantity) ||
      result.availableQuantity < 0
    ) {
      throw new RangeError('Invalid accepted availability');
    }

    total += result.availableQuantity;

    if (!Number.isSafeInteger(total)) {
      throw new RangeError('Catalog availability overflow');
    }
  }

  return total;
}
