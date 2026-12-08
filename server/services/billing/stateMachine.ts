import { BillingRuleError } from './moneyEngine.js';

export type BillState =
  | 'draft'
  | 'submitted'
  | 'verified'
  | 'payment_pending'
  | 'paid'
  | 'closed'
  | 'cancelled';

export type BillActorRole = 'customer' | 'shopkeeper' | 'system' | 'provider';

interface TransitionSpec {
  allowedActors: ReadonlySet<BillActorRole>;
}

const TRANSITION_TABLE: Record<BillState, Partial<Record<BillState, TransitionSpec>>> = {
  draft: {
    submitted: { allowedActors: new Set(['customer']) },
    verified: { allowedActors: new Set(['shopkeeper']) },
    cancelled: { allowedActors: new Set(['customer', 'shopkeeper']) },
  },
  submitted: {
    verified: { allowedActors: new Set(['shopkeeper']) },
    cancelled: { allowedActors: new Set(['customer', 'shopkeeper']) },
  },
  verified: {
    payment_pending: { allowedActors: new Set(['shopkeeper']) },
    paid: { allowedActors: new Set(['shopkeeper']) }, // cash shortcut / walk-in direct confirm
    cancelled: { allowedActors: new Set(['customer', 'shopkeeper']) },
  },
  payment_pending: {
    verified: { allowedActors: new Set(['shopkeeper', 'system']) }, // expiry or shopkeeper regenerate
    paid: { allowedActors: new Set(['shopkeeper', 'provider']) }, // customer NEVER allowed
    cancelled: { allowedActors: new Set(['shopkeeper']) }, // customer cannot cancel once payment_pending
  },
  paid: {
    closed: { allowedActors: new Set(['shopkeeper']) },
  },
  closed: {},
  cancelled: {},
};

export function assertValidBillTransition(
  fromState: BillState,
  toState: BillState,
  actorRole: BillActorRole,
): void {
  if (fromState === 'paid' || fromState === 'closed') {
    if (!(fromState === 'paid' && toState === 'closed' && actorRole === 'shopkeeper')) {
      throw new BillingRuleError(
        fromState === 'paid' && toState === 'paid' ? 409 : 409,
        'BILL_IMMUTABLE',
        `Bill in state "${fromState}" is immutable and cannot transition to "${toState}".`,
      );
    }
  }

  const targetSpec = TRANSITION_TABLE[fromState]?.[toState];
  if (!targetSpec) {
    throw new BillingRuleError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot transition bill from "${fromState}" to "${toState}".`,
    );
  }
  if (!targetSpec.allowedActors.has(actorRole)) {
    throw new BillingRuleError(
      403,
      'TRANSITION_FORBIDDEN',
      `Role "${actorRole}" is not allowed to move bill from "${fromState}" to "${toState}".`,
    );
  }
}

export function canEditBillInState(state: BillState, actorRole: 'customer' | 'shopkeeper', originKind: 'customer_cart' | 'walk_in'): boolean {
  if (state === 'paid' || state === 'closed' || state === 'cancelled' || state === 'payment_pending') {
    return false;
  }
  if (actorRole === 'customer') {
    return state === 'draft' && originKind === 'customer_cart';
  }
  // Shopkeeper can edit walk-in drafts, submitted customer carts, or verified bills before payment_pending
  return state === 'draft' || state === 'submitted' || state === 'verified';
}
