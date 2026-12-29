import {
  calculateStockChange,
  validateOperationCommand,
  validateTransferAcceptance,
} from './inventory-contract';

describe('BE004 Inventory Contract', () => {
  it('accepts valid operation identity', () => {
    expect(() =>
      validateOperationCommand({
        operationKey: 'stock-receipt-001',
        scopeKey: 'warehouse-001',
        requestHash: 'a'.repeat(64),
      }),
    ).not.toThrow();
  });

  it('rejects invalid request hash', () => {
    expect(() =>
      validateOperationCommand({
        operationKey: 'stock-receipt-001',
        scopeKey: 'warehouse-001',
        requestHash: 'invalid',
      }),
    ).toThrow('INVALID_REQUEST_HASH');
  });

  it('rejects operationKey exceeding varchar(150)', () => {
    expect(() =>
      validateOperationCommand({
        operationKey: 'k'.repeat(151),
        scopeKey: 'warehouse-001',
        requestHash: 'a'.repeat(64),
      }),
    ).toThrow('INVALID_OPERATION_IDENTITY');
  });

  it('rejects scopeKey exceeding varchar(150)', () => {
    expect(() =>
      validateOperationCommand({
        operationKey: 'stock-receipt-001',
        scopeKey: 's'.repeat(151),
        requestHash: 'a'.repeat(64),
      }),
    ).toThrow('INVALID_OPERATION_IDENTITY');
  });

  it('calculates a valid stock movement', () => {
    expect(
      calculateStockChange({
        onHandBefore: 10,
        heldBefore: 2,
        deltaOnHand: -3,
        deltaHeld: 0,
      }),
    ).toEqual({
      onHandAfter: 7,
      heldAfter: 2,
    });
  });

  it('rejects overselling', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: 3,
        heldBefore: 0,
        deltaOnHand: -4,
        deltaHeld: 0,
      }),
    ).toThrow('INVALID_STOCK_RESULT');
  });

  it('rejects held quantity above on-hand', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: 5,
        heldBefore: 4,
        deltaOnHand: 0,
        deltaHeld: 2,
      }),
    ).toThrow('INVALID_STOCK_RESULT');
  });

  it('rejects zero-delta movement', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: 10,
        heldBefore: 0,
        deltaOnHand: 0,
        deltaHeld: 0,
      }),
    ).toThrow('ZERO_STOCK_MOVEMENT');
  });

  it('accepts matching transfer acceptance', () => {
    expect(() =>
      validateTransferAcceptance(5, 5),
    ).not.toThrow();
  });

  it('rejects acceptance quantity mismatch', () => {
    expect(() =>
      validateTransferAcceptance(5, 1),
    ).toThrow('ACCEPTANCE_MOVEMENT_MISMATCH');
  });

  it('rejects negative starting balances', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: -1,
        heldBefore: 0,
        deltaOnHand: 2,
        deltaHeld: 0,
      }),
    ).toThrow('INVALID_STOCK_INTEGER');
  });

  it('rejects starting held above on-hand', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: 5,
        heldBefore: 6,
        deltaOnHand: 2,
        deltaHeld: 0,
      }),
    ).toThrow('INVALID_STOCK_INTEGER');
  });

  it('rejects PostgreSQL int4 overflow', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: 2147483647,
        heldBefore: 0,
        deltaOnHand: 1,
        deltaHeld: 0,
      }),
    ).toThrow('INVALID_STOCK_RESULT');
  });

  it('accepts PostgreSQL int4 maximum', () => {
    expect(
      calculateStockChange({
        onHandBefore: 2147483646,
        heldBefore: 0,
        deltaOnHand: 1,
        deltaHeld: 0,
      }),
    ).toEqual({
      onHandAfter: 2147483647,
      heldAfter: 0,
    });
  });

  it('rejects unsafe stock integers', () => {
    expect(() =>
      calculateStockChange({
        onHandBefore: Number.MAX_SAFE_INTEGER,
        heldBefore: 0,
        deltaOnHand: 1,
        deltaHeld: 0,
      }),
    ).toThrow('INVALID_STOCK_INTEGER');
  });
});
