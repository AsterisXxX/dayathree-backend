import {
  CatalogStockBalance,
  evaluateCatalogStock,
  getBatchExpiryDate,
  getCatalogBusinessDate,
  sumCatalogAvailability,
} from './catalog-availability.policy';

const businessDate = '2026-12-31';

function balance(
  overrides: Partial<CatalogStockBalance> = {},
): CatalogStockBalance {
  return {
    quantityOnHand: 10,
    quantityHeld: 3,
    bucket: 'AVAILABLE',
    expiresAt: null,
    ...overrides,
  };
}

describe('CAT-V1 availability policy', () => {
  describe('WIB business date', () => {
    it('keeps the previous date before WIB midnight', () => {
      expect(
        getCatalogBusinessDate(
          new Date('2026-12-30T16:59:59.999Z'),
        ),
      ).toBe('2026-12-30');
    });

    it('rolls over exactly at WIB midnight', () => {
      expect(
        getCatalogBusinessDate(
          new Date('2026-12-30T17:00:00.000Z'),
        ),
      ).toBe('2026-12-31');
    });

    it('handles the new year boundary', () => {
      expect(
        getCatalogBusinessDate(
          new Date('2026-12-31T17:00:00.000Z'),
        ),
      ).toBe('2027-01-01');
    });

    it('rejects an invalid snapshot date', () => {
      expect(() =>
        getCatalogBusinessDate(new Date(NaN)),
      ).toThrow(RangeError);
    });

    it('preserves the database calendar date', () => {
      expect(
        getBatchExpiryDate(
          new Date('2026-12-31T00:00:00.000Z'),
        ),
      ).toBe('2026-12-31');
    });
  });

  describe('stock availability', () => {
    it('subtracts held stock from on-hand stock', () => {
      expect(
        evaluateCatalogStock(balance(), businessDate),
      ).toEqual({
        availableQuantity: 7,
        accepted: true,
        rejection: null,
      });
    });

    it('accepts zero stock', () => {
      expect(
        evaluateCatalogStock(
          balance({ quantityOnHand: 0, quantityHeld: 0 }),
          businessDate,
        ),
      ).toEqual({
        availableQuantity: 0,
        accepted: true,
        rejection: null,
      });
    });

    it('accepts fully held stock as zero available', () => {
      expect(
        evaluateCatalogStock(
          balance({ quantityHeld: 10 }),
          businessDate,
        ).availableQuantity,
      ).toBe(0);
    });

    it('accepts a nonexpiring batch', () => {
      expect(
        evaluateCatalogStock(
          balance({ expiresAt: null }),
          businessDate,
        ).accepted,
      ).toBe(true);
    });

    it('accepts a batch on its expiry date', () => {
      expect(
        evaluateCatalogStock(
          balance({
            expiresAt: new Date('2026-12-31T00:00:00Z'),
          }),
          businessDate,
        ).availableQuantity,
      ).toBe(7);
    });

    it('rejects a batch after its expiry date', () => {
      expect(
        evaluateCatalogStock(
          balance({
            expiresAt: new Date('2026-12-30T00:00:00Z'),
          }),
          businessDate,
        ),
      ).toEqual({
        availableQuantity: 0,
        accepted: false,
        rejection: 'EXPIRED',
      });
    });

    it('accepts a future expiry date', () => {
      expect(
        evaluateCatalogStock(
          balance({
            expiresAt: new Date('2027-01-01T00:00:00Z'),
          }),
          businessDate,
        ).accepted,
      ).toBe(true);
    });

    it('rejects invalid expiry values', () => {
      expect(
        evaluateCatalogStock(
          balance({ expiresAt: new Date(NaN) }),
          businessDate,
        ).rejection,
      ).toBe('INVALID_EXPIRY');
    });

    it.each([
      'QUARANTINE',
      'DAMAGED',
      'UNKNOWN',
      '',
    ])('excludes bucket %s', (bucket) => {
      expect(
        evaluateCatalogStock(
          balance({ bucket }),
          businessDate,
        ).rejection,
      ).toBe('INELIGIBLE_BUCKET');
    });

    it.each([
      { quantityOnHand: -1 },
      { quantityHeld: -1 },
      { quantityHeld: 11 },
      { quantityOnHand: 10.5 },
      { quantityHeld: 1.5 },
      { quantityOnHand: NaN },
      { quantityOnHand: Infinity },
      { quantityOnHand: Number.MAX_SAFE_INTEGER + 1 },
    ])('rejects invalid balance %j', (overrides) => {
      expect(
        evaluateCatalogStock(
          balance(overrides),
          businessDate,
        ),
      ).toEqual({
        availableQuantity: 0,
        accepted: false,
        rejection: 'INVALID_BALANCE',
      });
    });

    it.each([
      '2026-02-30',
      '2026-13-01',
      '2026-1-1',
      'invalid',
    ])('rejects invalid business date %s', (date) => {
      expect(() =>
        evaluateCatalogStock(balance(), date),
      ).toThrow(RangeError);
    });
  });

  describe('aggregation', () => {
    it('returns zero for an empty collection', () => {
      expect(sumCatalogAvailability([])).toBe(0);
    });

    it('sums accepted balances only', () => {
      const results = [
        evaluateCatalogStock(balance(), businessDate),
        evaluateCatalogStock(
          balance({ quantityOnHand: 8, quantityHeld: 2 }),
          businessDate,
        ),
        evaluateCatalogStock(
          balance({ bucket: 'QUARANTINE' }),
          businessDate,
        ),
      ];

      expect(sumCatalogAvailability(results)).toBe(13);
    });

    it('rejects unsafe aggregation overflow', () => {
      expect(() =>
        sumCatalogAvailability([
          {
            availableQuantity: Number.MAX_SAFE_INTEGER,
            accepted: true,
            rejection: null,
          },
          {
            availableQuantity: 1,
            accepted: true,
            rejection: null,
          },
        ]),
      ).toThrow(RangeError);
    });

    it('rejects an invalid accepted quantity', () => {
      expect(() =>
        sumCatalogAvailability([
          {
            availableQuantity: -1,
            accepted: true,
            rejection: null,
          },
        ]),
      ).toThrow(RangeError);
    });
  });
});
