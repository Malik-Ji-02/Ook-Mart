import { AuthError } from '../otpService.js';

export type DeliveryState =
  | 'requested'
  | 'broadcasting'
  | 'assigned'
  | 'picked_up'
  | 'delivered'
  | 'cancelled'
  | 'failed';

export type DeliveryActorRole = 'shopkeeper' | 'driver' | 'system';

const DELIVERY_TRANSITIONS: Record<
  DeliveryState,
  Array<{ to: DeliveryState; actors: ReadonlySet<DeliveryActorRole>; modes?: ReadonlySet<'own' | 'platform'> }>
> = {
  requested: [
    { to: 'broadcasting', actors: new Set(['shopkeeper']) },
    { to: 'picked_up', actors: new Set(['shopkeeper']), modes: new Set(['own']) },
    { to: 'delivered', actors: new Set(['shopkeeper']), modes: new Set(['own']) },
    { to: 'cancelled', actors: new Set(['shopkeeper']) },
  ],
  broadcasting: [
    { to: 'broadcasting', actors: new Set(['shopkeeper', 'system']) }, // ring widen
    { to: 'assigned', actors: new Set(['driver']) },
    { to: 'requested', actors: new Set(['shopkeeper']) }, // switch to own delivery
    { to: 'picked_up', actors: new Set(['shopkeeper']) }, // direct switch to own dispatch
    { to: 'cancelled', actors: new Set(['shopkeeper']) },
    { to: 'failed', actors: new Set(['system']) }, // 24h max_due expiry
  ],
  assigned: [
    { to: 'picked_up', actors: new Set(['driver']) },
    { to: 'cancelled', actors: new Set(['shopkeeper']) },
  ],
  picked_up: [
    { to: 'delivered', actors: new Set(['driver', 'shopkeeper']) },
    { to: 'cancelled', actors: new Set(['shopkeeper']) },
  ],
  delivered: [],
  cancelled: [],
  failed: [],
};

/**
 * Single state-machine transition validator for delivery jobs.
 */
export function assertDeliveryTransition(params: {
  from: DeliveryState;
  to: DeliveryState;
  actor: DeliveryActorRole;
  mode: 'own' | 'platform';
}): void {
  const specs = DELIVERY_TRANSITIONS[params.from] ?? [];
  const candidates = specs.filter((s) => s.to === params.to);
  if (candidates.length === 0) {
    throw new AuthError(
      409,
      'INVALID_DELIVERY_TRANSITION',
      `Cannot transition delivery job from "${params.from}" to "${params.to}".`,
    );
  }
  const permitted = candidates.some(
    (s) => s.actors.has(params.actor) && (!s.modes || s.modes.has(params.mode)),
  );
  if (!permitted) {
    throw new AuthError(
      403,
      'FORBIDDEN_DELIVERY_TRANSITION',
      `Role "${params.actor}" cannot transition delivery (${params.mode}) from "${params.from}" to "${params.to}".`,
    );
  }
}
