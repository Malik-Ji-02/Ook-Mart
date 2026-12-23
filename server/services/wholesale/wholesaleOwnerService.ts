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
import { validateGstin } from '../onboarding/validators.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { attachLinesToWholesaleOrders } from './wholesaleOrderMapper.js';
import { assignNextWholesaleSeq } from './wholesaleSeq.js';
import { assertWholesaleTransition, type WholesaleOrderState } from './wholesaleStateMachine.js';

export class WholesaleOwnerService {
  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
  ) {}

  async getDashboard(wsShopId: string) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const shop = await this.db('shop_store').where({ id: cleanWsId, store_kind: 'wholesale' }).first();
    if (!shop) throw new AuthError(404, 'WHOLESALER_NOT_FOUND', 'Wholesale store not found.');

    const rawOrders = await this.db('ws_order as w')
      .join('shop_store as bs', 'w.buyer_shop_id', 'bs.id')
      .select('w.*', 'bs.store_name as buyer_name')
      .where('w.ws_shop_id', cleanWsId)
      .orderBy('w.created_utc', 'desc');
    const orders = await attachLinesToWholesaleOrders(this.db, rawOrders);

    const invRows = await this.db('shop_inventory as si')
      .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
      .select('si.*', 'gc.item_name', 'gc.brand_name', 'gc.pack_qty', 'gc.pack_unit', 'gc.hsn_code', 'gc.gst_bps')
      .where({ 'si.shop_id': cleanWsId, 'si.is_active': 1 })
      .orderBy('gc.item_name', 'asc');

    const inventory = invRows.map((r) => {
      const stockQty = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty', { isInteger: true });
      const resvQty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });
      const lowThresh = mapNumber(pickCol(r, 'low_thresh') ?? 3, 'low_thresh', { isInteger: true });
      const ovrd = pickCol<number | null>(r, 'gst_bps_ovrd');
      const gstBps = ovrd !== null && ovrd !== undefined ? mapNumber(ovrd, 'gst_bps_ovrd', { isInteger: true }) : mapNumber(pickCol(r, 'gst_bps'), 'gst_bps', { isInteger: true });
      return {
        id: mapString(pickCol(r, 'id'), 'id'),
        catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
        itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
        brandName: mapOptionalString(pickCol(r, 'brand_name')) || '',
        packLabel: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
        mrpPaise: mapMoney(pickCol(r, 'mrp_paise'), 'mrp_paise'),
        unitPaise: mapMoney(pickCol(r, 'sell_paise'), 'sell_paise'),
        stockQty,
        availableQty: Math.max(0, stockQty - resvQty),
        lowThresh,
        isLowStock: stockQty - resvQty <= lowThresh,
        hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
        gstBps,
      };
    });

    const acceptedOrLater = orders.filter((o) => ['accepted', 'dispatched', 'delivered'].includes(o.wsState));
    const revenuePaise = acceptedOrLater.reduce((a, o) => a + o.totalPaise, 0);
    const pendingCount = orders.filter((o) => ['submitted', 'accepted', 'dispatched'].includes(o.wsState)).length;
    const lowStockCount = inventory.filter((i) => i.isLowStock).length;

    return {
      shop: {
        id: cleanWsId,
        storeName: mapString(pickCol(shop, 'store_name'), 'store_name'),
        addrLine: mapOptionalString(pickCol(shop, 'addr_line')) || '',
        gstinCode: mapOptionalString(pickCol(shop, 'gstin_code')),
        stateCode: mapOptionalString(pickCol(shop, 'state_code')),
        isOpen: mapFlag(pickCol(shop, 'is_open')),
        minOrderPaise: mapMoney(pickCol(shop, 'min_order_paise') ?? 0, 'min_order_paise'),
        wsPriceInclTax: mapFlag(pickCol(shop, 'ws_price_incl_tax') ?? 0),
      },
      metrics: {
        revenuePaise,
        pendingCount,
        lowStockCount,
        totalSkus: inventory.length,
        totalOrders: orders.length,
      },
      orders,
      inventory,
    };
  }

  async updateSettings(wsShopId: string, actorUserId: string, patch: { wsPriceInclTax?: boolean; minOrderPaise?: number; isOpen?: boolean }) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const updates: Record<string, unknown> = {};
    if (typeof patch.wsPriceInclTax === 'boolean') updates.ws_price_incl_tax = patch.wsPriceInclTax ? 1 : 0;
    if (typeof patch.isOpen === 'boolean') updates.is_open = patch.isOpen ? 1 : 0;
    if (typeof patch.minOrderPaise === 'number') {
      if (!Number.isInteger(patch.minOrderPaise) || patch.minOrderPaise < 0) {
        throw new AuthError(400, 'INVALID_MIN_ORDER', 'Minimum order paise must be a non-negative integer.');
      }
      updates.min_order_paise = patch.minOrderPaise;
    }
    if (Object.keys(updates).length === 0) return { updated: false };

    await this.db('shop_store').where({ id: cleanWsId, store_kind: 'wholesale' }).update(updates);
    await this.db('audit_event').insert({
      id: newUuid(),
      actor_user_id: actorUserId,
      entity_kind: 'shop_store',
      entity_id: cleanWsId,
      action_code: 'wholesale.settings_updated',
      payload_json: JSON.stringify(updates),
      created_utc: new Date(),
    });
    return { updated: true };
  }

  async transitionOrder(
    wsShopId: string,
    actorUserId: string,
    orderId: string,
    action: 'accept' | 'reject' | 'dispatch' | 'deliver' | 'cancel',
    reason?: string,
  ) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const cleanOrderId = assertUuid36(orderId, 'orderId');
    const targetMap: Record<typeof action, WholesaleOrderState> = {
      accept: 'accepted',
      reject: 'rejected',
      dispatch: 'dispatched',
      deliver: 'delivered',
      cancel: 'cancelled',
    };
    const nextState = targetMap[action];
    const now = new Date();

    return withTransaction(this.db, async (trx) => {
      const order = await trx('ws_order').where({ id: cleanOrderId }).forUpdate().first();
      if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
      if (mapString(pickCol(order, 'ws_shop_id'), 'ws_shop_id') !== cleanWsId) {
        throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another wholesaler.');
      }

      const curState = mapString(pickCol(order, 'ws_state'), 'ws_state') as WholesaleOrderState;
      assertWholesaleTransition({ from: curState, to: nextState, actor: 'wholesaler' });

      if (action === 'reject' && (!reason || reason.trim().length < 3)) {
        throw new AuthError(400, 'REJECT_REASON_REQUIRED', 'Please enter a rejection reason (>= 3 characters).');
      }

      let invNo = mapOptionalString(pickCol(order, 'inv_no'));
      let invNoKey = mapOptionalString(pickCol(order, 'inv_no_key'));

      if (action === 'accept') {
        const ws = await trx('shop_store').where({ id: cleanWsId }).first();
        const wsName = mapString(pickCol(ws!, 'store_name'), 'store_name');
        const wsGstin = mapOptionalString(pickCol(ws!, 'gstin_code'));
        const buyerGstin = mapOptionalString(pickCol(order, 'buyer_gstin'));
        const gstPaise = mapMoney(pickCol(order, 'gst_paise'), 'gst_paise');

        if (wsGstin && gstPaise > 0 && (!buyerGstin || !validateGstin(buyerGstin).valid)) {
          throw new AuthError(
            400,
            'BUYER_GSTIN_REQUIRED',
            'Valid buyer GSTIN is required before accepting & issuing a B2B GST tax invoice (CA review required).',
          );
        }

        const lines = await trx('ws_order_line').where({ ws_order_id: cleanOrderId });
        for (const l of lines) {
          const invId = mapString(pickCol(l, 'inv_item_id'), 'inv_item_id');
          const qty = mapNumber(pickCol(l, 'qty'), 'qty', { isInteger: true });
          const affected = await trx('shop_inventory')
            .where({ id: invId, shop_id: cleanWsId })
            .andWhereRaw('(stock_qty - resv_qty) >= ?', [qty])
            .update({
              stock_qty: trx.raw('stock_qty - ?', [qty]),
              updated_utc: now,
            });
          if (affected !== 1) {
            throw new AuthError(
              409,
              'INSUFFICIENT_WHOLESALE_STOCK',
              `Insufficient wholesale stock for "${pickCol(l, 'item_title')}".`,
            );
          }
        }

        if (!invNo) {
          const seq = await assignNextWholesaleSeq(trx, { wsShopId: cleanWsId, storeName: wsName, kind: 'invoice', atDate: now });
          invNo = seq.docNo;
          invNoKey = seq.docKey;
        }
      }

      await trx('ws_order').where({ id: cleanOrderId }).update({
        ws_state: nextState,
        inv_no: invNo,
        inv_no_key: invNoKey,
        reject_reason: reason ? reason.trim().slice(0, 240) : mapOptionalString(pickCol(order, 'reject_reason')),
        updated_utc: now,
      });

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'ws_order',
        entity_id: cleanOrderId,
        action_code: `wholesale.${action}`,
        payload_json: JSON.stringify({ invNo, reason: reason || null }),
        created_utc: now,
      });

      const buyerShopId = mapString(pickCol(order, 'buyer_shop_id'), 'buyer_shop_id');
      this.sseHub?.emitToShop(buyerShopId, 'wholesale:updated', { orderId: cleanOrderId, wsState: nextState, invNo });
      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { orderId: cleanOrderId, wsState: nextState, invNo });
      return { orderId: cleanOrderId, wsState: nextState, invNo };
    });
  }

  async markOrderPaid(wsShopId: string, actorUserId: string, orderId: string, payTerms?: string) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const cleanOrderId = assertUuid36(orderId, 'orderId');
    const now = new Date();

    return withTransaction(this.db, async (trx) => {
      const order = await trx('ws_order').where({ id: cleanOrderId }).forUpdate().first();
      if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
      if (mapString(pickCol(order, 'ws_shop_id'), 'ws_shop_id') !== cleanWsId) {
        throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another wholesaler.');
      }
      const curState = mapString(pickCol(order, 'ws_state'), 'ws_state');
      if (!['accepted', 'dispatched', 'delivered'].includes(curState)) {
        throw new AuthError(409, 'ORDER_NOT_ACCEPTED', 'Only accepted/dispatched/delivered B2B orders can be marked paid.');
      }

      await trx('ws_order').where({ id: cleanOrderId }).update({
        pay_state: 'paid',
        paid_utc: now,
        pay_terms: (payTerms || mapOptionalString(pickCol(order, 'pay_terms')) || 'Offline bank / cash settlement').slice(0, 60),
        updated_utc: now,
      });

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'ws_order',
        entity_id: cleanOrderId,
        action_code: 'wholesale.payment_received',
        payload_json: JSON.stringify({ payTerms }),
        created_utc: now,
      });

      return { orderId: cleanOrderId, payState: 'paid', paidUtc: now.toISOString() };
    });
  }
}
