import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  pickCol,
} from '../../db/rowMapper.js';
import type { BillService } from '../billing/billService.js';
import { computeCatalogSimilarity } from '../catalogNormalizer.js';
import { haversineKm, readServiceAreaConfig } from '../shopService.js';
import {
  DeterministicSmartCartOptimizer,
  parseRawShoppingToken,
  verifyStateWeight,
  type ISmartCartOptimizer,
  type SmartCartMode,
  type SmartCartOptimizationResult,
  type SmartCartShopStock,
  type SmartCartWantedItem,
} from './smartCartOptimizer.js';

export class SmartCartService {
  private readonly optimizer: ISmartCartOptimizer;

  constructor(
    private readonly db: Knex,
    private readonly billService: BillService,
    private readonly env: NodeJS.ProcessEnv = process.env,
    optimizerOverride?: ISmartCartOptimizer,
  ) {
    this.optimizer = optimizerOverride ?? new DeterministicSmartCartOptimizer();
  }

  async optimize(params: {
    lat?: number;
    lng?: number;
    radiusKm?: number;
    mode?: SmartCartMode;
    preferVerifiedQuality?: boolean;
    fulfillMode?: 'delivery' | 'pickup';
    lines: Array<{ rawText?: string; catItemId?: string; qty?: number }>;
  }): Promise<SmartCartOptimizationResult> {
    const areaCfg = readServiceAreaConfig(this.env);
    const centerLat = typeof params.lat === 'number' && Number.isFinite(params.lat) ? params.lat : areaCfg.centerLat;
    const centerLng = typeof params.lng === 'number' && Number.isFinite(params.lng) ? params.lng : areaCfg.centerLng;
    const radiusKm = typeof params.radiusKm === 'number' && params.radiusKm > 0 ? Math.min(50, params.radiusKm) : areaCfg.maxRadiusKm;

    const allCatalog = await this.db('global_catalog').select(
      'id', 'item_name', 'brand_name', 'pack_qty', 'pack_unit', 'norm_name', 'norm_brand', 'norm_qty', 'norm_unit', 'verify_state',
    );
    const stockedRows = await this.db('shop_inventory as si')
      .join('shop_store as s', 's.id', 'si.shop_id')
      .where({
        's.store_kind': 'retail',
        's.verify_state': 'verified',
        's.app_state': 'approved',
        's.is_susp': 0,
        's.is_open': 1,
        'si.is_active': 1,
      })
      .whereRaw('(si.stock_qty - si.resv_qty) > 0')
      .distinct('si.cat_item_id');
    const stockedCatIds = new Set(stockedRows.map((r) => mapString(pickCol(r, 'cat_item_id'), 'cat_item_id')));

    const catById = new Map<string, Record<string, unknown>>();
    for (const c of allCatalog) {
      catById.set(mapString(pickCol(c, 'id'), 'id'), c);
    }

    const wanted: SmartCartWantedItem[] = [];
    const unmatchedQueries: string[] = [];

    for (const entry of params.lines) {
      if (entry.catItemId) {
        const cleanCatId = assertUuid36(entry.catItemId, 'catItemId');
        const c = catById.get(cleanCatId);
        if (!c) {
          unmatchedQueries.push(entry.rawText || cleanCatId);
          continue;
        }
        const vs = mapString(pickCol(c, 'verify_state'), 'verify_state') as 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
        wanted.push({
          rawQuery: entry.rawText || mapString(pickCol(c, 'item_name'), 'item_name'),
          catItemId: cleanCatId,
          itemName: mapString(pickCol(c, 'item_name'), 'item_name'),
          brandName: mapOptionalString(pickCol(c, 'brand_name')) || '',
          packLabel: `${mapString(pickCol(c, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(c, 'pack_unit'), 'pack_unit')}`,
          qty: Math.max(1, Math.min(50, Math.round(entry.qty || 1))),
          verifyState: vs,
          qualityScore: verifyStateWeight(vs),
        });
        continue;
      }

      const raw = (entry.rawText || '').trim();
      if (!raw) continue;
      const parsed = parseRawShoppingToken(raw);
      let bestRow: Record<string, unknown> | null = null;
      let bestSim = 0;

      for (const c of allCatalog) {
        const fullNorm = `${mapString(pickCol(c, 'norm_brand'), 'norm_brand')} ${mapString(pickCol(c, 'norm_name'), 'norm_name')}`.trim();
        let sim = Math.max(
          computeCatalogSimilarity(parsed.normTokens, mapString(pickCol(c, 'norm_name'), 'norm_name')),
          computeCatalogSimilarity(parsed.normTokens, fullNorm),
        );
        if (parsed.normUnit && mapString(pickCol(c, 'norm_unit'), 'norm_unit') === parsed.normUnit && mapString(pickCol(c, 'norm_qty'), 'norm_qty') === parsed.normQty) {
          sim = Math.min(1, sim + 0.12);
        } else if (parsed.normUnit && mapString(pickCol(c, 'norm_unit'), 'norm_unit') !== parsed.normUnit) {
          sim -= 0.15;
        }
        const cidCandidate = mapString(pickCol(c, 'id'), 'id');
        if (sim >= 0.65 && stockedCatIds.has(cidCandidate)) {
          sim += 0.01;
        }
        if (sim > bestSim) {
          bestSim = sim;
          bestRow = c;
        }
      }

      // Conservative match threshold: never guess low-confidence lines
      if (!bestRow || bestSim < 0.65) {
        unmatchedQueries.push(raw);
        continue;
      }
      const vs = mapString(pickCol(bestRow, 'verify_state'), 'verify_state') as 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
      const cid = mapString(pickCol(bestRow, 'id'), 'id');
      const qty = Math.max(1, Math.min(50, Math.round(entry.qty || parsed.qty || 1)));
      const existing = wanted.find((w) => w.catItemId === cid);
      if (existing) {
        existing.qty += qty;
      } else {
        wanted.push({
          rawQuery: raw,
          catItemId: cid,
          itemName: mapString(pickCol(bestRow, 'item_name'), 'item_name'),
          brandName: mapOptionalString(pickCol(bestRow, 'brand_name')) || '',
          packLabel: `${mapString(pickCol(bestRow, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(bestRow, 'pack_unit'), 'pack_unit')}`,
          qty,
          verifyState: vs,
          qualityScore: verifyStateWeight(vs),
        });
      }
    }

    const retailShops = await this.db('shop_store')
      .where({ store_kind: 'retail', verify_state: 'verified', app_state: 'approved', is_susp: 0, is_open: 1 });
    const inRange = retailShops
      .map((s) => {
        const lat = mapNumber(pickCol(s, 'lat_dec'), 'lat_dec');
        const lng = mapNumber(pickCol(s, 'lng_dec'), 'lng_dec');
        const distKm = Math.round(haversineKm({ lat: centerLat, lng: centerLng }, { lat, lng }) * 10) / 10;
        return { row: s, distKm };
      })
      .filter((x) => x.distKm <= radiusKm);

    const shopStocks: SmartCartShopStock[] = [];
    if (inRange.length > 0 && wanted.length > 0) {
      const shopIds = inRange.map((x) => mapString(pickCol(x.row, 'id'), 'id'));
      const wantedCatIds = wanted.map((w) => w.catItemId);
      const invRows = await this.db('shop_inventory as si')
        .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
        .select('si.*', 'gc.verify_state')
        .whereIn('si.shop_id', shopIds)
        .whereIn('si.cat_item_id', wantedCatIds)
        .where({ 'si.is_active': 1 });

      const shopBillCat = new Map(
        inRange.map((x) => [
          mapString(pickCol(x.row, 'id'), 'id'),
          mapString(pickCol(x.row, 'bill_cat'), 'bill_cat') as 'local' | 'gst',
        ]),
      );
      const mapByShop = new Map<string, SmartCartShopStock['itemsByCatId']>();
      for (const r of invRows) {
        const sid = mapString(pickCol(r, 'shop_id'), 'shop_id');
        const cid = mapString(pickCol(r, 'cat_item_id'), 'cat_item_id');
        const hsnConf = mapFlag(pickCol(r, 'hsn_conf'));
        if (shopBillCat.get(sid) === 'gst' && !hsnConf) {
          continue;
        }
        const avail = Math.max(
          0,
          mapNumber(pickCol(r, 'stock_qty'), 'stock_qty', { isInteger: true }) -
            mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true }),
        );
        const m = mapByShop.get(sid) ?? new Map();
        const vs = mapString(pickCol(r, 'verify_state'), 'verify_state') as 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
        // Prefer lowest price or higher availability per shop if duplicate
        m.set(cid, {
          invItemId: mapString(pickCol(r, 'id'), 'id'),
          sellPaise: mapMoney(pickCol(r, 'sell_paise'), 'sell_paise'),
          availableQty: avail,
          hsnConf,
          verifyState: hsnConf && vs === 'ai_generated' ? 'shopkeeper_confirmed' : vs,
        });
        mapByShop.set(sid, m);
      }

