import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import type { SseHub } from '../sseHub.js';
import { createDeliveryJobForPaidBill } from '../delivery/deliveryJobCreator.js';
import { fetchBillDto, type BillDocDto } from './billPersistence.js';
import {
  BillingRuleError,
  formatShopInvoiceNo,
  getIstFinancialYearCode,
} from './moneyEngine.js';
import {
  resolvePaymentProvider,
  type IPaymentProvider,
} from './paymentProvider.js';
import { assertValidBillTransition, type BillState } from './stateMachine.js';
import {
  commitAndDecrementAtPaid,
  releaseBillReservations,
  reserveStockForBill,
} from './stockReservation.js';

/**
 * Assigns next sequential FY invoice number inside caller's transaction using
 * `SELECT ... FOR UPDATE` on `shop_inv_seq` (no `ON CONFLICT`, portable across PostgreSQL & Oracle).
 */
async function assignSequentialInvoiceNo(
  trx: Knex.Transaction,
  shopId: string,
  shopName: string,
  now: Date,
): Promise<{ billNo: string; billNoKey: string }> {
  const fyCode = getIstFinancialYearCode(now);
  let seqRow = await trx('shop_inv_seq')
    .where({ shop_id: shopId, fy_code: fyCode })
    .forUpdate()
    .first();

  if (!seqRow) {
    // Serialize missing-row creation via parent shop_store row lock without ON CONFLICT
    await trx('shop_store').where({ id: shopId }).forUpdate().first();
    seqRow = await trx('shop_inv_seq')
      .where({ shop_id: shopId, fy_code: fyCode })
      .forUpdate()
      .first();
    if (!seqRow) {
      const prefixCode = shopName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'SHOP';
      await trx('shop_inv_seq').insert({
        id: newUuid(),
        shop_id: shopId,
        fy_code: fyCode,
        prefix_code: prefixCode,
        last_seq: 0,
      });
      seqRow = await trx('shop_inv_seq')
        .where({ shop_id: shopId, fy_code: fyCode })
        .forUpdate()
        .first();
    }
  }

  const seqId = mapString(pickCol(seqRow as Record<string, unknown>, 'id'), 'id');
  const prevSeq = mapNumber(pickCol(seqRow as Record<string, unknown>, 'last_seq'), 'last_seq', { isInteger: true });
  const rawPrefix = mapOptionalString(pickCol(seqRow as Record<string, unknown>, 'prefix_code'));
  const nextSeq = prevSeq + 1;
  await trx('shop_inv_seq').where({ id: seqId }).update({ last_seq: nextSeq });

  const billNo = rawPrefix
    ? `${rawPrefix.slice(0, 5)}${fyCode}/${String(nextSeq).padStart(6, '0')}`.slice(0, 16)
    : formatShopInvoiceNo(shopName, fyCode, nextSeq);
  return { billNo, billNoKey: `${shopId}_${billNo}` };
}

