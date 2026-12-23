import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { HeuristicSuggestionProvider, type ISuggestionProvider } from '../suggestionProvider.js';
import { computeCustomerCycleMath, computeItemRestockMath } from './forecastMath.js';
export { computeCustomerCycleMath, computeItemRestockMath };

export interface ShopRestockSuggestionDto {
  invItemId: string;
  catItemId: string;
  itemName: string;
  brandName: string;
  availableQty: number;
  lowThresh: number;
  status: 'ok' | 'reorder' | 'not_enough_data';
  dailySalesRate: number | null;
  daysOfStockLeft: number | null;
  suggestedReorderQty: number | null;
  paidBillCount28d: number;
  wholesaleOffers: Array<{
    wsShopId: string;
    wsName: string;
    invItemId: string;
    unitPaise: number;
    availableQty: number;
    priceInclTax: boolean;
  }>;
}

export interface CustomerPantryItemDto {
  catItemId: string;
  itemName: string;
  packLabel: string;
  status: 'reorder_soon' | 'stocked' | 'not_enough_data';
  avgCycleDays: number | null;
  daysRemaining: number | null;
  purchaseCount: number;
  bestShopId: string | null;
  bestShopName: string | null;
  bestInvItemId: string | null;
  bestSellPaise: number | null;
}

export class ForecastService extends HeuristicSuggestionProvider implements ISuggestionProvider {
  constructor(
    private readonly db: Knex,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    super();
  }

  async getShopRestockSuggestions(shopId: string, now: Date = new Date()): Promise<{
    targetDays: number;
    windowDays: number;
    items: ShopRestockSuggestionDto[];
  }> {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const targetDays = Math.max(7, Number(this.env.RESTOCK_TARGET_DAYS) || 14);
    const cutoff = new Date(now.getTime() - 28 * 86_400_000);

    const invRows = await this.db('shop_inventory as si')
      .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
      .select('si.*', 'gc.item_name', 'gc.brand_name')
      .where({ 'si.shop_id': cleanShopId, 'si.is_active': 1 })
      .orderBy('gc.item_name', 'asc');

    const salesRows = await this.db('bill_line as bl')
      .join('bill_doc as b', 'bl.bill_id', 'b.id')
      .select('bl.inv_item_id', 'bl.qty', 'b.id as bill_id')
      .where('b.shop_id', cleanShopId)
      .whereIn('b.bill_state', ['paid', 'closed'])
      .andWhere('b.created_utc', '>=', cutoff);

    const qtyByInv = new Map<string, number>();
    const billIdsByInv = new Map<string, Set<string>>();
    for (const r of salesRows) {
      const invId = mapString(pickCol(r, 'inv_item_id'), 'inv_item_id');
      const qty = mapNumber(pickCol(r, 'qty'), 'qty', { isInteger: true });
      const bid = mapString(pickCol(r, 'bill_id'), 'bill_id');
      qtyByInv.set(invId, (qtyByInv.get(invId) ?? 0) + qty);
      const s = billIdsByInv.get(invId) ?? new Set<string>();
      s.add(bid);
      billIdsByInv.set(invId, s);
    }

    const catIds = invRows.map((r) => mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'));
    const wsRows =
      catIds.length > 0
        ? await this.db('shop_inventory as si')
            .join('shop_store as ws', 'si.shop_id', 'ws.id')
            .select('si.id', 'si.cat_item_id', 'si.sell_paise', 'si.stock_qty', 'si.resv_qty', 'ws.id as ws_id', 'ws.store_name', 'ws.ws_price_incl_tax')
            .where({
              'ws.store_kind': 'wholesale',
              'ws.verify_state': 'verified',
              'ws.app_state': 'approved',
              'ws.is_susp': 0,
              'si.is_active': 1,
            })
            .whereIn('si.cat_item_id', catIds)
        : [];

    const wsOffersByCat = new Map<string, ShopRestockSuggestionDto['wholesaleOffers']>();
    for (const w of wsRows) {
      const avail = Math.max(
        0,
        mapNumber(pickCol(w, 'stock_qty'), 'stock_qty', { isInteger: true }) -
          mapNumber(pickCol(w, 'resv_qty'), 'resv_qty', { isInteger: true }),
      );
      if (avail <= 0) continue;
      const cid = mapString(pickCol(w, 'cat_item_id'), 'cat_item_id');
      const list = wsOffersByCat.get(cid) ?? [];
      list.push({
        wsShopId: mapString(pickCol(w, 'ws_id'), 'ws_id'),
        wsName: mapString(pickCol(w, 'store_name'), 'store_name'),
        invItemId: mapString(pickCol(w, 'id'), 'id'),
        unitPaise: mapMoney(pickCol(w, 'sell_paise'), 'sell_paise'),
        availableQty: avail,
        priceInclTax: mapFlag(pickCol(w, 'ws_price_incl_tax') ?? 0),
      });
      wsOffersByCat.set(cid, list);
    }

    const items: ShopRestockSuggestionDto[] = invRows.map((inv) => {
      const invId = mapString(pickCol(inv, 'id'), 'id');
      const cid = mapString(pickCol(inv, 'cat_item_id'), 'cat_item_id');
      const avail = Math.max(
        0,
        mapNumber(pickCol(inv, 'stock_qty'), 'stock_qty', { isInteger: true }) -
          mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true }),
      );
      const lowThresh = mapNumber(pickCol(inv, 'low_thresh') ?? 3, 'low_thresh', { isInteger: true });
      const totalQty28d = qtyByInv.get(invId) ?? 0;
      const paidCnt = billIdsByInv.get(invId)?.size ?? 0;
      const math = computeItemRestockMath({
        availableQty: avail,
        lowThresh,
        totalQty28d,
        paidBillCount28d: paidCnt,
        targetDays,
      });

      return {
        invItemId: invId,
        catItemId: cid,
        itemName: mapString(pickCol(inv, 'item_name'), 'item_name'),
        brandName: mapOptionalString(pickCol(inv, 'brand_name')) || '',
        availableQty: avail,
        lowThresh,
        ...math,
        paidBillCount28d: paidCnt,
        wholesaleOffers: (wsOffersByCat.get(cid) ?? []).sort((a, b) => a.unitPaise - b.unitPaise),
      };
    });

