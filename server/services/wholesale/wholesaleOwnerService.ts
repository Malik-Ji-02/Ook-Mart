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
import { computeWholesaleOrder } from './wholesaleMoneyEngine.js';
import { attachLinesToWholesaleOrders } from './wholesaleOrderMapper.js';
import { assignNextWholesaleSeq } from './wholesaleSeq.js';
import { assertWholesaleTransition, type WholesaleOrderState } from './wholesaleStateMachine.js';
import { applyWholesaleStockCreditInTrx } from './wholesaleStockHelper.js';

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
      .leftJoin('shop_store as bs', 'w.buyer_shop_id', 'bs.id')
      .select('w.*', 'bs.store_name as buyer_name')
      .where('w.ws_shop_id', cleanWsId)
      .orderBy('w.created_utc', 'desc');
    const orders = await attachLinesToWholesaleOrders(this.db, rawOrders);

    const invRows = await this.db('shop_inventory as si')
      .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
      .select('si.*', 'gc.item_name', 'gc.brand_name', 'gc.pack_qty', 'gc.pack_unit', 'gc.hsn_code', 'gc.gst_bps')
      .where({ 'si.shop_id': cleanWsId })
      .orderBy('gc.item_name', 'asc');

    const inventory = invRows.map((r) => {
      const stockQty = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty', { isInteger: true });
      const resvQty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });
      const lowThresh = mapNumber(pickCol(r, 'low_thresh') ?? 3, 'low_thresh', { isInteger: true });
      const ovrd = pickCol<number | null>(r, 'gst_bps_ovrd');
      const gstBps = ovrd !== null && ovrd !== undefined ? mapNumber(ovrd, 'gst_bps_ovrd', { isInteger: true }) : mapNumber(pickCol(r, 'gst_bps'), 'gst_bps', { isInteger: true });
      const imgKey = mapOptionalString(pickCol(r, 'img_key'));
      const imgStatus = mapOptionalString(pickCol(r, 'img_status')) || 'none';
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
        isActive: mapFlag(pickCol(r, 'is_active') ?? 1),
        hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
        gstBps,
        sellingUnit: mapOptionalString(pickCol(r, 'selling_unit')) || 'pack',
        retailUnitsPerUnit: mapNumber(pickCol(r, 'retail_units_per_unit') ?? 1, 'retail_units_per_unit', { isInteger: true }),
        minOrderQty: mapNumber(pickCol(r, 'min_order_qty') ?? 1, 'min_order_qty', { isInteger: true }),
        ownImgStatus: imgStatus,
        ownPreviewUrl: imgKey ? `/api/media/products/${imgKey}` : null,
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

      if (action === 'deliver') {
        const credited = await applyWholesaleStockCreditInTrx(trx, cleanOrderId, actorUserId);
        if (credited.buyerShopId && !credited.alreadyAdded) {
          this.sseHub?.emitToShop(credited.buyerShopId, 'inventory.updated', {
            shopId: credited.buyerShopId,
            sourceOrderId: cleanOrderId,
          });
        }
      }

      const buyerShopId = mapOptionalString(pickCol(order, 'buyer_shop_id'));
      if (buyerShopId) {
        this.sseHub?.emitToShop(buyerShopId, 'wholesale:updated', { orderId: cleanOrderId, wsState: nextState, invNo });
      }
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

      const buyerShopId = mapOptionalString(pickCol(order, 'buyer_shop_id'));
      if (buyerShopId) {
        this.sseHub?.emitToShop(buyerShopId, 'wholesale:updated', { orderId: cleanOrderId, payState: 'paid' });
      }
      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { orderId: cleanOrderId, payState: 'paid' });
      return { orderId: cleanOrderId, payState: 'paid', paidUtc: now.toISOString() };
    });
  }

  async getOrderDetail(wsShopId: string, orderId: string) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const cleanOrderId = assertUuid36(orderId, 'orderId');
    const row = await this.db('ws_order as w')
      .leftJoin('shop_store as bs', 'w.buyer_shop_id', 'bs.id')
      .select('w.*', 'bs.store_name as buyer_name')
      .where('w.id', cleanOrderId)
      .first();
    if (!row) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
    if (mapString(pickCol(row, 'ws_shop_id'), 'ws_shop_id') !== cleanWsId) {
      throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another wholesaler.');
    }
    const [order] = await attachLinesToWholesaleOrders(this.db, [row]);
    const histRows = order.buyerShopId
      ? await this.db('ws_order')
          .where({ ws_shop_id: cleanWsId, buyer_shop_id: order.buyerShopId })
          .whereNot('ws_state', 'cancelled')
          .whereNot('ws_state', 'rejected')
      : [];

    let totalSpendPaise = 0;
    let unpaidPaise = 0;
    let deliveredOrders = 0;
    for (const h of histRows) {
      const tot = mapMoney(pickCol(h, 'total_paise'), 'total_paise');
      totalSpendPaise += tot;
      if ((mapOptionalString(pickCol(h, 'pay_state')) || 'unpaid') !== 'paid') unpaidPaise += tot;
      if (mapString(pickCol(h, 'ws_state'), 'ws_state') === 'delivered') deliveredOrders += 1;
    }

    return {
      order,
      buyerHistory: {
        buyerShopId: order.buyerShopId,
        buyerName: order.buyerName || 'Walk-in Buyer',
        totalOrders: histRows.length,
        deliveredOrders,
        totalSpendPaise,
        unpaidPaise,
      },
    };
  }

  async adjustOrderLines(
    wsShopId: string,
    actorUserId: string,
    orderId: string,
    linesPatch: Array<{ lineId: string; qty: number }>,
  ) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const cleanOrderId = assertUuid36(orderId, 'orderId');
    if (!Array.isArray(linesPatch) || linesPatch.length === 0) {
      throw new AuthError(400, 'EMPTY_PATCH', 'At least one line adjustment is required.');
    }

    return withTransaction(this.db, async (trx) => {
      const order = await trx('ws_order').where({ id: cleanOrderId }).forUpdate().first();
      if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
      if (mapString(pickCol(order, 'ws_shop_id'), 'ws_shop_id') !== cleanWsId) {
        throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another wholesaler.');
      }
      const fulfillMode = mapOptionalString(pickCol(order, 'fulfill_mode')) || 'delivery';
      const orderKind = mapOptionalString(pickCol(order, 'order_kind')) || 'online';
      if (orderKind === 'online' && fulfillMode === 'delivery') {
        throw new AuthError(
          409,
          'WS_DELIVERY_EDIT_FORBIDDEN',
          'Delivery orders cannot be edited after submission; only pickup or counter orders can be adjusted.',
        );
      }
      const curState = mapString(pickCol(order, 'ws_state'), 'ws_state');
      if (!['submitted', 'accepted'].includes(curState)) {
        throw new AuthError(409, 'ORDER_LOCKED', 'Order can no longer be edited in its current state.');
      }
      if ((mapOptionalString(pickCol(order, 'pay_state')) || 'unpaid') === 'paid') {
        throw new AuthError(409, 'ORDER_PAID', 'Paid orders cannot be edited.');
      }

      const ws = await trx('shop_store').where({ id: cleanWsId }).first();
      const wsGstin = mapOptionalString(pickCol(ws!, 'gstin_code'));
      const wsStateCode = mapOptionalString(pickCol(ws!, 'state_code'));
      const posStateCode = mapOptionalString(pickCol(order, 'pos_state_code'));
      const existingLines = await trx('ws_order_line').where({ ws_order_id: cleanOrderId });
      const patchMap = new Map(linesPatch.map((p) => [assertUuid36(p.lineId, 'lineId'), Math.floor(Number(p.qty))]));

      const updatedInputs = existingLines.map((l) => {
        const lid = mapString(pickCol(l, 'id'), 'id');
        const nextQty = patchMap.has(lid) ? patchMap.get(lid)! : mapNumber(pickCol(l, 'qty'), 'qty', { isInteger: true });
        if (!Number.isInteger(nextQty) || nextQty <= 0) {
          throw new AuthError(400, 'INVALID_QTY', 'Adjusted line quantity must be >= 1.');
        }
        return {
          invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
          catItemId: mapOptionalString(pickCol(l, 'cat_item_id')) || '',
          itemTitle: mapString(pickCol(l, 'item_title'), 'item_title'),
          qty: nextQty,
          unitPaise: mapMoney(pickCol(l, 'unit_paise'), 'unit_paise'),
          priceInclTax: mapFlag(pickCol(l, 'price_incl_tax')),
          gstBps: mapNumber(pickCol(l, 'gst_bps'), 'gst_bps', { isInteger: true }),
          lineId: lid,
        };
      });

      const computed = computeWholesaleOrder({
        wsGstin,
        wsStateCode,
        buyerGstin: mapOptionalString(pickCol(order, 'buyer_gstin')),
        posStateCode,
        minOrderPaise: 0,
        requireBuyerGstinForGst: false,
        lines: updatedInputs,
      });

      const now = new Date();
      for (let i = 0; i < existingLines.length; i += 1) {
        const lid = updatedInputs[i].lineId;
        const cl = computed.lines[i];
        await trx('ws_order_line').where({ id: lid }).update({
          qty: cl.qty,
          tax_paise: cl.taxPaise,
          line_tot_paise: cl.lineTotPaise,
        });
      }

      await trx('ws_order').where({ id: cleanOrderId }).update({
        subtotal_paise: computed.subtotalPaise,
        taxable_paise: computed.taxablePaise,
        cgst_paise: computed.cgstPaise,
        sgst_paise: computed.sgstPaise,
        igst_paise: computed.igstPaise,
        gst_paise: computed.gstPaise,
        total_paise: computed.totalPaise,
        updated_utc: now,
      });

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'ws_order',
        entity_id: cleanOrderId,
        action_code: 'wholesale.lines_adjusted',
        payload_json: JSON.stringify({ linesPatch, totalPaise: computed.totalPaise }),
        created_utc: now,
      });

      const buyerShopId = mapOptionalString(pickCol(order, 'buyer_shop_id'));
      if (buyerShopId) {
        this.sseHub?.emitToShop(buyerShopId, 'wholesale:updated', { orderId: cleanOrderId, totalPaise: computed.totalPaise });
      }
      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { orderId: cleanOrderId, totalPaise: computed.totalPaise });
      return { orderId: cleanOrderId, totalPaise: computed.totalPaise };
    });
  }

  async lookupBuyerByQrOrPhone(wsShopId: string, params: { qrToken?: string; phone?: string }) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    let rawQr = String(params.qrToken || '').trim();
    if (rawQr.startsWith('OOKBIZ:')) rawQr = rawQr.slice(7).trim();
    const rawPhone = String(params.phone || '').replace(/\s+/g, '');
    const normalizedPhone = /^\d{10}$/.test(rawPhone) ? `+91${rawPhone}` : rawPhone;

    if (!rawQr && !normalizedPhone) {
      throw new AuthError(400, 'LOOKUP_INPUT_REQUIRED', 'Business QR token or phone number is required.');
    }

    let userRow: Record<string, unknown> | undefined;
    if (rawQr) {
      const qrRow = await this.db('cust_qr_token').where({ token_code: rawQr, is_active: 1 }).first();
      if (qrRow) {
        const uid = mapString(pickCol(qrRow, 'user_id'), 'user_id');
        userRow = await this.db('app_user').where({ id: uid, is_active: 1 }).first();
      }
    } else {
      userRow = await this.db('app_user').where({ phone_e164: normalizedPhone, is_active: 1 }).first();
    }
    if (!userRow) {
      throw new AuthError(404, 'BUYER_NOT_FOUND', 'No approved retail shop found for this QR/phone.');
    }
    const ownerUserId = mapString(pickCol(userRow, 'id'), 'id');
    const shopRow = await this.db('shop_store')
      .where({ owner_user_id: ownerUserId, store_kind: 'retail', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
      .first();
    if (!shopRow) {
      throw new AuthError(404, 'BUYER_SHOP_NOT_FOUND', 'No approved retail shop found for this account.');
    }
    const buyerShopId = mapString(pickCol(shopRow, 'id'), 'id');
    const histRows = await this.db('ws_order')
      .where({ ws_shop_id: cleanWsId, buyer_shop_id: buyerShopId })
      .whereNot('ws_state', 'cancelled')
      .whereNot('ws_state', 'rejected');

    let unpaidPaise = 0;
    for (const h of histRows) {
      if ((mapOptionalString(pickCol(h, 'pay_state')) || 'unpaid') !== 'paid') {
        unpaidPaise += mapMoney(pickCol(h, 'total_paise'), 'total_paise');
      }
    }

    return {
      buyerShopId,
      storeName: mapString(pickCol(shopRow, 'store_name'), 'store_name'),
      ownerName: mapString(pickCol(userRow, 'full_name'), 'full_name'),
      phone: mapString(pickCol(userRow, 'phone_e164'), 'phone_e164'),
      gstinCode: mapOptionalString(pickCol(shopRow, 'gstin_code')),
      stateCode: mapOptionalString(pickCol(shopRow, 'state_code')),
      addrLine: mapOptionalString(pickCol(shopRow, 'addr_line')) || '',
      totalOrders: histRows.length,
      unpaidPaise,
    };
  }

  async createCounterOrRawBill(
    wsShopId: string,
    actorUserId: string,
    input: {
      buyerShopId?: string | null;
      rawBuyerName?: string | null;
      rawBuyerPhone?: string | null;
      orderKind: 'counter' | 'raw';
      paymentMethod: 'cash' | 'upi' | 'pay_later';
      items: Array<{ invItemId: string; qty: number }>;
    },
  ) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new AuthError(400, 'EMPTY_BILL', 'Add at least one item to create a wholesale bill.');
    }
    const orderKind = input.orderKind === 'raw' ? 'raw' : 'counter';
    const paymentMethod = ['cash', 'upi', 'pay_later'].includes(input.paymentMethod) ? input.paymentMethod : 'cash';
    const now = new Date();

    return withTransaction(this.db, async (trx) => {
      const ws = await trx('shop_store').where({ id: cleanWsId, store_kind: 'wholesale' }).first();
      if (!ws) throw new AuthError(404, 'WHOLESALER_NOT_FOUND', 'Wholesale store not found.');
      const wsName = mapString(pickCol(ws, 'store_name'), 'store_name');
      const wsGstin = mapOptionalString(pickCol(ws, 'gstin_code'));
      const wsStateCode = mapOptionalString(pickCol(ws, 'state_code'));
      const priceInclTax = mapFlag(pickCol(ws, 'ws_price_incl_tax') ?? 0);

      let buyerShopId: string | null = null;
      let buyerGstin: string | null = null;
      let buyerStateCode: string | null = wsStateCode;
      if (input.buyerShopId) {
        buyerShopId = assertUuid36(input.buyerShopId, 'buyerShopId');
        const buyerShop = await trx('shop_store')
          .where({ id: buyerShopId, store_kind: 'retail', verify_state: 'verified', app_state: 'approved' })
          .first();
        if (!buyerShop) throw new AuthError(404, 'BUYER_SHOP_NOT_FOUND', 'Approved retail buyer shop not found.');
        buyerGstin = mapOptionalString(pickCol(buyerShop, 'gstin_code'));
        buyerStateCode = mapOptionalString(pickCol(buyerShop, 'state_code')) || wsStateCode;
      } else if (orderKind === 'counter') {
        throw new AuthError(400, 'BUYER_REQUIRED', 'Select a registered retail shop for counter tax bills.');
      }

      const lineInputs: Array<{
        invItemId: string;
        catItemId: string;
        itemTitle: string;
        qty: number;
        unitPaise: number;
        priceInclTax: boolean;
        gstBps: number;
      }> = [];

      for (const reqItem of input.items) {
        const invId = assertUuid36(reqItem.invItemId, 'invItemId');
        const qty = Math.floor(Number(reqItem.qty));
        if (!Number.isInteger(qty) || qty <= 0) {
          throw new AuthError(400, 'INVALID_QTY', 'Item quantity must be >= 1.');
        }
        const inv = await trx('shop_inventory as si')
          .join('global_catalog as gc', 'si.cat_item_id', 'gc.id')
          .select('si.*', 'gc.item_name', 'gc.brand_name', 'gc.pack_qty', 'gc.pack_unit', 'gc.gst_bps')
          .where({ 'si.id': invId, 'si.shop_id': cleanWsId, 'si.is_active': 1 })
          .forUpdate()
          .first();
        if (!inv) throw new AuthError(404, 'WS_ITEM_NOT_FOUND', 'Wholesale inventory item not found.');

        const affected = await trx('shop_inventory')
          .where({ id: invId, shop_id: cleanWsId })
          .andWhereRaw('(stock_qty - resv_qty) >= ?', [qty])
          .update({ stock_qty: trx.raw('stock_qty - ?', [qty]), updated_utc: now });
        if (affected !== 1) {
          throw new AuthError(409, 'INSUFFICIENT_WHOLESALE_STOCK', `Insufficient stock for "${pickCol(inv, 'item_name')}".`);
        }

        const ovrd = pickCol<number | null>(inv, 'gst_bps_ovrd');
        const gstBps =
          orderKind === 'raw'
            ? 0
            : ovrd !== null && ovrd !== undefined
              ? mapNumber(ovrd, 'gst_bps_ovrd', { isInteger: true })
              : mapNumber(pickCol(inv, 'gst_bps'), 'gst_bps', { isInteger: true });

        lineInputs.push({
          invItemId: invId,
          catItemId: mapString(pickCol(inv, 'cat_item_id'), 'cat_item_id'),
          itemTitle: `${mapString(pickCol(inv, 'brand_name'), 'brand_name')} ${mapString(pickCol(inv, 'item_name'), 'item_name')} (${mapString(pickCol(inv, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(inv, 'pack_unit'), 'pack_unit')})`,
          qty,
          unitPaise: mapMoney(pickCol(inv, 'sell_paise'), 'sell_paise'),
          priceInclTax,
          gstBps,
        });
      }

      const computed = computeWholesaleOrder({
        wsGstin: orderKind === 'raw' ? null : wsGstin,
        wsStateCode,
        buyerGstin: orderKind === 'raw' ? null : buyerGstin,
        posStateCode: buyerStateCode,
        minOrderPaise: 0,
        requireBuyerGstinForGst: false,
        lines: lineInputs,
      });

      const orderSeq = await assignNextWholesaleSeq(trx, { wsShopId: cleanWsId, storeName: wsName, kind: 'order', atDate: now });
      const invSeq =
        orderKind === 'counter'
          ? await assignNextWholesaleSeq(trx, { wsShopId: cleanWsId, storeName: wsName, kind: 'invoice', atDate: now })
          : null;

      const orderId = newUuid();
      const payState = paymentMethod === 'pay_later' ? 'unpaid' : 'paid';
      const payTerms =
        paymentMethod === 'cash' ? 'Counter Cash' : paymentMethod === 'upi' ? 'Counter UPI' : 'Pay Later / Credit';

      await trx('ws_order').insert({
        id: orderId,
        order_no: orderSeq.docNo,
        order_no_key: orderSeq.docKey,
        inv_no: invSeq ? invSeq.docNo : null,
        inv_no_key: invSeq ? invSeq.docKey : null,
        buyer_shop_id: buyerShopId,
        raw_buyer_name: input.rawBuyerName ? input.rawBuyerName.trim().slice(0, 120) : null,
        raw_buyer_phone: input.rawBuyerPhone ? input.rawBuyerPhone.trim().slice(0, 24) : null,
        ws_shop_id: cleanWsId,
        ws_state: 'delivered',
        fulfill_mode: 'pickup',
        order_kind: orderKind,
        buyer_gstin: orderKind === 'raw' ? null : buyerGstin,
        pos_state_code: buyerStateCode,
        subtotal_paise: computed.subtotalPaise,
        taxable_paise: computed.taxablePaise,
        cgst_paise: computed.cgstPaise,
        sgst_paise: computed.sgstPaise,
        igst_paise: computed.igstPaise,
        gst_paise: computed.gstPaise,
        total_paise: computed.totalPaise,
        pay_state: payState,
        pay_terms: payTerms,
        paid_utc: payState === 'paid' ? now : null,
        stock_added: 0,
        created_utc: now,
        updated_utc: now,
      });

      for (const cl of computed.lines) {
        await trx('ws_order_line').insert({
          id: newUuid(),
          ws_order_id: orderId,
          inv_item_id: cl.invItemId,
          item_title: cl.itemTitle.slice(0, 180),
          qty: cl.qty,
          unit_paise: cl.unitPaise,
          price_incl_tax: cl.priceInclTax ? 1 : 0,
          gst_bps: cl.gstBps,
          tax_paise: cl.taxPaise,
          line_tot_paise: cl.lineTotPaise,
        });
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'ws_order',
        entity_id: orderId,
        action_code: `wholesale.create_${orderKind}_bill`,
        payload_json: JSON.stringify({ orderNo: orderSeq.docNo, invNo: invSeq?.docNo ?? null, paymentMethod, totalPaise: computed.totalPaise }),
        created_utc: now,
      });

      if (buyerShopId && orderKind === 'counter') {
        const credited = await applyWholesaleStockCreditInTrx(trx, orderId, actorUserId);
        if (!credited.alreadyAdded) {
          this.sseHub?.emitToShop(buyerShopId, 'inventory.updated', {
            shopId: buyerShopId,
            sourceOrderId: orderId,
          });
        }
      }

      if (buyerShopId && orderKind !== 'raw') {
        this.sseHub?.emitToShop(buyerShopId, 'wholesale:updated', { orderId, orderKind, wsState: 'delivered' });
      }
      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { orderId, orderKind, wsState: 'delivered' });

      return {
        orderId,
        orderNo: orderSeq.docNo,
        invNo: invSeq?.docNo ?? null,
        orderKind,
        payState,
        totalPaise: computed.totalPaise,
      };
    });
  }

  async updateCatalogueItem(
    wsShopId: string,
    actorUserId: string,
    invItemId: string,
    patch: {
      unitPaise?: number;
      mrpPaise?: number;
      stockQty?: number;
      lowThresh?: number;
      isActive?: boolean;
      sellingUnit?: string;
      retailUnitsPerUnit?: number;
      minOrderQty?: number;
      gstBpsOvrd?: number | null;
    },
  ) {
    const cleanWsId = assertUuid36(wsShopId, 'wsShopId');
    const cleanInvId = assertUuid36(invItemId, 'invItemId');

    return withTransaction(this.db, async (trx) => {
      const existing = await trx('shop_inventory').where({ id: cleanInvId }).first();
      if (!existing) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Wholesale item not found.');
      if (mapString(pickCol(existing, 'shop_id'), 'shop_id') !== cleanWsId) {
        throw new AuthError(403, 'FORBIDDEN_SHOP_ITEM', 'Item belongs to another wholesale store.');
      }

      const nextMrp = patch.mrpPaise ?? mapMoney(pickCol(existing, 'mrp_paise'), 'mrp_paise');
      const nextSell = patch.unitPaise ?? mapMoney(pickCol(existing, 'sell_paise'), 'sell_paise');
      const nextStock = patch.stockQty ?? mapNumber(pickCol(existing, 'stock_qty'), 'stock_qty', { isInteger: true });
      const nextLow = patch.lowThresh ?? mapNumber(pickCol(existing, 'low_thresh') ?? 3, 'low_thresh', { isInteger: true });
      const nextActive = patch.isActive ?? mapFlag(pickCol(existing, 'is_active') ?? 1);
      const nextUnit = patch.sellingUnit !== undefined ? String(patch.sellingUnit).trim().slice(0, 32) || null : mapOptionalString(pickCol(existing, 'selling_unit'));
      const nextRetUnits = patch.retailUnitsPerUnit ?? mapNumber(pickCol(existing, 'retail_units_per_unit') ?? 1, 'retail_units_per_unit', { isInteger: true });
      const nextMinOrd = patch.minOrderQty ?? mapNumber(pickCol(existing, 'min_order_qty') ?? 1, 'min_order_qty', { isInteger: true });

      if (!Number.isInteger(nextMrp) || nextMrp <= 0) throw new AuthError(400, 'INVALID_MRP', 'MRP must be > 0 paise.');
      if (!Number.isInteger(nextSell) || nextSell <= 0 || nextSell > nextMrp) {
        throw new AuthError(400, 'INVALID_SELL_PRICE', 'Selling price must be > 0 and <= MRP.');
      }
      if (!Number.isInteger(nextStock) || nextStock < 0) throw new AuthError(400, 'INVALID_STOCK', 'Stock must be >= 0.');
      if (!Number.isInteger(nextRetUnits) || nextRetUnits < 1) {
        throw new AuthError(400, 'INVALID_RETAIL_UNITS', 'retailUnitsPerUnit must be >= 1.');
      }
      if (!Number.isInteger(nextMinOrd) || nextMinOrd < 1) {
        throw new AuthError(400, 'INVALID_MIN_ORDER_QTY', 'minOrderQty must be >= 1.');
      }

      const now = new Date();
      const updates: Record<string, unknown> = {
        mrp_paise: nextMrp,
        sell_paise: nextSell,
        stock_qty: nextStock,
        low_thresh: Math.max(0, nextLow),
        is_active: nextActive ? 1 : 0,
        selling_unit: nextUnit,
        retail_units_per_unit: nextRetUnits,
        min_order_qty: nextMinOrd,
        updated_utc: now,
      };
      if (patch.gstBpsOvrd !== undefined) {
        if (patch.gstBpsOvrd !== null && (!Number.isInteger(patch.gstBpsOvrd) || patch.gstBpsOvrd < 0 || patch.gstBpsOvrd > 2800)) {
          throw new AuthError(400, 'INVALID_GST_BPS', 'GST bps must be 0..2800.');
        }
        updates.gst_bps_ovrd = patch.gstBpsOvrd;
      }

      await trx('shop_inventory').where({ id: cleanInvId }).update(updates);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_inventory',
        entity_id: cleanInvId,
        action_code: 'wholesale.catalogue_updated',
        payload_json: JSON.stringify({ wsShopId: cleanWsId, sellingUnit: nextUnit, retailUnitsPerUnit: nextRetUnits, minOrderQty: nextMinOrd, nextSell, nextStock }),
        created_utc: now,
      });

      this.sseHub?.emitToShop(cleanWsId, 'wholesale:updated', { invItemId: cleanInvId });
      return {
        id: cleanInvId,
        sellingUnit: nextUnit || 'pack',
        retailUnitsPerUnit: nextRetUnits,
        minOrderQty: nextMinOrd,
        unitPaise: nextSell,
        mrpPaise: nextMrp,
        stockQty: nextStock,
        isActive: nextActive,
      };
    });
  }
}
