import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import { haversineKm } from '../shopService.js';
import type { SseHub } from '../sseHub.js';
import { computeWholesaleOrder } from './wholesaleMoneyEngine.js';
import { attachLinesToWholesaleOrders } from './wholesaleOrderMapper.js';
import { assignNextWholesaleSeq } from './wholesaleSeq.js';
import { assertWholesaleTransition, type WholesaleOrderState } from './wholesaleStateMachine.js';
import { addDeliveredOrderToRetailStockTx } from './wholesaleStockHelper.js';

export interface BuyerShopContext {
  id: string;
  storeName: string;
  gstinCode: string | null;
  stateCode: string | null;
  lat: number;
  lng: number;
}

export class WholesaleBuyerService {
  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
  ) {}

  async listApprovedWholesalers(buyer: BuyerShopContext) {
    const wsShops = await this.db('shop_store')
      .where({ store_kind: 'wholesale', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
      .orderBy('store_name', 'asc');

    const countsRaw = await this.db('shop_inventory')
      .select('shop_id')
      .count({ cnt: '*' })
      .where({ is_active: 1 })
      .andWhereRaw('(stock_qty - resv_qty) > 0')
      .groupBy('shop_id');
    const countMap = new Map<string, number>();
    for (const c of countsRaw) {
      countMap.set(mapString(pickCol(c, 'shop_id'), 'shop_id'), mapNumber(pickCol(c, 'cnt'), 'cnt', { isInteger: true }));
    }

    return wsShops.map((s) => {
      const id = mapString(pickCol(s, 'id'), 'id');
      const lat = mapNumber(pickCol(s, 'lat_dec'), 'lat_dec');
      const lng = mapNumber(pickCol(s, 'lng_dec'), 'lng_dec');
      return {
        id,
        storeName: mapString(pickCol(s, 'store_name'), 'store_name'),
        addrLine: mapOptionalString(pickCol(s, 'addr_line')) || '',
        gstinCode: mapOptionalString(pickCol(s, 'gstin_code')),
        stateCode: mapOptionalString(pickCol(s, 'state_code')),
        isOpen: mapFlag(pickCol(s, 'is_open')),
        minOrderPaise: mapMoney(pickCol(s, 'min_order_paise') ?? 0, 'min_order_paise'),
        wsPriceInclTax: mapFlag(pickCol(s, 'ws_price_incl_tax') ?? 0),
        distKm: Math.round(haversineKm({ lat: buyer.lat, lng: buyer.lng }, { lat, lng }) * 10) / 10,
        activeSkuCount: countMap.get(id) ?? 0,
      };
    });
  }

  async getWholesalerCatalogue(wsShopId: string, searchQ?: string) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const ws = await this.db('shop_store')
      .where({ id: cleanWsId, store_kind: 'wholesale', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
      .first();
    if (!ws) throw new AuthError(404, 'WHOLESALER_NOT_FOUND', 'Approved wholesaler store not found.');

    const rows = await this.db('shop_inventory as si')
      .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
      .select(
        'si.id', 'si.cat_item_id', 'si.mrp_paise', 'si.sell_paise', 'si.stock_qty', 'si.resv_qty',
        'si.gst_bps_ovrd', 'si.hsn_conf', 'si.selling_unit', 'si.retail_units_per_unit', 'si.min_order_qty',
        'gc.item_name', 'gc.brand_name', 'gc.pack_qty', 'gc.pack_unit', 'gc.category_code',
        'gc.hsn_code', 'gc.gst_bps', 'gc.barcode_ean',
      )
      .where({ 'si.shop_id': cleanWsId, 'si.is_active': 1 })
      .orderBy('gc.item_name', 'asc');

    const term = (searchQ || '').trim().toLowerCase();
    const wsPriceInclTax = mapFlag(pickCol(ws, 'ws_price_incl_tax') ?? 0);

    const items = rows
      .map((r) => {
        const stockQty = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty', { isInteger: true });
        const resvQty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });
        const ovrd = pickCol<number | null>(r, 'gst_bps_ovrd');
        const gstBps = ovrd !== null && ovrd !== undefined ? mapNumber(ovrd, 'gst_bps_ovrd', { isInteger: true }) : mapNumber(pickCol(r, 'gst_bps'), 'gst_bps', { isInteger: true });
        return {
          invItemId: mapString(pickCol(r, 'id'), 'id'),
          catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
          itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
          brandName: mapOptionalString(pickCol(r, 'brand_name')) || '',
          packLabel: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
          category: mapOptionalString(pickCol(r, 'category_code')) || 'All essentials',
          hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
          barcodeEan: mapOptionalString(pickCol(r, 'barcode_ean')),
          mrpPaise: mapMoney(pickCol(r, 'mrp_paise'), 'mrp_paise'),
          unitPaise: mapMoney(pickCol(r, 'sell_paise'), 'sell_paise'),
          availableQty: Math.max(0, stockQty - resvQty),
          gstBps,
          priceInclTax: wsPriceInclTax,
          sellingUnit: mapOptionalString(pickCol(r, 'selling_unit')) || 'pack',
          retailUnitsPerUnit: mapNumber(pickCol(r, 'retail_units_per_unit') ?? 1, 'retail_units_per_unit', { isInteger: true }),
          minOrderQty: mapNumber(pickCol(r, 'min_order_qty') ?? 1, 'min_order_qty', { isInteger: true }),
        };
      })
      .filter((it) => !term || `${it.itemName} ${it.brandName} ${it.category} ${it.barcodeEan || ''}`.toLowerCase().includes(term));

    return {
      wholesaler: {
        id: cleanWsId,
        storeName: mapString(pickCol(ws, 'store_name'), 'store_name'),
        gstinCode: mapOptionalString(pickCol(ws, 'gstin_code')),
        stateCode: mapOptionalString(pickCol(ws, 'state_code')),
        minOrderPaise: mapMoney(pickCol(ws, 'min_order_paise') ?? 0, 'min_order_paise'),
        wsPriceInclTax,
      },
      items,
    };
  }

  async createWholesaleOrder(params: {
    buyer: BuyerShopContext;
    actorUserId: string;
    wsShopId: string;
    buyerGstin?: string | null;
    payTerms?: string | null;
    items: Array<{ invItemId: string; qty: number }>;
  }) {
    const cleanWsId = assertUuid36(params.wsShopId, 'wsShopId');
    if (!params.items || params.items.length === 0) {
      throw new AuthError(400, 'EMPTY_WHOLESALE_ORDER', 'Select at least one bulk item to order.');
    }

    const now = new Date();
    return withTransaction(this.db, async (trx) => {
      const ws = await trx('shop_store')
        .where({ id: cleanWsId, store_kind: 'wholesale', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
        .first();
      if (!ws) throw new AuthError(404, 'WHOLESALER_NOT_FOUND', 'Approved wholesaler store not found.');

      const wsName = mapString(pickCol(ws, 'store_name'), 'store_name');
      const wsGstin = mapOptionalString(pickCol(ws, 'gstin_code'));
      const wsState = mapOptionalString(pickCol(ws, 'state_code'));
      const minOrderPaise = mapMoney(pickCol(ws, 'min_order_paise') ?? 0, 'min_order_paise');
      const priceInclTax = mapFlag(pickCol(ws, 'ws_price_incl_tax') ?? 0);

      const lineInputs = [];
      for (const reqItem of params.items) {
        const cleanInvId = assertUuid36(reqItem.invItemId, 'invItemId');
        const inv = await trx('shop_inventory as si')
          .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
          .select('si.*', 'gc.item_name', 'gc.gst_bps')
          .where({ 'si.id': cleanInvId, 'si.shop_id': cleanWsId, 'si.is_active': 1 })
          .first();
        if (!inv) throw new AuthError(404, 'ITEM_NOT_FOUND', `Bulk item ${cleanInvId} not found at this wholesaler.`);
        const avail = mapNumber(pickCol(inv, 'stock_qty'), 'stock_qty', { isInteger: true }) -
          mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true });
        const minQty = mapNumber(pickCol(inv, 'min_order_qty') ?? 1, 'min_order_qty', { isInteger: true });
        if (reqItem.qty < minQty) {
          throw new AuthError(400, 'MIN_ITEM_QTY_NOT_MET', `Minimum order quantity is ${minQty} for ${pickCol(inv, 'item_name')}.`);
        }
        if (reqItem.qty > avail) {
          throw new AuthError(409, 'INSUFFICIENT_WHOLESALE_STOCK', `Requested ${reqItem.qty} exceeds available stock (${avail}) for ${pickCol(inv, 'item_name')}.`);
        }
        const ovrd = pickCol<number | null>(inv, 'gst_bps_ovrd');
        const gstBps = ovrd !== null && ovrd !== undefined ? mapNumber(ovrd, 'gst_bps_ovrd', { isInteger: true }) : mapNumber(pickCol(inv, 'gst_bps'), 'gst_bps', { isInteger: true });
        lineInputs.push({
          invItemId: cleanInvId,
          catItemId: mapString(pickCol(inv, 'cat_item_id'), 'cat_item_id'),
          itemTitle: mapString(pickCol(inv, 'item_name'), 'item_name'),
          qty: Number(reqItem.qty),
          unitPaise: mapMoney(pickCol(inv, 'sell_paise'), 'sell_paise'),
          priceInclTax,
          gstBps,
        });
      }

      const resolvedGstin = (params.buyerGstin ?? params.buyer.gstinCode)?.trim().toUpperCase() || null;
      const calc = computeWholesaleOrder({
        wsGstin,
        wsStateCode: wsState,
        buyerGstin: resolvedGstin,
        posStateCode: params.buyer.stateCode || (resolvedGstin ? resolvedGstin.slice(0, 2) : wsState),
        minOrderPaise,
        lines: lineInputs,
      });

      const seq = await assignNextWholesaleSeq(trx, { wsShopId: cleanWsId, storeName: wsName, kind: 'order', atDate: now });
      const orderId = newUuid();
      await trx('ws_order').insert({
        id: orderId,
        order_no: seq.docNo,
        order_no_key: seq.docKey,
        buyer_shop_id: params.buyer.id,
        ws_shop_id: cleanWsId,
        ws_state: 'submitted',
        buyer_gstin: resolvedGstin,
        pos_state_code: params.buyer.stateCode || wsState,
        taxable_paise: calc.taxablePaise,
        cgst_paise: calc.cgstPaise,
        sgst_paise: calc.sgstPaise,
        igst_paise: calc.igstPaise,
        subtotal_paise: calc.subtotalPaise,
        gst_paise: calc.gstPaise,
        total_paise: calc.totalPaise,
        inv_no: null,
        inv_no_key: null,
        pay_terms: (params.payTerms || 'Net 7 days / offline transfer').slice(0, 60),
        pay_state: 'unpaid',
        stock_added: 0,
        created_utc: now,
        updated_utc: now,
      });

      for (const line of calc.lines) {
        await trx('ws_order_line').insert({
          id: newUuid(),
          ws_order_id: orderId,
          inv_item_id: line.invItemId,
          item_title: line.itemTitle,
          qty: line.qty,
          unit_paise: line.unitPaise,
          price_incl_tax: line.priceInclTax ? 1 : 0,
          gst_bps: line.gstBps,
          tax_paise: line.taxPaise,
          line_tot_paise: line.lineTotPaise,
        });
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'ws_order',
        entity_id: orderId,
        action_code: 'wholesale.submitted',
        payload_json: JSON.stringify({ orderNo: seq.docNo, wsShopId: cleanWsId, totalPaise: calc.totalPaise }),
        created_utc: now,
      });

      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { orderId, orderNo: seq.docNo, wsState: 'submitted' });
      return { orderId, orderNo: seq.docNo, ...calc };
    });
  }

  async listBuyerOrders(buyerShopId: string) {
    const orders = await this.db('ws_order as w')
      .join('shop_store as ws', 'w.ws_shop_id', 'ws.id')
      .select('w.*', 'ws.store_name as ws_name', 'ws.gstin_code as ws_gstin', 'ws.state_code as ws_state_code')
      .where('w.buyer_shop_id', buyerShopId)
      .andWhereNot('w.order_kind', 'raw')
      .orderBy('w.created_utc', 'desc');

    return attachLinesToWholesaleOrders(this.db, orders);
  }

  async cancelBuyerOrder(buyerShopId: string, actorUserId: string, orderId: string, reason?: string) {
    const cleanId = assertUuid36(orderId, 'orderId');
    const now = new Date();
    return withTransaction(this.db, async (trx) => {
      const order = await trx('ws_order').where({ id: cleanId }).forUpdate().first();
      if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
      if (mapString(pickCol(order, 'buyer_shop_id'), 'buyer_shop_id') !== buyerShopId) {
        throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another shop.');
      }
      const curState = mapString(pickCol(order, 'ws_state'), 'ws_state') as WholesaleOrderState;
      assertWholesaleTransition({ from: curState, to: 'cancelled', actor: 'shopkeeper' });

      await trx('ws_order').where({ id: cleanId }).update({
        ws_state: 'cancelled',
        reject_reason: (reason || 'Cancelled by retail buyer').slice(0, 240),
        updated_utc: now,
      });
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'ws_order',
        entity_id: cleanId,
        action_code: 'wholesale.cancelled_by_buyer',
        payload_json: JSON.stringify({ reason }),
        created_utc: now,
      });
      this.sseHub?.emitToShop(mapString(pickCol(order, 'ws_shop_id'), 'ws_shop_id'), 'wholesale:updated', { orderId: cleanId, wsState: 'cancelled' });
      return { orderId: cleanId, wsState: 'cancelled' };
    });
  }

  async addDeliveredOrderToRetailStock(buyerShopId: string, actorUserId: string, orderId: string) {
    return addDeliveredOrderToRetailStockTx(this.db, buyerShopId, actorUserId, orderId);
  }
}
