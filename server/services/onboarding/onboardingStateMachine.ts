import type { Knex } from 'knex';
import { newUuid } from '../../db/rowMapper.js';
import type { ApplicationState } from '../../repositories/interfaces.js';
import { AuthError } from '../otpService.js';

export type OnboardingActorKind = 'applicant' | 'admin';

const ALLOWED_TRANSITIONS: Record<
  ApplicationState,
  Array<{ to: ApplicationState; actor: OnboardingActorKind }>
> = {
  draft: [
    { to: 'draft', actor: 'applicant' },
    { to: 'submitted', actor: 'applicant' },
  ],
  submitted: [
    { to: 'submitted', actor: 'applicant' },
    { to: 'approved', actor: 'admin' },
    { to: 'rejected', actor: 'admin' },
  ],
  approved: [
    { to: 'suspended', actor: 'admin' },
  ],
  rejected: [
    { to: 'draft', actor: 'applicant' },
    { to: 'submitted', actor: 'applicant' },
    { to: 'approved', actor: 'admin' },
  ],
  suspended: [
    { to: 'approved', actor: 'admin' },
  ],
};

/**
 * Single state-machine transition validator for onboarding applications
 * (retail shops, wholesalers, and drivers).
 */
export function assertApplicationTransition(params: {
  from: ApplicationState;
  to: ApplicationState;
  actor: OnboardingActorKind;
  entityKind: 'shop_store' | 'driver_profile';
}): void {
  const allowed = ALLOWED_TRANSITIONS[params.from] ?? [];
  const match = allowed.some((rule) => rule.to === params.to && rule.actor === params.actor);
  if (!match) {
    throw new AuthError(
      409,
      'INVALID_APP_TRANSITION',
      `Transition ${params.entityKind}: ${params.from} -> ${params.to} is not permitted for ${params.actor}.`,
    );
  }
}

export async function recordOnboardingAudit(
  trx: Knex.Transaction,
  params: {
    actorUserId: string;
    entityKind: string;
    entityId: string;
    actionCode: string;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  await trx('audit_event').insert({
    id: newUuid(),
    actor_user_id: params.actorUserId,
    entity_kind: params.entityKind,
    entity_id: params.entityId,
    action_code: params.actionCode,
    payload_json: params.payload ? JSON.stringify(params.payload) : null,
    created_utc: new Date(),
  });
}
