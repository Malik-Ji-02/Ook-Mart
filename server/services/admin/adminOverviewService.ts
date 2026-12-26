import type { Knex } from 'knex';
import { mapNumber, mapString, parseDbTimestampToUtcIso, pickCol } from '../../db/rowMapper.js';

export class AdminOverviewService {
  constructor(private readonly db: Knex) {}

  private async countWhere(table: string, where?: Record<string, unknown>): Promise<number> {
    const q = this.db(table).count({ cnt: '*' });
    if (where) q.where(where);
    const row = await q.first();
    return mapNumber(pickCol(row as Record<string, unknown>, 'cnt'), `${table}.cnt`, { isInteger: true });
  }

  async getAnalyticsOverview() {
    const now = Date.now();
    const istOffsetMs = 5.5 * 3600 * 1000;
    const istNow = new Date(now + istOffsetMs);
    const istMidnightUtcMs =
      Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) - istOffsetMs;
    const cutoff30d = new Date(now - 30 * 86_400_000);
    const cutoff7dMs = now - 7 * 86_400_000;

    const [
      pendingShops,
      pendingWholesalers,
      pendingDrivers,
      approvedShops,
      suspendedShops,
      approvedDrivers,
      driversOnline,
      suspendedDrivers,
      totalUsers,
      openCatalogReports,
      openComplaints,
      failedEnrichJobs,
      billsTotal,
      paidBills30d,
      recentUsers,
      shopRows,
    ] = await Promise.all([
      this.countWhere('shop_store', { store_kind: 'retail', app_state: 'submitted' }),
      this.countWhere('shop_store', { store_kind: 'wholesale', app_state: 'submitted' }),
      this.countWhere('driver_profile', { app_state: 'submitted' }),
      this.countWhere('shop_store', { app_state: 'approved', is_susp: 0 }),
      this.countWhere('shop_store', { is_susp: 1 }),
      this.countWhere('driver_profile', { app_state: 'approved', is_susp: 0 }),
      this.countWhere('driver_profile', { app_state: 'approved', is_susp: 0, is_online: 1 }),
      this.countWhere('driver_profile', { is_susp: 1 }),
      this.countWhere('app_user'),
      this.countWhere('audit_event', { action_code: 'catalog.report' }),
      this.countWhere('support_ticket', { ticket_state: 'open' }),
      this.countWhere('cat_enrich_job', { job_state: 'failed' }),
      this.countWhere('bill_doc'),
      this.db('bill_doc')
        .select('shop_id', 'total_paise', 'paid_utc', 'created_utc')
        .whereIn('bill_state', ['paid', 'closed'])
        .where('created_utc', '>=', cutoff30d),
      this.db('app_user').select('id', 'created_utc').where('created_utc', '>=', cutoff30d),
      this.db('shop_store').select('id', 'store_name'),
    ]);

    const shopNameMap = new Map<string, string>();
    for (const s of shopRows) {
      shopNameMap.set(mapString(pickCol(s, 'id'), 'id'), mapString(pickCol(s, 'store_name'), 'store_name'));
    }

    let salesTodayPaise = 0;
    let sales7dPaise = 0;
    let sales30dPaise = 0;
    const revByDay = new Map<string, { revenuePaise: number; bills: number }>();
    const shopTotals = new Map<string, { revenuePaise: number; bills: number }>();

    for (const b of paidBills30d) {
      const total = mapNumber(pickCol(b, 'total_paise'), 'total_paise', { isInteger: true });
      const tsIso = parseDbTimestampToUtcIso(pickCol(b, 'paid_utc') ?? pickCol(b, 'created_utc'));
      const tsMs = Date.parse(tsIso);
      const dayKey = new Date(tsMs + istOffsetMs).toISOString().slice(0, 10);

      sales30dPaise += total;
      if (tsMs >= cutoff7dMs) sales7dPaise += total;
      if (tsMs >= istMidnightUtcMs) salesTodayPaise += total;

      const dayEntry = revByDay.get(dayKey) ?? { revenuePaise: 0, bills: 0 };
      dayEntry.revenuePaise += total;
      dayEntry.bills += 1;
      revByDay.set(dayKey, dayEntry);

      const sid = mapString(pickCol(b, 'shop_id'), 'shop_id');
      const shopEntry = shopTotals.get(sid) ?? { revenuePaise: 0, bills: 0 };
      shopEntry.revenuePaise += total;
      shopEntry.bills += 1;
      shopTotals.set(sid, shopEntry);
    }

    const signupsByDay = new Map<string, number>();
    for (const u of recentUsers) {
      const tsIso = parseDbTimestampToUtcIso(pickCol(u, 'created_utc'));
      const dayKey = new Date(Date.parse(tsIso) + istOffsetMs).toISOString().slice(0, 10);
      signupsByDay.set(dayKey, (signupsByDay.get(dayKey) ?? 0) + 1);
    }

    const days14: string[] = [];
    for (let i = 13; i >= 0; i--) {
      days14.push(new Date(now - i * 86_400_000 + istOffsetMs).toISOString().slice(0, 10));
    }

    return {
      pendingShops,
      pendingWholesalers,
      pendingDrivers,
      pendingApplications: pendingShops + pendingWholesalers + pendingDrivers,
      approvedShops,
      activeShops: approvedShops,
      suspendedShops,
      approvedDrivers,
      driversOnline,
      suspendedDrivers,
      totalUsers,
      newUsers30d: recentUsers.length,
      openCatalogReports,
      openComplaints,
      failedEnrichJobs,
      billsTotal,
      salesTodayPaise,
      sales7dPaise,
      sales30dPaise,
      charts: {
        revenuePerDay: days14.map((day) => ({ day, revenuePaise: revByDay.get(day)?.revenuePaise ?? 0 })),
        billsPerDay: days14.map((day) => ({ day, count: revByDay.get(day)?.bills ?? 0 })),
        signupsPerDay: days14.map((day) => ({ day, count: signupsByDay.get(day) ?? 0 })),
        topShops: Array.from(shopTotals.entries())
          .map(([shopId, v]) => ({
            shopId,
            shopName: shopNameMap.get(shopId) ?? shopId,
            revenuePaise: v.revenuePaise,
            bills: v.bills,
          }))
          .sort((a, b) => b.revenuePaise - a.revenuePaise)
          .slice(0, 8),
      },
    };
  }
}