      for (const { row, distKm } of inRange) {
        const sid = mapString(pickCol(row, 'id'), 'id');
        shopStocks.push({
          shopId: sid,
          storeName: mapString(pickCol(row, 'store_name'), 'store_name'),
          distKm,
          isDelivNow: mapFlag(pickCol(row, 'is_deliv_now')),
          minDelivFeePaise: mapMoney(pickCol(row, 'min_deliv_fee_paise'), 'min_deliv_fee_paise'),
          minOrderPaise: mapMoney(pickCol(row, 'min_order_paise'), 'min_order_paise'),
          itemsByCatId: mapByShop.get(sid) ?? new Map(),
        });
      }
    }

    const result = this.optimizer.optimize({
      wanted,
      shops: shopStocks,
      mode: params.mode ?? 'balanced',
      preferVerifiedQuality: Boolean(params.preferVerifiedQuality),
      fulfillMode: params.fulfillMode === 'pickup' ? 'pickup' : 'delivery',
      maxShops: 3,
    });
    return { ...result, unmatchedQueries };
  }

  /** Creates real server-backed per-shop draft bills re-priced strictly from live shop_inventory. */
  async createDraftCarts(
    custUserId: string,
    input: {
      fulfillMode?: 'delivery' | 'pickup';
      addressId?: string | null;
      carts: Array<{ shopId: string; items: Array<{ invItemId: string; qty: number }> }>;
    },
  ) {
    const drafts = [];
    for (const c of input.carts) {
      if (!c.items || c.items.length === 0) continue;
      const bill = await this.billService.createCustomerDraft(custUserId, {
        shopId: c.shopId,
        fulfillMode: input.fulfillMode === 'pickup' ? 'pickup' : 'delivery',
        addressId: input.addressId ?? null,
        items: c.items,
      });
      drafts.push(bill);
    }
    return { createdCount: drafts.length, bills: drafts };
  }
}
