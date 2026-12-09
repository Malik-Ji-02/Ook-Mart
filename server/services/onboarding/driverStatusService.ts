import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';

export const REQUIRED_DRIVER_DOCS = ['dl', 'rc', 'insurance'] as const;

export interface DriverDocValidity {
  kind: string;
  present: boolean;
  verifyState: string | null;
  expiresUtc: string | null;
  expired: boolean;
}

export interface DriverGatingEvaluation {
  eligible: boolean;
  blockers: string[];
  docs: DriverDocValidity[];
}

export function evaluateDriverEligibility(
  profileRow: Record<string, unknown>,
  docRows: Array<Record<string, unknown>>,
  now: Date = new Date(),
): DriverGatingEvaluation {
  const blockers: string[] = [];
  const appState = mapOptionalString(pickCol(profileRow, 'app_state')) ?? 'draft';
  const isApproved = mapFlag(pickCol(profileRow, 'is_approved'));
  const isSusp = mapFlag(pickCol(profileRow, 'is_susp') ?? 0);

  if (isSusp || appState === 'suspended') {
    blockers.push('DRIVER_SUSPENDED');
  } else if (!isApproved || appState !== 'approved') {
    blockers.push(`DRIVER_NOT_APPROVED:${appState}`);
  }

  const byKind = new Map<string, Record<string, unknown>>();
  for (const d of docRows) {
    byKind.set(mapString(pickCol(d, 'doc_kind'), 'doc_kind'), d);
  }

  const docs: DriverDocValidity[] = [];
  for (const kind of REQUIRED_DRIVER_DOCS) {
    const row = byKind.get(kind);
    if (!row) {
      blockers.push(`DOC_MISSING:${kind}`);
      docs.push({ kind, present: false, verifyState: null, expiresUtc: null, expired: false });
      continue;
    }
    const verifyState = mapString(pickCol(row, 'verify_state'), 'verify_state');
    const expiresUtc = mapOptionalUtcIso(pickCol(row, 'expires_utc'));
    const expired = !expiresUtc || new Date(expiresUtc).getTime() <= now.getTime();
    if (verifyState !== 'approved') {
      blockers.push(`DOC_NOT_APPROVED:${kind}`);
    } else if (expired) {
      blockers.push(`DOC_EXPIRED:${kind}`);
    }
    docs.push({ kind, present: true, verifyState, expiresUtc, expired });
  }

  return { eligible: blockers.length === 0, blockers, docs };
}

export class DriverStatusService {
  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
  ) {}

  async getStatus(userId: string) {
    const cleanUid = assertUuid36(userId, 'userId');
    const profile = await this.db('driver_profile').where({ user_id: cleanUid }).first();
    if (!profile) {
      throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'No driver profile exists for this user.');
    }
    const driverId = mapString(pickCol(profile, 'id'), 'id');
    const docRows = await this.db('driver_doc').where({ driver_id: driverId });
    const gating = evaluateDriverEligibility(profile, docRows);
    return {
      driverId,
      appState: mapOptionalString(pickCol(profile, 'app_state')) ?? 'draft',
      kycState: mapString(pickCol(profile, 'kyc_state'), 'kyc_state'),
      isApproved: mapFlag(pickCol(profile, 'is_approved')),
      isSusp: mapFlag(pickCol(profile, 'is_susp') ?? 0),
      isOnline: mapFlag(pickCol(profile, 'is_online')),
      vehKind: mapString(pickCol(profile, 'veh_kind'), 'veh_kind'),
      vehRegNo: mapOptionalString(pickCol(profile, 'veh_reg_no')),
      reviewNote: mapOptionalString(pickCol(profile, 'review_note')),
      ...gating,
    };
  }

  async setOnlineStatus(userId: string, isOnline: boolean) {
    const cleanUid = assertUuid36(userId, 'userId');
    await withTransaction(this.db, async (trx) => {
      const profile = await trx('driver_profile').where({ user_id: cleanUid }).first();
      if (!profile) {
        throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'No driver profile exists for this user.');
      }
      const driverId = mapString(pickCol(profile, 'id'), 'id');

      if (!isOnline) {
        await trx('driver_profile').where({ id: driverId }).update({ is_online: 0 });
        return;
      }

      const docRows = await trx('driver_doc').where({ driver_id: driverId });
      const evalResult = evaluateDriverEligibility(profile, docRows, new Date());
      if (!evalResult.eligible) {
        await trx('driver_profile').where({ id: driverId }).update({ is_online: 0 });
        const primary = evalResult.blockers[0] || 'DRIVER_INELIGIBLE';
        const code = primary.startsWith('DOC_EXPIRED')
          ? 'DRIVER_DOC_EXPIRED'
          : primary.startsWith('DRIVER_SUSPENDED')
            ? 'DRIVER_SUSPENDED'
            : 'DRIVER_NOT_ELIGIBLE';
        throw new AuthError(403, code, `Cannot go online: ${evalResult.blockers.join(', ')}.`);
      }

      await trx('driver_profile')
        .where({ id: driverId })
        .update({ is_online: 1, last_ping_utc: new Date() });
    });

    const latest = await this.getStatus(cleanUid);
    this.sseHub?.emitToUser(cleanUid, 'driver.status', latest);
    return latest;
  }
}

/** Forces any online driver with suspended status or newly expired required docs offline. */
export async function sweepExpiredDrivers(db: Knex, sseHub?: SseHub): Promise<number> {
  const now = new Date();
  const onlineDrivers = await db('driver_profile').where({ is_online: 1 });
  let forcedOffline = 0;

  for (const prof of onlineDrivers) {
    const driverId = mapString(pickCol(prof, 'id'), 'id');
    const userId = mapString(pickCol(prof, 'user_id'), 'user_id');
    const docs = await db('driver_doc').where({ driver_id: driverId });
    const evalResult = evaluateDriverEligibility(prof, docs, now);
    if (!evalResult.eligible) {
      await withTransaction(db, async (trx) => {
        const affected = await trx('driver_profile')
          .where({ id: driverId, is_online: 1 })
          .update({ is_online: 0 });
        if (affected > 0) {
          forcedOffline += affected;
          await trx('audit_event').insert({
            id: newUuid(),
            actor_user_id: null,
            entity_kind: 'driver_profile',
            entity_id: driverId,
            action_code: 'driver.forced_offline_expiry',
            payload_json: JSON.stringify({ blockers: evalResult.blockers }),
            created_utc: now,
          });
        }
      });
      sseHub?.emitToUser(userId, 'driver.status', {
        driverId,
        isOnline: false,
        blockers: evalResult.blockers,
      });
    }
  }

  return forcedOffline;
}

export function startDriverExpirySweeper(
  db: Knex,
  sseHub?: SseHub,
  intervalMs = 60_000,
): ReturnType<typeof setInterval> {
  const timer = setInterval(() => {
    sweepExpiredDrivers(db, sseHub).catch((err) => {
      console.error('[driver-expiry-sweeper] error:', err instanceof Error ? err.message : err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}