export class BillPaymentService {
  private readonly provider: IPaymentProvider;

  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
    private readonly env: NodeJS.ProcessEnv = process.env,
    providerOverride?: IPaymentProvider,
  ) {
    this.provider = providerOverride ?? resolvePaymentProvider(env);
  }

  private qrTtlMin(): number {
    const n = Number(this.env.PAYMENT_QR_TTL_MIN);
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 15;
  }

  async createPaymentQr(params: {
    billId: string;
    shopId: string;
    actorUserId: string;
  }): Promise<BillDocDto> {
    const cleanId = assertUuid36(params.billId, 'billId');
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: cleanId }).forUpdate().first();
      if (!b) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');

      const billShopId = mapString(pickCol(b, 'shop_id'), 'shop_id');
      if (billShopId !== params.shopId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
      }

      const curState = mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState;
      const originKind = (mapOptionalString(pickCol(b, 'origin_kind')) || 'customer_cart') as 'customer_cart' | 'walk_in';
      const custUserId = mapOptionalString(pickCol(b, 'cust_user_id'));

      // Re-generating QR after previous QR expiry/pending releases prior active hold cleanly
      if (curState === 'payment_pending') {
        await releaseBillReservations(trx, cleanId, billShopId, 'released', this.sseHub);
        await trx('bill_payment').where({ bill_id: cleanId, pay_state: 'pending' }).update({ pay_state: 'expired' });
      } else {
        assertValidBillTransition(curState, 'payment_pending', 'shopkeeper');
      }

      const shop = await trx('shop_store').where({ id: billShopId }).first();
      if (!shop) throw new BillingRuleError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      if (Number(pickCol(shop, 'is_susp') ?? 0) === 1) {
        throw new BillingRuleError(409, 'SHOP_SUSPENDED', 'This shop is currently suspended.');
      }

      const lines = await trx('bill_line').where({ bill_id: cleanId });
      if (!lines.length) throw new BillingRuleError(400, 'EMPTY_BILL', 'Cannot request payment for empty bill.');

      const resv = await reserveStockForBill(trx, {
        billId: cleanId,
        shopId: billShopId,
        originKind,
        actorUserId: params.actorUserId,
        ttlMin: this.qrTtlMin(),
        sseHub: this.sseHub,
        lines: lines.map((l) => ({
          invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
          itemTitle: mapString(pickCol(l, 'item_title'), 'item_title'),
          qty: Number(pickCol(l, 'qty')),
        })),
      });

      const totalPaise = mapMoney(pickCol(b, 'total_paise'), 'total_paise');
      const initPay = this.provider.initiateUpiQr({
        billId: cleanId,
        vpa: mapOptionalString(pickCol(shop, 'upi_vpa')),
        merchantName: mapString(pickCol(shop, 'store_name'), 'store_name'),
        amountPaise: totalPaise,
      });

      await trx('bill_payment').insert({
        id: newUuid(),
        bill_id: cleanId,
        provider_code: initPay.providerCode,
        pay_method: initPay.payMethod,
        pay_state: 'pending',
        amount_paise: totalPaise,
        qr_payload: initPay.qrPayload,
        txn_ref: initPay.txnRef,
        utr_ref: null,
        conf_by_user_id: null,
        expires_utc: new Date(resv.expiresUtc),
        captured_utc: null,
      });

      await trx('bill_doc').where({ id: cleanId }).update({ bill_state: 'payment_pending', needs_cust_ack: 0 });
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'bill_doc',
        entity_id: cleanId,
        action_code: 'bill.payment_qr_created',
        payload_json: JSON.stringify({ amountPaise: totalPaise, expiresUtc: resv.expiresUtc }),
        created_utc: new Date(),
      });

      const dto = (await fetchBillDto(trx, cleanId))!;
      this.sseHub?.emitBillEvent({
        event: 'bill:payment_pending',
        shopId: billShopId,
        custUserId,
        payload: { billId: cleanId, billState: 'payment_pending', totalPaise, expiresUtc: resv.expiresUtc },
      });
      return dto;
    });
  }

  /**
   * Confirms payment (`payment_pending -> paid`) OR direct cash (`verified -> paid`) atomically:
   * - Idempotent when bill is already `paid` or `closed` (returns existing paid bill without double stock decrement).
   * - Assigns sequential FY invoice number via `FOR UPDATE` row lock.
   * - Commits reservation + decrements stock (`strict` vs `walk_in` clamp) + sets `is_immutable = 1`.
   */
  async confirmPayment(params: {
    billId: string;
    shopId: string;
    actorUserId: string;
    actorRole: 'shopkeeper' | 'customer' | 'provider';
    amountPaise?: number;
    method?: 'upi_qr' | 'cash' | 'online';
    utrRef?: string | null;
  }): Promise<BillDocDto> {
    if (params.actorRole === 'customer') {
      throw new BillingRuleError(403, 'PAYMENT_CONFIRM_FORBIDDEN', 'Customers cannot mark bills as paid.');
    }

    const cleanId = assertUuid36(params.billId, 'billId');
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: cleanId }).forUpdate().first();
      if (!b) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');

      const billShopId = mapString(pickCol(b, 'shop_id'), 'shop_id');
      if (billShopId !== params.shopId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
      }

      const curState = mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState;
      const totalPaise = mapMoney(pickCol(b, 'total_paise'), 'total_paise');
      const custUserId = mapOptionalString(pickCol(b, 'cust_user_id'));
      const fulfillMode = mapString(pickCol(b, 'fulfill_mode'), 'fulfill_mode');
      const billOrigin = mapOptionalString(pickCol(b, 'origin_kind')) || 'customer_cart';

      if (params.method === 'cash' && fulfillMode === 'delivery' && billOrigin === 'customer_cart') {
        throw new BillingRuleError(
          400,
          'COD_DISABLED_IN_V1',
          'Cash on Delivery is disabled in v1; delivery orders must be prepaid via UPI.',
        );
      }

      // Strict idempotency: repeated confirm on already paid/closed bill returns existing bill without modifying stock/seq
      if (curState === 'paid' || curState === 'closed') {
        return (await fetchBillDto(trx, cleanId))!;
      }

      assertValidBillTransition(curState, 'paid', params.actorRole === 'provider' ? 'provider' : 'shopkeeper');

      const expectedAmount = totalPaise;
      const confirmedAmount = params.amountPaise !== undefined ? Math.trunc(params.amountPaise) : expectedAmount;
      const verifiedPay = this.provider.verifyConfirmation({
        expectedAmountPaise: expectedAmount,
        confirmedAmountPaise: confirmedAmount,
        utrRef: params.utrRef,
        actorRole: params.actorRole,
      });

      const shop = await trx('shop_store').where({ id: billShopId }).first();
      const shopName = mapString(pickCol(shop as Record<string, unknown>, 'store_name'), 'store_name');
      const now = new Date();
      const { billNo, billNoKey } = await assignSequentialInvoiceNo(trx, billShopId, shopName, now);

      const lines = await trx('bill_line').where({ bill_id: cleanId });
      const originKind = (mapOptionalString(pickCol(b, 'origin_kind')) || 'customer_cart') as 'customer_cart' | 'walk_in';

      await commitAndDecrementAtPaid(trx, {
        billId: cleanId,
        shopId: billShopId,
        originKind,
        actorUserId: params.actorUserId,
        sseHub: this.sseHub,
        lines: lines.map((l) => ({
          invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
          itemTitle: mapString(pickCol(l, 'item_title'), 'item_title'),
          qty: Number(pickCol(l, 'qty')),
        })),
      });

      const pendingPay = await trx('bill_payment').where({ bill_id: cleanId, pay_state: 'pending' }).first();
      if (pendingPay) {
        await trx('bill_payment').where({ id: pickCol(pendingPay, 'id') }).update({
          pay_method: params.method || mapString(pickCol(pendingPay, 'pay_method'), 'pay_method'),
          pay_state: 'captured',
          utr_ref: verifiedPay.utrRef,
          conf_by_user_id: params.actorUserId,
          captured_utc: now,
        });
      } else {
        await trx('bill_payment').insert({
          id: newUuid(),
          bill_id: cleanId,
          provider_code: verifiedPay.providerCode,
          pay_method: params.method || 'cash',
          pay_state: 'captured',
          amount_paise: totalPaise,
          qr_payload: null,
          txn_ref: `CASH${cleanId.replace(/-/g, '').slice(0, 14).toUpperCase()}`,
          utr_ref: verifiedPay.utrRef,
          conf_by_user_id: params.actorUserId,
          expires_utc: null,
          captured_utc: now,
        });
      }

      // Single atomic UPDATE sets bill_state='paid' AND is_immutable=1 together (satisfies ck_bill_immut_st)
      await trx('bill_doc').where({ id: cleanId }).update({
        bill_state: 'paid',
        is_immutable: 1,
        bill_no: billNo,
        bill_no_key: billNoKey,
        paid_utc: now,
        needs_cust_ack: 0,
      });

      // Update per-shop customer spend & loyalty tier automatically if registered
      if (custUserId) {
        await this.recordCustomerSpend(trx, billShopId, custUserId, totalPaise, now);
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'bill_doc',
        entity_id: cleanId,
        action_code: 'bill.paid',
        payload_json: JSON.stringify({ billNo, method: params.method || 'upi_qr', totalPaise, utrRef: verifiedPay.utrRef }),
        created_utc: now,
      });

      // Auto-create delivery job atomically when a delivery bill moves to paid
      if (fulfillMode === 'delivery') {
        const dropLatRaw = pickCol(b, 'drop_lat');
        const dropLngRaw = pickCol(b, 'drop_lng');
        await createDeliveryJobForPaidBill(
          trx,
          {
            billId: cleanId,
            shopId: billShopId,
            custUserId,
            feePaise: mapMoney(pickCol(b, 'deliv_fee_paise'), 'deliv_fee_paise'),
            dropAddr: mapOptionalString(pickCol(b, 'drop_addr')),
            dropLat: dropLatRaw !== null && dropLatRaw !== undefined ? Number(dropLatRaw) : null,
            dropLng: dropLngRaw !== null && dropLngRaw !== undefined ? Number(dropLngRaw) : null,
          },
          { env: this.env, sseHub: this.sseHub, now },
        );
      }

      const dto = (await fetchBillDto(trx, cleanId))!;
      this.sseHub?.emitBillEvent({
        event: 'bill:paid',
        shopId: billShopId,
        custUserId,
        payload: { billId: cleanId, billNo, billState: 'paid', totalPaise },
      });
      return dto;
    });
  }

  private async recordCustomerSpend(
    trx: Knex.Transaction,
    shopId: string,
    custUserId: string,
    amountPaise: number,
    now: Date,
  ): Promise<void> {
    const earnedPts = Math.floor(amountPaise / 10000);
    const cur = await trx('shop_cust_tier').where({ shop_id: shopId, cust_user_id: custUserId }).first();
    const prevSpend = cur ? mapMoney(pickCol(cur, 'total_spend_paise'), 'total_spend_paise') : 0;
    const prevPts = cur ? mapNumber(pickCol(cur, 'points_bal'), 'points_bal', { isInteger: true }) : 0;
    const isManual = cur ? Number(pickCol(cur, 'is_manual_ovrd')) === 1 : false;
    const nextSpend = prevSpend + amountPaise;

    let nextTier = cur ? mapString(pickCol(cur, 'tier_code'), 'tier_code') : 'bronze';
    if (!isManual) {
      const tiers = await trx('shop_tier_cfg').where({ shop_id: shopId }).orderBy('min_spend_paise', 'desc');
      for (const t of tiers) {
        if (nextSpend >= mapMoney(pickCol(t, 'min_spend_paise'), 'min_spend_paise')) {
          nextTier = mapString(pickCol(t, 'tier_code'), 'tier_code');
          break;
        }
      }
    }

    if (cur) {
      await trx('shop_cust_tier').where({ id: pickCol(cur, 'id') }).update({
        total_spend_paise: nextSpend,
        points_bal: prevPts + earnedPts,
        tier_code: nextTier,
        updated_utc: now,
      });
    } else {
      await trx('shop_cust_tier').insert({
        id: newUuid(),
        shop_id: shopId,
        cust_user_id: custUserId,
        tier_code: nextTier,
        total_spend_paise: nextSpend,
        points_bal: earnedPts,
        is_manual_ovrd: 0,
        ovrd_reason: null,
        updated_utc: now,
      });
    }
  }

  async closeBill(params: { billId: string; shopId: string; actorUserId: string }): Promise<BillDocDto> {
    const cleanId = assertUuid36(params.billId, 'billId');
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: cleanId }).forUpdate().first();
      if (!b) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');
      if (mapString(pickCol(b, 'shop_id'), 'shop_id') !== params.shopId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
      }
      const curState = mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState;
      if (curState === 'closed') return (await fetchBillDto(trx, cleanId))!;
      assertValidBillTransition(curState, 'closed', 'shopkeeper');

      const now = new Date();
      await trx('bill_doc').where({ id: cleanId }).update({ bill_state: 'closed', closed_utc: now });
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'bill_doc',
        entity_id: cleanId,
        action_code: 'bill.closed',
        payload_json: null,
        created_utc: now,
      });

      const dto = (await fetchBillDto(trx, cleanId))!;
      this.sseHub?.emitBillEvent({
        event: 'bill:updated',
        shopId: params.shopId,
        custUserId: dto.custUserId,
        payload: { billId: cleanId, billState: 'closed' },
      });
      return dto;
    });
  }
}
