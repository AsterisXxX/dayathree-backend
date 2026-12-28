import {
  evaluateInventoryAuthorization,
  InventoryAction,
} from './inventory-authorization';

describe('BE004 Inventory Authorization Foundation', () => {
  const locationId =
    '00000000-0000-4000-8000-000000000001';

  const actions: InventoryAction[] = [
    'STOCK_ADJUSTMENT',
    'TRANSFER_DISPATCH',
    'TRANSFER_RECEIPT',
    'TRANSFER_VERIFICATION',
    'DISCREPANCY_SETTLEMENT',
    'QUARANTINE_RELEASE',
  ];

  it('rejects unauthenticated actors', () => {
    expect(
      evaluateInventoryAuthorization({
        actor: null,
        action: 'STOCK_ADJUSTMENT',
        locationId,
      }),
    ).toEqual({
      allowed: false,
      reason: 'AUTHENTICATION_REQUIRED',
    });
  });

  it('rejects inactive actors', () => {
    expect(
      evaluateInventoryAuthorization({
        actor: {
          userId: 'test-user',
          isActive: false,
          roles: ['CHECKER'],
        },
        action: 'STOCK_ADJUSTMENT',
        locationId,
      }).reason,
    ).toBe('INACTIVE_ACTOR');
  });

  it('rejects invalid location scope', () => {
    expect(
      evaluateInventoryAuthorization({
        actor: {
          userId: 'test-user',
          isActive: true,
          roles: ['CHECKER'],
        },
        action: 'STOCK_ADJUSTMENT',
        locationId: '',
      }).reason,
    ).toBe('INVALID_LOCATION');
  });

  it.each(['RIDER', 'CHECKER'])(
    'does not automatically authorize %s adjustments',
    (role) => {
      expect(
        evaluateInventoryAuthorization({
          actor: {
            userId: 'test-user',
            isActive: true,
            roles: [role],
          },
          action: 'STOCK_ADJUSTMENT',
          locationId,
        }),
      ).toEqual({
        allowed: false,
        reason: 'PERMISSION_NOT_CONFIGURED',
      });
    },
  );

  it.each(actions)(
    'denies %s until permission and scope are configured',
    (action) => {
      const decision = evaluateInventoryAuthorization({
        actor: {
          userId: 'test-user',
          isActive: true,
          roles: ['RIDER', 'CHECKER'],
        },
        action,
        locationId,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe(
        'PERMISSION_NOT_CONFIGURED',
      );
    },
  );
});
