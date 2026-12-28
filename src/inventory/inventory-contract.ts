export type InventoryOperationCommand = {
  operationKey: string;
  requestHash: string;
  scopeKey: string;
};

export type StockQuantityChange = {
  onHandBefore: number;
  heldBefore: number;
  deltaOnHand: number;
  deltaHeld: number;
};

export type StockQuantityResult = {
  onHandAfter: number;
  heldAfter: number;
};

export function validateOperationCommand(
  command: InventoryOperationCommand,
): void {
  if (
    typeof command.operationKey !== 'string' ||
    !command.operationKey.trim() ||
    command.operationKey.length > 150 ||
    typeof command.scopeKey !== 'string' ||
    !command.scopeKey.trim() ||
    command.scopeKey.length > 150
  ) {
    throw new Error('INVALID_OPERATION_IDENTITY');
  }

  if (!/^[a-f0-9]{64}$/.test(command.requestHash)) {
    throw new Error('INVALID_REQUEST_HASH');
  }
}

export function calculateStockChange(
  change: StockQuantityChange,
): StockQuantityResult {
  const values = [
    change.onHandBefore,
    change.heldBefore,
    change.deltaOnHand,
    change.deltaHeld,
  ];

  if (!values.every(Number.isSafeInteger)) {
    throw new Error('INVALID_STOCK_INTEGER');
  }

  const INT4_MIN = -2147483648;
  const INT4_MAX = 2147483647;

  if (
    values.some(
      (value) => value < INT4_MIN || value > INT4_MAX,
    ) ||
    change.onHandBefore < 0 ||
    change.heldBefore < 0 ||
    change.heldBefore > change.onHandBefore
  ) {
    throw new Error('INVALID_STOCK_INTEGER');
  }

  if (
    change.deltaOnHand === 0 &&
    change.deltaHeld === 0
  ) {
    throw new Error('ZERO_STOCK_MOVEMENT');
  }

  const onHandAfter =
    change.onHandBefore + change.deltaOnHand;

  const heldAfter =
    change.heldBefore + change.deltaHeld;

  if (
    !Number.isSafeInteger(onHandAfter) ||
    !Number.isSafeInteger(heldAfter) ||
    onHandAfter < 0 ||
    onHandAfter > INT4_MAX ||
    heldAfter < 0 ||
    heldAfter > INT4_MAX ||
    heldAfter > onHandAfter
  ) {
    throw new Error('INVALID_STOCK_RESULT');
  }

  return { onHandAfter, heldAfter };
}

export function validateTransferAcceptance(
  acceptedQuantity: number,
  movementDelta: number,
): void {
  if (
    !Number.isSafeInteger(acceptedQuantity) ||
    acceptedQuantity <= 0 ||
    movementDelta !== acceptedQuantity
  ) {
    throw new Error('ACCEPTANCE_MOVEMENT_MISMATCH');
  }
}