    items.sort((a, b) => {
      const rank = (s: string) => (s === 'reorder' ? 0 : s === 'ok' ? 1 : 2);
      return rank(a.status) - rank(b.status) || a.availableQty - b.availableQty;
    });

    return { targetDays, windowDays: 28, items };
  }

  async getCustomerPantryForecast(userId: string, now: Date = new Date()): Promise<{
    monthlySpentPaise: number;
    hasEnoughData: boolean;
    items: CustomerPantryItemDto[];
  }> {
    const cleanUid = assertUuid36(userId, 'userId');
    const monthCutoff = new Date(now.getTime() - 30 * 86_400_000);

    const bills = await this.db('bill_doc')
      .select('id', 'total_paise', 'created_utc')
      .where({ cust_user_id: cleanUid })
      .whereIn('bill_state', ['paid', 'closed'])
      .orderBy('created_utc', 'desc');

    const monthlySpentPaise = bills
      .filter((b) => new Date(parseDbTimestampToUtcIso(pickCol(b, 'created_utc'))).getTime() >= monthCutoff.getTime())
      .reduce((acc, b) => acc + mapMoney(pickCol(b, 'total_paise'), 'total_paise'), 0);

    const historyRows = await this.db('bill_line as bl')
      .join('bill_doc as b', 'bl.bill_id', 'b.id')
      .join('shop_inventory as si', 'bl.inv_item_id', 'si.id')
      .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
      .select('gc.id as cat_id', 'gc.item_name', 'gc.pack_qty', 'gc.pack_unit', 'b.created_utc')
      .where('b.cust_user_id', cleanUid)
      .whereIn('b.bill_state', ['paid', 'closed']);

    const byCat = new Map<string, { itemName: string; packLabel: string; tsMs: number[] }>();
    for (const r of historyRows) {
      const cid = mapString(pickCol(r, 'cat_id'), 'cat_id');
      const cur = byCat.get(cid) ?? {
        itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
        packLabel: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
        tsMs: [],
      };
      cur.tsMs.push(new Date(parseDbTimestampToUtcIso(pickCol(r, 'created_utc'))).getTime());
      byCat.set(cid, cur);
    }

    const catIds = Array.from(byCat.keys());
    const retailOffers =
      catIds.length > 0
        ? await this.db('shop_inventory as si')
            .join('shop_store as s', 'si.shop_id', 's.id')
            .select('si.id', 'si.cat_item_id', 'si.sell_paise', 'si.stock_qty', 'si.resv_qty', 's.id as shop_id', 's.store_name')
            .where({
              's.store_kind': 'retail',
              's.verify_state': 'verified',
              's.app_state': 'approved',
              's.is_susp': 0,
              's.is_open': 1,
              'si.is_active': 1,
            })
            .whereIn('si.cat_item_id', catIds)
            .andWhereRaw('(si.stock_qty - si.resv_qty) > 0')
            .orderBy('si.sell_paise', 'asc')
        : [];

    const bestOfferByCat = new Map<string, { shopId: string; storeName: string; invItemId: string; sellPaise: number }>();
    for (const r of retailOffers) {
      const cid = mapString(pickCol(r, 'cat_item_id'), 'cat_item_id');
      if (bestOfferByCat.has(cid)) continue;
      bestOfferByCat.set(cid, {
        shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
        storeName: mapString(pickCol(r, 'store_name'), 'store_name'),
        invItemId: mapString(pickCol(r, 'id'), 'id'),
        sellPaise: mapMoney(pickCol(r, 'sell_paise'), 'sell_paise'),
      });
    }

    const items: CustomerPantryItemDto[] = Array.from(byCat.entries()).map(([cid, info]) => {
      const cycle = computeCustomerCycleMath({ purchaseTimestampsMs: info.tsMs, nowMs: now.getTime() });
      const best = bestOfferByCat.get(cid);
      return {
        catItemId: cid,
        itemName: info.itemName,
        packLabel: info.packLabel,
        ...cycle,
        purchaseCount: info.tsMs.length,
        bestShopId: best?.shopId ?? null,
        bestShopName: best?.storeName ?? null,
        bestInvItemId: best?.invItemId ?? null,
        bestSellPaise: best?.sellPaise ?? null,
      };
    });

    const hasEnoughData = items.some((i) => i.status !== 'not_enough_data');
    return { monthlySpentPaise, hasEnoughData, items };
  }
}
