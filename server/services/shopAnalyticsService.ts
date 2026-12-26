import type { Knex } from 'knex';
import {
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';

export type AnalyticsRange = 'today' | '7d' | '30d';

export interface ShopAnalyticsResult {
  range: AnalyticsRange;
  paidSalesPaise: number;
  billCount: number;
  avgBillPaise: number;
  pendingCount: number;
  lowStockCount: number;
  totalSkus: number;
  dailySeries: Array<{ date: string; salesPaise: number; billsCount: number }>;
  topItems: Array<{ nameSnapshot: string; qty: number; revenuePaise: number }>;
}

const IST_DATE_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

function toIstDateKey(isoUtc: string): string {
  return IST_DATE_FMT.format(new Date(isoUtc));
}

function buildDateBuckets(range: AnalyticsRange): string[] {
  const days = range === 'today' ? 1 : range === '7d' ? 7 : 30;
  const now = Date.now();
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(toIstDateKey(new Date(now - i * 86_400_000).toISOString()));
  }
  return keys;
}

function optTs(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return parseDbTimestampToUtcIso(val);
}

function csvCell(val: string | number | null | undefined): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export class ShopAnalyticsService {
  constructor(private readonly db: Knex) {}

  async getShopAnalytics(shopId: string, range: AnalyticsRange = '7d'): Promise<ShopAnalyticsResult> {
    const [billRows, invRows] = await Promise.all([
      this.db('bill_doc')
        .select('id', 'bill_state', 'total_paise', 'paid_utc', 'created_utc')
        .where({ shop_id: shopId }),
      this.db('shop_inventory')
        .select('stock_qty', 'resv_qty', 'low_thresh', 'is_active')
        .where({ shop_id: shopId }),
    ]);

    const buckets = buildDateBuckets(range);
    const bucketSet = new Set(buckets);
    const seriesMap = new Map<string, { salesPaise: number; billsCount: number }>();
    for (const d of buckets) seriesMap.set(d, { salesPaise: 0, billsCount: 0 });

    let pendingCount = 0;
    let paidSalesPaise = 0;
    let billCount = 0;
    const paidBillIdsInRange: string[] = [];

    for (const raw of billRows) {
      const r = raw as Record<string, unknown>;
      const id = mapString(pickCol(r, 'id'), 'id');
      const state = mapString(pickCol(r, 'bill_state'), 'bill_state');
      if (state === 'submitted' || state === 'verified' || state === 'payment_pending') {
        pendingCount += 1;
        continue;
      }
      if (state !== 'paid' && state !== 'closed') continue;
      const paidIso = optTs(pickCol(r, 'paid_utc')) || optTs(pickCol(r, 'created_utc'));
      if (!paidIso) continue;
      const dateKey = toIstDateKey(paidIso);
      if (!bucketSet.has(dateKey)) continue;

      const total = mapMoney(pickCol(r, 'total_paise'), 'total_paise');
      paidSalesPaise += total;
      billCount += 1;
      paidBillIdsInRange.push(id);
      const entry = seriesMap.get(dateKey)!;
      entry.salesPaise += total;
      entry.billsCount += 1;
    }

    let lowStockCount = 0;
    let totalSkus = 0;
    for (const raw of invRows) {
      const r = raw as Record<string, unknown>;
      if (!mapFlag(pickCol(r, 'is_active'))) continue;
      totalSkus += 1;
      const stock = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty', { isInteger: true });
      const resv = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });
      const thresh = mapNumber(pickCol(r, 'low_thresh'), 'low_thresh', { isInteger: true });
      if (stock - resv <= thresh) lowStockCount += 1;
    }

    const itemAgg = new Map<string, { qty: number; revenuePaise: number }>();
    for (let i = 0; i < paidBillIdsInRange.length; i += 100) {
      const chunk = paidBillIdsInRange.slice(i, i + 100);
      const lineRows = await this.db('bill_line')
        .select('item_title', 'qty', 'line_tot_paise')
        .whereIn('bill_id', chunk);
      for (const raw of lineRows) {
        const r = raw as Record<string, unknown>;
        const name = mapString(pickCol(r, 'item_title'), 'item_title');
        const qty = mapNumber(pickCol(r, 'qty'), 'qty', { isInteger: true });
        const rev = mapMoney(pickCol(r, 'line_tot_paise'), 'line_tot_paise');
        const cur = itemAgg.get(name) || { qty: 0, revenuePaise: 0 };
        cur.qty += qty;
        cur.revenuePaise += rev;
        itemAgg.set(name, cur);
      }
    }

    const topItems = Array.from(itemAgg.entries())
      .map(([nameSnapshot, v]) => ({ nameSnapshot, qty: v.qty, revenuePaise: v.revenuePaise }))
      .sort((a, b) => b.revenuePaise - a.revenuePaise)
      .slice(0, 5);

    return {
      range,
      paidSalesPaise,
      billCount,
      avgBillPaise: billCount > 0 ? Math.round(paidSalesPaise / billCount) : 0,
      pendingCount,
      lowStockCount,
      totalSkus,
      dailySeries: buckets.map((date) => ({ date, ...(seriesMap.get(date) || { salesPaise: 0, billsCount: 0 }) })),
      topItems,
    };
  }

  async exportShopBillsCsv(
    shopId: string,
    actorUserId: string,
    filters: { state?: string; cat?: string; fromUtc?: string; toUtc?: string },
  ): Promise<{ csv: string; rowCount: number }> {
    const rows = await this.db('bill_doc')
      .select(
        'id',
        'bill_no',
        'bill_state',
        'bill_cat',
        'origin_kind',
        'fulfill_mode',
        'cust_phone',
        'subtotal_paise',
        'disc_paise',
        'cgst_paise',
        'sgst_paise',
        'igst_paise',
        'deliv_tax_paise',
        'total_paise',
        'created_utc',
        'paid_utc',
      )
      .where({ shop_id: shopId })
      .orderBy('created_utc', 'desc');

    const fromMs = filters.fromUtc ? Date.parse(filters.fromUtc) : null;
    const toMs = filters.toUtc ? Date.parse(filters.toUtc) : null;

    const filtered = rows
      .map((raw) => raw as Record<string, unknown>)
      .filter((r) => {
        const state = mapString(pickCol(r, 'bill_state'), 'bill_state');
        const cat = mapString(pickCol(r, 'bill_cat'), 'bill_cat');
        const created = optTs(pickCol(r, 'created_utc')) || '';
        if (filters.state && filters.state !== 'all' && state !== filters.state) return false;
        if (filters.cat && filters.cat !== 'all' && cat !== filters.cat) return false;
        const cMs = created ? Date.parse(created) : 0;
        if (fromMs && !Number.isNaN(fromMs) && cMs < fromMs) return false;
        if (toMs && !Number.isNaN(toMs) && cMs > toMs) return false;
        return true;
      })
      .slice(0, 10_000);

    const header = [
      'bill_id',
      'bill_no',
      'bill_state',
      'bill_cat',
      'origin_kind',
      'fulfill_mode',
      'cust_phone',
      'subtotal_paise',
      'disc_paise',
      'tax_paise',
      'total_paise',
      'created_utc',
      'paid_utc',
    ].join(',');

    const lines = filtered.map((r) => {
      const tax =
        mapMoney(pickCol(r, 'cgst_paise'), 'cgst_paise') +
        mapMoney(pickCol(r, 'sgst_paise'), 'sgst_paise') +
        mapMoney(pickCol(r, 'igst_paise'), 'igst_paise') +
        mapMoney(pickCol(r, 'deliv_tax_paise'), 'deliv_tax_paise');
      return [
        csvCell(mapString(pickCol(r, 'id'), 'id')),
        csvCell(mapOptionalString(pickCol(r, 'bill_no'))),
        csvCell(mapString(pickCol(r, 'bill_state'), 'bill_state')),
        csvCell(mapString(pickCol(r, 'bill_cat'), 'bill_cat')),
        csvCell(mapString(pickCol(r, 'origin_kind'), 'origin_kind')),
        csvCell(mapString(pickCol(r, 'fulfill_mode'), 'fulfill_mode')),
        csvCell(mapOptionalString(pickCol(r, 'cust_phone'))),
        csvCell(mapMoney(pickCol(r, 'subtotal_paise'), 'subtotal_paise')),
        csvCell(mapMoney(pickCol(r, 'disc_paise'), 'disc_paise')),
        csvCell(tax),
        csvCell(mapMoney(pickCol(r, 'total_paise'), 'total_paise')),
        csvCell(optTs(pickCol(r, 'created_utc'))),
        csvCell(optTs(pickCol(r, 'paid_utc'))),
      ].join(',');
    });

    await this.db('audit_event').insert({
      id: newUuid(),
      actor_user_id: actorUserId,
      entity_kind: 'bill_doc',
      entity_id: shopId,
      action_code: 'shop.bills_exported',
      payload_json: JSON.stringify({ rowCount: filtered.length, filters }),
      created_utc: new Date(),
    });

    return {
      csv: [header, ...lines].join('\n'),
      rowCount: filtered.length,
    };
  }
}
