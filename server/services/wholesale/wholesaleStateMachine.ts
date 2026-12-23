import { AuthError } from '../otpService.js';

export type WholesaleOrderState =
  | 'submitted'
  | 'accepted'
  | 'rejected'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type WholesaleActorRole = 'shopkeeper' | 'wholesaler';

const WS_TRANSITIONS: Record<
  WholesaleOrderState,
  Array<{ to: WholesaleOrderState; actors: ReadonlySet<WholesaleActorRole> }>
> = {
  submitted: [
    { to: 'accepted', actors: new Set(['wholesaler']) },
    { to: 'rejected', actors: new Set(['wholesaler']) },
    { to: 'cancelled', actors: new Set(['shopkeeper']) },
  ],
  accepted: [
    { to: 'dispatched', actors: new Set(['wholesaler']) },
    { to: 'cancelled', actors: new Set(['wholesaler']) },
  ],
  dispatched: [{ to: 'delivered', actors: new Set(['wholesaler']) }],
  delivered: [],
  rejected: [],
  cancelled: [],
};

/**
 * Single transition function enforcing permitted B2B wholesale order state transitions per role.
 */
export function assertWholesaleTransition(params: {
  from: WholesaleOrderState;
  to: WholesaleOrderState;
  actor: WholesaleActorRole;
}): void {
  const edges = WS_TRANSITIONS[params.from] ?? [];
  const match = edges.find((e) => e.to === params.to);
  if (!match) {
    throw new AuthError(
      409,
      'INVALID_WHOLESALE_TRANSITION',
      `Cannot transition wholesale order from "${params.from}" to "${params.to}".`,
    );
  }
  if (!match.actors.has(params.actor)) {
    throw new AuthError(
      403,
      'FORBIDDEN_WHOLESALE_TRANSITION',
      `Role "${params.actor}" cannot transition wholesale order from "${params.from}" to "${params.to}".`,
    );
  }
}
