import type { Knex } from 'knex';
import { pickCol } from '../../db/rowMapper.js';

export type VehicleKind = 'two_wheeler' | 'three_wheeler' | 'mini_van';

export interface EtaEstimateInput {
  distanceKm: number;
  vehKind?: VehicleKind | string | null;
  atUtc?: Date;
}

export interface EtaEstimateResult {
  minMins: number;
  maxMins: number;
  label: string;
  source: 'rule_based' | 'calibrated_history';
  sampleCount: number;
}

export interface IEtaEstimator {
  estimate(input: EtaEstimateInput): Promise<EtaEstimateResult>;
}

const DEFAULT_SPEED_KMPH: Record<string, number> = {
  two_wheeler: 22,
  three_wheeler: 18,
  mini_van: 20,
};

function getIstHour(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '12';
  return Number(hourPart) % 24;
}

/**
 * Pure heuristic calculation for deterministic vector testing & fallback.
 */
export function computeRuleBasedEta(params: {
  distanceKm: number;
  speedKmph: number;
  prepMins: number;
  bufferMins: number;
}): { minMins: number; maxMins: number; label: string } {
  const safeDist = Math.max(0.2, params.distanceKm);
  const safeSpeed = Math.max(8, params.speedKmph);
  const travelMins = Math.ceil((safeDist / safeSpeed) * 60);
  const minMins = Math.max(5, Math.round(params.prepMins + travelMins));
  const maxMins = Math.max(minMins + 5, Math.round(minMins + params.bufferMins));
  return {
    minMins,
    maxMins,
    label: `${minMins}–${maxMins} mins`,
  };
}

/**
 * Rule-based v1 ETA estimator backed by `dispatch_event` telemetry.
 * Once >= 30 completed jobs exist with actual duration logs, calibrates effective speed per IST hour-of-day.
 */
export class RuleBasedEtaEstimator implements IEtaEstimator {
  constructor(
    private readonly db: Knex | null,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async estimate(input: EtaEstimateInput): Promise<EtaEstimateResult> {
    const prepMins = Number(this.env.DELIV_PREP_MIN) || 8;
    const bufferMins = Number(this.env.DELIV_BUFFER_MIN) || 5;
    const baseSpeed = DEFAULT_SPEED_KMPH[input.vehKind || 'two_wheeler'] ?? 22;

    if (!this.db) {
      const calc = computeRuleBasedEta({
        distanceKm: input.distanceKm,
        speedKmph: baseSpeed,
        prepMins,
        bufferMins,
      });
      return { ...calc, source: 'rule_based', sampleCount: 0 };
    }

    const completedLogs = await this.db('dispatch_event')
      .select('actual_min', 'eta_est_min', 'created_utc')
      .where({ event_kind: 'job_delivered' })
      .whereNotNull('actual_min')
      .orderBy('created_utc', 'desc')
      .limit(200);

    if (completedLogs.length < 30) {
      const calc = computeRuleBasedEta({
        distanceKm: input.distanceKm,
        speedKmph: baseSpeed,
        prepMins,
        bufferMins,
      });
      return { ...calc, source: 'rule_based', sampleCount: completedLogs.length };
    }

    const targetHour = getIstHour(input.atUtc ?? new Date());
    const hourRows = completedLogs.filter((r) => {
      const rawCreated = pickCol(r, 'created_utc');
      if (!rawCreated) return false;
      return getIstHour(new Date(String(rawCreated))) === targetHour;
    });
    const calibrationSet = hourRows.length >= 5 ? hourRows : completedLogs;

    let ratioSum = 0;
    let ratioCount = 0;
    for (const r of calibrationSet) {
      const est = Number(pickCol(r, 'eta_est_min') ?? 0);
      const act = Number(pickCol(r, 'actual_min') ?? 0);
      if (est > 0 && act > 0) {
        ratioSum += Math.min(2.5, Math.max(0.5, est / act));
        ratioCount++;
      }
    }
    const factor = ratioCount > 0 ? ratioSum / ratioCount : 1;
    const calibratedSpeed = Math.min(35, Math.max(10, Math.round(baseSpeed * factor * 10) / 10));

    const calc = computeRuleBasedEta({
      distanceKm: input.distanceKm,
      speedKmph: calibratedSpeed,
      prepMins,
      bufferMins,
    });
    return { ...calc, source: 'calibrated_history', sampleCount: completedLogs.length };
  }
}
