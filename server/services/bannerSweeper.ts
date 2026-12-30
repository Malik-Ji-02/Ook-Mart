import type { Knex } from 'knex';
import { mapOptionalString, pickCol } from '../db/rowMapper.js';
import { BannerService } from './bannerService.js';
import type { SseHub } from './sseHub.js';

/** Single-process scheduling and seven-day cleanup, consistent with the existing SSE hub. */
export function startBannerSweeper(db: Knex, hub: SseHub, env: NodeJS.ProcessEnv) {
  const service = new BannerService(db, env);
  let previous: string | null = null, running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const current = (await service.live()).map(b => b.id).join(',');
      if (previous !== null && previous !== current) service.changed();
      previous = current;
      const rows = await db('banner').whereNotNull('deleted_utc').andWhere('deleted_utc', '<', new Date(Date.now() - 7 * 86400_000));
      for (const row of rows) {
        const id = String(pickCol(row, 'id')).trim();
        // Retain the keys before deleting the database record.
        const keys = ['media_key', 'small_key', 'poster_key'].map(k => mapOptionalString(pickCol(row, k)));
        await db.transaction(async trx => {
          await trx('banner_stat_day').where({ banner_id: id }).delete();
          await trx('banner').where({ id }).whereNotNull('deleted_utc').delete();
        });
        await service.uploads.remove(keys);
      }
    } catch (err) { console.error('[banner-sweeper]', err instanceof Error ? err.message : 'Sweep failed'); }
    finally { running = false; }
  };
  const timer = setInterval(() => { void tick(); }, 1000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
