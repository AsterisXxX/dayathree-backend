export type InventoryAction =
  | 'STOCK_ADJUSTMENT'
  | 'TRANSFER_DISPATCH'
  | 'TRANSFER_RECEIPT'
  | 'TRANSFER_VERIFICATION'
  | 'DISCREPANCY_SETTLEMENT'
  | 'QUARANTINE_RELEASE';

export type InventoryActor = {
  userId: string;
  isActive: boolean;
  roles: readonly string[];
};

export type InventoryAuthorizationInput = {
  actor: InventoryActor | null;
  action: InventoryAction;
  locationId: string;
};

export type InventoryAuthorizationDecision = {
  allowed: false;
  reason:
    | 'AUTHENTICATION_REQUIRED'
    | 'INACTIVE_ACTOR'
    | 'INVALID_LOCATION'
    | 'PERMISSION_NOT_CONFIGURED';
};

/**
 * BE004 foundation policy.
 *
 * All inventory mutations remain denied until:
 * 1. Action permissions are explicitly defined.
 * 2. Location assignments can be verified.
 * 3. Transaction services enforce the policy.
 *
 * This is not yet wired to InventoryTransactionService.
 */
export function evaluateInventoryAuthorization(
  input: InventoryAuthorizationInput,
): InventoryAuthorizationDecision {
  if (!input.actor?.userId?.trim()) {
    return {
      allowed: false,
      reason: 'AUTHENTICATION_REQUIRED',
    };
  }

  if (!input.actor.isActive) {
    return {
      allowed: false,
      reason: 'INACTIVE_ACTOR',
    };
  }

  if (!input.locationId?.trim()) {
    return {
      allowed: false,
      reason: 'INVALID_LOCATION',
    };
  }

  return {
    allowed: false,
    reason: 'PERMISSION_NOT_CONFIGURED',
  };
}
