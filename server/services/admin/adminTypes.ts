import type { Knex } from 'knex';
import {
  mapOptionalUtcIso,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';

export interface PageQuery {
  page: number;
  limit: number;
  offset: number;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  q: string;
}

export function parsePageQuery(
  raw: Record<string, unknown>,
  allowedSort: string[],
  defaultSort = allowedSort[0] || 'created_utc',
): PageQuery {
  const pageRaw = Number(raw.page ?? 1);
  const limitRaw = Number(raw.limit ?? 25);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const limit = Number.isFinite(limitRaw) && limitRaw >= 1 ? Math.min(100, Math.floor(limitRaw)) : 25;
  const offset = (page - 1) * limit;
  const sortCandidate = typeof raw.sortBy === 'string' ? raw.sortBy : defaultSort;
  const sortBy = allowedSort.includes(sortCandidate) ? sortCandidate : defaultSort;
  const sortDir = raw.sortDir === 'asc' ? 'asc' : 'desc';
  const q = typeof raw.q === 'string' ? raw.q.trim().slice(0, 120) : '';
  return { page, limit, offset, sortBy, sortDir, q };
}

export async function assertRecentReauth(db: Knex, adminUserId: string): Promise<void> {
  const row = await db('user_credential').select('reauth_until_utc').where({ user_id: adminUserId }).first();
  const iso = row ? mapOptionalUtcIso(pickCol(row, 'reauth_until_utc')) : null;
  if (!iso || Date.parse(iso) <= Date.now()) {
    throw new AuthError(403, 'REAUTH_REQUIRED', 'Please re-enter your password to authorize this action.');
  }
}

export function assertAdminReason(raw: unknown): string {
  const reason = typeof raw === 'string' ? raw.trim() : '';
  if (reason.length < 3 || reason.length > 240) {
    throw new AuthError(400, 'REASON_REQUIRED', 'A reason (3–240 characters) is required for this action.');
  }
  return reason;
}

export async function recordAdminAudit(
  trx: Knex | Knex.Transaction,
  params: {
    actorUserId: string;
    entityKind: string;
    entityId: string;
    actionCode: string;
    reason?: string | null;
    before?: unknown;
    after?: unknown;
  },
): Promise<void> {
  await trx('audit_event').insert({
    id: newUuid(),
    actor_user_id: params.actorUserId,
    entity_kind: params.entityKind,
    entity_id: params.entityId,
    action_code: params.actionCode,
    payload_json: JSON.stringify({
      reason: params.reason ?? null,
      before: params.before ?? null,
      after: params.after ?? null,
    }),
    created_utc: new Date(),
  });
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  let str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(rows: Array<Record<string, unknown>>, columns: string[]): string {
  const capped = rows.slice(0, 10000);
  const header = columns.map(escapeCsvCell).join(',');
  const lines = capped.map((row) => columns.map((c) => escapeCsvCell(row[c])).join(','));
  return [header, ...lines].join('\r\n');
}
