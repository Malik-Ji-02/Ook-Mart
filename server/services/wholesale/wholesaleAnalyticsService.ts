import type { Knex } from 'knex';
import {
  assertUuid36,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';

export type WholesaleAnalyticsRange = 'today' | '7d' | '30d' | '90d';

function rangeStartUtc(range: WholesaleAnalyticsRange): Date {
  const now = new Date();
  if (range === 'today') {
    const istOffsetMs = 330 * 60_000;
    const istNow = new Date(now.getTime() + istOffsetMs);
    istNow.setUTCHours(0, 0, 0, 0);
    return new Date(istNow.getTime() - istOffsetMs);
  }
  const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
  return new Date(now.getTime() - days * 86_400_000);
}

export class WholesaleAnalyticsService {
  constructor(private readonly db: Knex) {}

  async getAnalytics(wsShopId: string, rangeRaw?: string) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const range: WholesaleAnalyticsRange =
      rangeRaw === 'today' || rangeRaw === '30d' || rangeRaw === '90d' ? rangeRaw : '7d';
    const since = rangeStartUtc(range);

    const rows = await this.db('ws_order')
      .where('ws_shop_id', cleanWsId)
      .andWhere('created_utc', '>=', since)
      .orderBy('created_utc', 'desc');

    const validOrders = rows.filter((r) => {
      const st = mapString(pickCol(r, 'ws_state'), 'ws_state');
      return st !== 'cancelled' && st !== 'rejected';
    });

    let revenuePaise = 0;
    let paidPaise = 0;
    let unpaidPaise = 0;
    const buyerSet = new Set<string>();
    const fulfillSplit = { delivery: 0, pickup: 0, counter: 0, raw: 0 };
    const dailyMap = new Map<string, { date: string; orders: number; revenuePaise: number }>();

    for (const r of validOrders) {
      const tot = mapMoney(pickCol(r, 'total_paise'), 'total_paise');
      const payState = mapOptionalString(pickCol(r, 'pay_state')) || 'unpaid';
      const buyerId = mapOptionalString(pickCol(r, 'buyer_shop_id')) || 'walk-in';
      const fulfillMode = mapOptionalString(pickCol(r, 'fulfill_mode')) || 'delivery';
      const orderKind = mapOptionalString(pickCol(r, 'order_kind')) || 'online';
      const dayKey = parseDbTimestampToUtcIso(pickCol(r, 'created_utc')).slice(0, 10);

      revenuePaise += tot;
      if (payState === 'paid') paidPaise += tot;
      else unpaidPaise += tot;
      buyerSet.add(buyerId);

      if (orderKind === 'raw') fulfillSplit.raw += 1;
      else if (orderKind === 'counter') fulfillSplit.counter += 1;
      else if (fulfillMode === 'pickup') fulfillSplit.pickup += 1;
      else fulfillSplit.delivery += 1;

      const cur = dailyMap.get(dayKey) || { date: dayKey, orders: 0, revenuePaise: 0 };
      cur.orders += 1;
      cur.revenuePaise += tot;
      dailyMap.set(dayKey, cur);
    }

    const orderIds = validOrders.map((r) => mapString(pickCol(r, 'id'), 'id'));
    const topProducts: Array<{ title: string; qty: number; revenuePaise: number }> = [];
    if (orderIds.length > 0) {
      const lineRows = await this.db('ws_order_line').whereIn('ws_order_id', orderIds);
      const agg = new Map<string, { title: string; qty: number; revenuePaise: number }>();
      for (const l of lineRows) {
        const title = mapString(pickCol(l, 'item_title'), 'item_title');
        const qty = mapNumber(pickCol(l, 'qty'), 'qty', { isInteger: true });
        const lineTot = mapMoney(pickCol(l, 'line_tot_paise'), 'line_tot_paise');
        const cur = agg.get(title) || { title, qty: 0, revenuePaise: 0 };
        cur.qty += qty;
        cur.revenuePaise += lineTot;
        agg.set(title, cur);
      }
      topProducts.push(...[...agg.values()].sort((a, b) => b.revenuePaise - a.revenuePaise).slice(0, 5));
    }

    const ordersCount = validOrders.length;
    return {
      range,
      ordersCount,
      pendingCount: validOrders.filter((r) => ['submitted', 'accepted', 'dispatched'].includes(mapString(pickCol(r, 'ws_state'), 'ws_state'))).length,
      revenuePaise,
      paidPaise,
      unpaidPaise,
      aovPaise: ordersCount > 0 ? Math.round(revenuePaise / ordersCount) : 0,
      activeBuyersCount: buyerSet.size,
      fulfillmentSplit: fulfillSplit,
      topProducts,
      dailySeries: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  async exportOrdersCsv(
    wsShopId: string,
    actorUserId: string,
    filters: { state?: string; kind?: string; from?: string; to?: string },
  ) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const q = this.db('ws_order as w')
      .leftJoin('shop_store as bs', 'w.buyer_shop_id', 'bs.id')
      .select(
        'w.order_no',
        'w.inv_no',
        'w.ws_state',
        'w.order_kind',
        'w.fulfill_mode',
        'w.pay_state',
        'w.pay_terms',
        'w.subtotal_paise',
        'w.gst_paise',
        'w.total_paise',
        'w.created_utc',
        'w.raw_buyer_name',
        'bs.store_name as buyer_name',
      )
      .where('w.ws_shop_id', cleanWsId)
      .orderBy('w.created_utc', 'desc');

    if (filters.state) q.andWhere('w.ws_state', filters.state);
    if (filters.kind) q.andWhere('w.order_kind', filters.kind);
    if (filters.from) {
      const fromDt = new Date(filters.from);
      if (Number.isNaN(fromDt.getTime())) throw new AuthError(400, 'INVALID_DATE', 'Invalid from date.');
      q.andWhere('w.created_utc', '>=', fromDt);
    }
    if (filters.to) {
      const toDt = new Date(filters.to);
      if (Number.isNaN(toDt.getTime())) throw new AuthError(400, 'INVALID_DATE', 'Invalid to date.');
      q.andWhere('w.created_utc', '<=', toDt);
    }

    const rows = await q;
    const esc = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = 'order_no,inv_no,buyer_name,ws_state,order_kind,fulfill_mode,pay_state,pay_terms,subtotal_inr,gst_inr,total_inr,created_utc';
    const lines = rows.map((r) => [
      esc(pickCol(r, 'order_no')),
      esc(pickCol(r, 'inv_no') ?? ''),
      esc(pickCol(r, 'buyer_name') ?? pickCol(r, 'raw_buyer_name') ?? 'Walk-in Buyer'),
      esc(pickCol(r, 'ws_state')),
      esc(pickCol(r, 'order_kind') ?? 'online'),
      esc(pickCol(r, 'fulfill_mode') ?? 'delivery'),
      esc(pickCol(r, 'pay_state') ?? 'unpaid'),
      esc(pickCol(r, 'pay_terms') ?? ''),
      (mapMoney(pickCol(r, 'subtotal_paise'), 'subtotal_paise') / 100).toFixed(2),
      (mapMoney(pickCol(r, 'gst_paise'), 'gst_paise') / 100).toFixed(2),
      (mapMoney(pickCol(r, 'total_paise'), 'total_paise') / 100).toFixed(2),
      esc(parseDbTimestampToUtcIso(pickCol(r, 'created_utc'))),
    ].join(','));

    await this.db('audit_event').insert({
      id: assertUuid36(crypto.randomUUID(), 'auditId'),
      actor_user_id: actorUserId,
      entity_kind: 'shop_store',
      entity_id: cleanWsId,
      action_code: 'wholesale.orders_exported',
      payload_json: JSON.stringify({ rowCount: rows.length, filters }),
      created_utc: new Date(),
    });

    return [header, ...lines].join('\n');
  }
}
