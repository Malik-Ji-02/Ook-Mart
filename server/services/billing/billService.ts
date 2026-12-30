import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import { assertUuid36, mapFlag, mapOptionalString, mapString, newUuid, pickCol } from '../../db/rowMapper.js';
import { requireCity } from '../serviceCity.js';
import { normalizeIndianPhone } from '../otpService.js';
import type { IRateLimiter } from '../rateLimiter.js';
import type { SseHub } from '../sseHub.js';
import {
  fetchBillDto,
  loadAndComputeForShop,
  loadCustomerTierBps,
  replaceBillLines,
  type BillDocDto,
} from './billPersistence.js';
import {
  BillingRuleError,
  type FulfillMode,
  type ShopkeeperDiscountInput,
} from './moneyEngine.js';
import { assertValidBillTransition, canEditBillInState, type BillState } from './stateMachine.js';
import { releaseBillReservations } from './stockReservation.js';

export class BillService {
  constructor(
    private readonly db: Knex,
    private readonly rateLimiter: IRateLimiter,
    private readonly sseHub?: SseHub,
  ) {}

  async previewBill(input: {
    shopId: string;
    custUserId?: string | null;
    fulfillMode?: FulfillMode;
    posStateCode?: string | null;
    manualDiscount?: ShopkeeperDiscountInput | null;
    items: Array<{ invItemId: string; qty: number }>;
  }) {
    const res = await loadAndComputeForShop(this.db, {
      shopId: input.shopId,
      custUserId: input.custUserId ?? null,
      fulfillMode: input.fulfillMode ?? 'pickup',
      posStateCode: input.posStateCode ?? null,
      manualDiscount: input.manualDiscount ?? null,
      items: input.items,
      allowUnconfirmedHsn: true,
    });
    return {
      billCat: mapString(pickCol(res.shop, 'bill_cat'), 'bill_cat'),
      shopGstin: mapOptionalString(pickCol(res.shop, 'gstin_code')),
      tierCode: res.tierCode,
      tierDiscBps: res.tierDiscBps,
      ...res.computed,
    };
  }

  private async resolveDropSnapshot(
    trx: Knex.Transaction,
    custUserId: string,
    addressId?: string | null,
    fulfillMode: FulfillMode = 'pickup',
  ): Promise<{ dropAddr: string | null; dropLat: number | null; dropLng: number | null }> {
    if (fulfillMode !== 'delivery') return { dropAddr: null, dropLat: null, dropLng: null };
    let addrRow: Record<string, unknown> | undefined;
    if (addressId) {
      addrRow = await trx('cust_address').where({ id: assertUuid36(addressId, 'addressId'), user_id: custUserId }).first();
      if (!addrRow) throw new BillingRuleError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found.');
    } else {
      addrRow = await trx('cust_address').where({ user_id: custUserId, is_default: 1 }).first();
    }
    if (!addrRow) return { dropAddr: null, dropLat: null, dropLng: null };
    return {
      dropAddr: `${mapString(pickCol(addrRow, 'addr_line'), 'addr_line')} (${mapString(pickCol(addrRow, 'pincode'), 'pincode')})`,
      dropLat: pickCol(addrRow, 'lat_dec') !== null ? Number(pickCol(addrRow, 'lat_dec')) : null,
      dropLng: pickCol(addrRow, 'lng_dec') !== null ? Number(pickCol(addrRow, 'lng_dec')) : null,
    };
  }

  async createCustomerDraft(
    custUserId: string,
    input: {
      shopId: string;
      fulfillMode?: FulfillMode;
      addressId?: string | null;
      items: Array<{ invItemId: string; qty: number }>;
    },
  ): Promise<BillDocDto> {
    const cleanUid = assertUuid36(custUserId, 'custUserId');
    const fulfillMode: FulfillMode = input.fulfillMode === 'delivery' ? 'delivery' : 'pickup';

    return withTransaction(this.db, async (trx) => {
      const shopRow = await trx('shop_store').where({ id: assertUuid36(input.shopId, 'shopId') }).first();
      if (
        !shopRow ||
        mapString(pickCol(shopRow, 'store_kind'), 'store_kind') !== 'retail' ||
        mapString(pickCol(shopRow, 'verify_state'), 'verify_state') !== 'verified' ||
        (mapOptionalString(pickCol(shopRow, 'app_state')) ?? 'approved') !== 'approved' ||
        mapFlag(pickCol(shopRow, 'is_susp') ?? 0)
      ) {
        throw new BillingRuleError(404, 'SHOP_NOT_FOUND', 'Retail shop not found.');
      }
      if (!mapFlag(pickCol(shopRow, 'is_open'))) {
        throw new BillingRuleError(409, 'SHOP_CLOSED', 'This shop is currently closed.');
      }
      if (fulfillMode === 'delivery' && !mapFlag(pickCol(shopRow, 'is_deliv_now'))) {
        throw new BillingRuleError(409, 'NOT_DELIVERING', 'This shop is only accepting pickup right now.');
      }

      const userRow = await trx('app_user').where({ id: cleanUid }).first();
      const customerCity = await requireCity(trx, userRow && pickCol(userRow, 'city_code'));
      if (customerCity.code !== mapOptionalString(pickCol(shopRow, 'city_code')))
        throw new BillingRuleError(403, 'CITY_MISMATCH', 'This shop is outside your selected city.');
      const custPhone = userRow ? mapOptionalString(pickCol(userRow, 'phone_e164')) : null;
      const drop = await this.resolveDropSnapshot(trx, cleanUid, input.addressId, fulfillMode);
      const calc = await loadAndComputeForShop(trx, {
        shopId: input.shopId,
        custUserId: cleanUid,
        fulfillMode,
        posStateCode: mapOptionalString(pickCol(shopRow, 'state_code')),
        items: input.items,
        allowUnconfirmedHsn: true,
      });

      const billId = newUuid();
      await trx('bill_doc').insert({
        id: billId,
        bill_no: null,
        bill_no_key: null,
        shop_id: input.shopId,
        cust_user_id: cleanUid,
        cust_phone: custPhone,
        bill_cat: mapString(pickCol(shopRow, 'bill_cat'), 'bill_cat'),
        bill_state: 'draft',
        fulfill_mode: fulfillMode,
        origin_kind: 'customer_cart',
        shop_gstin: mapOptionalString(pickCol(shopRow, 'gstin_code')),
        pos_state_code: mapOptionalString(pickCol(shopRow, 'state_code')),
        drop_addr: drop.dropAddr,
        drop_lat: drop.dropLat,
        drop_lng: drop.dropLng,
        subtotal_paise: calc.computed.subtotalPaise,
        disc_paise: calc.computed.discPaise,
        tier_disc_paise: calc.computed.tierDiscPaise,
        deliv_fee_paise: calc.computed.delivFeePaise,
        deliv_gst_bps: calc.computed.delivGstBps,
        deliv_tax_paise: calc.computed.delivTaxPaise,
        taxable_paise: calc.computed.taxablePaise,
        cgst_paise: calc.computed.cgstPaise,
        sgst_paise: calc.computed.sgstPaise,
        igst_paise: calc.computed.igstPaise,
        total_paise: calc.computed.totalPaise,
        is_immutable: 0,
        needs_cust_ack: 0,
        created_utc: new Date(),
      });
      await replaceBillLines(trx, billId, calc.computed);
      return (await fetchBillDto(trx, billId))!;
    });
  }

  async createWalkInBill(
    shopId: string,
    actorUserId: string,
    input: {
      custUserId?: string | null;
      custPhone?: string | null;
      qrToken?: string | null;
      fulfillMode?: FulfillMode;
      manualDiscount?: ShopkeeperDiscountInput | null;
      items: Array<{ invItemId: string; qty: number }>;
      verifyNow?: boolean;
    },
  ): Promise<BillDocDto> {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const fulfillMode: FulfillMode = input.fulfillMode === 'delivery' ? 'delivery' : 'pickup';

    return withTransaction(this.db, async (trx) => {
      let resolvedCustId: string | null = input.custUserId ? assertUuid36(input.custUserId, 'custUserId') : null;
      let resolvedPhone: string | null = null;
      if (input.qrToken) {
        const qrRow = await trx('cust_qr_token').where({ token_code: input.qrToken.trim(), is_active: 1 }).first();
        if (qrRow) resolvedCustId = mapString(pickCol(qrRow, 'user_id'), 'user_id');
      }
      if (input.custPhone) {
        resolvedPhone = normalizeIndianPhone(input.custPhone);
        if (!resolvedCustId) {
          const u = await trx('app_user').where({ phone_e164: resolvedPhone }).first();
          if (u) resolvedCustId = mapString(pickCol(u, 'id'), 'id');
        }
      }
      if (resolvedCustId && !resolvedPhone) {
        const u = await trx('app_user').where({ id: resolvedCustId }).first();
        if (u) resolvedPhone = mapOptionalString(pickCol(u, 'phone_e164'));
      }

      const calc = await loadAndComputeForShop(trx, {
        shopId: cleanShopId,
        custUserId: resolvedCustId,
        fulfillMode,
        posStateCode: null,
        manualDiscount: input.manualDiscount ?? null,
        items: input.items,
      });

      const billId = newUuid();
      const now = new Date();
      const billState: BillState = input.verifyNow ? 'verified' : 'draft';
      await trx('bill_doc').insert({
        id: billId,
        bill_no: null,
        bill_no_key: null,
        shop_id: cleanShopId,
        cust_user_id: resolvedCustId,
        cust_phone: resolvedPhone,
        bill_cat: mapString(pickCol(calc.shop, 'bill_cat'), 'bill_cat'),
        bill_state: billState,
        fulfill_mode: fulfillMode,
        origin_kind: 'walk_in',
        shop_gstin: mapOptionalString(pickCol(calc.shop, 'gstin_code')),
        pos_state_code: mapOptionalString(pickCol(calc.shop, 'state_code')),
        subtotal_paise: calc.computed.subtotalPaise,
        disc_paise: calc.computed.discPaise,
        tier_disc_paise: calc.computed.tierDiscPaise,
        deliv_fee_paise: calc.computed.delivFeePaise,
        deliv_gst_bps: calc.computed.delivGstBps,
        deliv_tax_paise: calc.computed.delivTaxPaise,
        taxable_paise: calc.computed.taxablePaise,
        cgst_paise: calc.computed.cgstPaise,
        sgst_paise: calc.computed.sgstPaise,
        igst_paise: calc.computed.igstPaise,
        total_paise: calc.computed.totalPaise,
        is_immutable: 0,
        needs_cust_ack: 0,
        created_utc: now,
      });
      await replaceBillLines(trx, billId, calc.computed);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'bill_doc',
        entity_id: billId,
        action_code: 'bill.walkin_created',
        payload_json: JSON.stringify({ shopId: cleanShopId, totalPaise: calc.computed.totalPaise }),
        created_utc: now,
      });

      return (await fetchBillDto(trx, billId))!;
    });
  }

  async editBill(params: {
    billId: string;
    actorRole: 'customer' | 'shopkeeper';
    actorUserId: string;
    ownedShopId?: string;
    items?: Array<{ invItemId: string; qty: number }>;
    fulfillMode?: FulfillMode;
    addressId?: string | null;
    manualDiscount?: ShopkeeperDiscountInput | null;
    ackShopEdits?: boolean;
  }): Promise<BillDocDto> {
    const cleanId = assertUuid36(params.billId, 'billId');
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: cleanId }).forUpdate().first();
      if (!b) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');

      const billShopId = mapString(pickCol(b, 'shop_id'), 'shop_id');
      const billCustId = mapOptionalString(pickCol(b, 'cust_user_id'));
      const curState = mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState;
      const originKind = (mapOptionalString(pickCol(b, 'origin_kind')) || 'customer_cart') as 'customer_cart' | 'walk_in';

      if (params.actorRole === 'customer' && billCustId !== params.actorUserId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'You can only edit your own bills.');
      }
      if (params.actorRole === 'shopkeeper' && billShopId !== params.ownedShopId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
      }

      if (params.actorRole === 'customer' && params.ackShopEdits === true && curState === 'verified') {
        await trx('bill_doc').where({ id: cleanId }).update({ needs_cust_ack: 0 });
        return (await fetchBillDto(trx, cleanId))!;
      }

      if (!canEditBillInState(curState, params.actorRole, originKind)) {
        throw new BillingRuleError(409, 'BILL_NOT_EDITABLE', `Cannot edit bill in state "${curState}".`);
      }

      const existingLines = await trx('bill_line').where({ bill_id: cleanId });
      const nextItems =
        params.items ??
        existingLines.map((l) => ({
          invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
          qty: Number(pickCol(l, 'qty')),
        }));
      const nextFulfill = params.fulfillMode ?? ((mapOptionalString(pickCol(b, 'fulfill_mode')) || 'pickup') as FulfillMode);

      const calc = await loadAndComputeForShop(trx, {
        shopId: billShopId,
        custUserId: billCustId,
        fulfillMode: nextFulfill,
        posStateCode: mapOptionalString(pickCol(b, 'pos_state_code')),
        manualDiscount: params.actorRole === 'shopkeeper' ? (params.manualDiscount ?? null) : null,
        allowUnconfirmedHsn: params.actorRole === 'customer',
        items: nextItems,
      });

      const oldTotal = Number(pickCol(b, 'total_paise'));
      const upd: Record<string, unknown> = {
        fulfill_mode: nextFulfill,
        subtotal_paise: calc.computed.subtotalPaise,
        disc_paise: calc.computed.discPaise,
        tier_disc_paise: calc.computed.tierDiscPaise,
        deliv_fee_paise: calc.computed.delivFeePaise,
        deliv_gst_bps: calc.computed.delivGstBps,
        deliv_tax_paise: calc.computed.delivTaxPaise,
        taxable_paise: calc.computed.taxablePaise,
        cgst_paise: calc.computed.cgstPaise,
        sgst_paise: calc.computed.sgstPaise,
        igst_paise: calc.computed.igstPaise,
        total_paise: calc.computed.totalPaise,
      };

      if (params.actorRole === 'customer' && nextFulfill === 'delivery' && params.addressId && billCustId) {
        const drop = await this.resolveDropSnapshot(trx, billCustId, params.addressId, 'delivery');
        upd.drop_addr = drop.dropAddr;
        upd.drop_lat = drop.dropLat;
        upd.drop_lng = drop.dropLng;
      } else if (nextFulfill === 'pickup') {
        upd.drop_addr = null;
        upd.drop_lat = null;
        upd.drop_lng = null;
      }

      if (params.actorRole === 'shopkeeper' && originKind === 'customer_cart' && (curState === 'submitted' || curState === 'verified')) {
        if (!pickCol(b, 'cust_snap_json')) {
          upd.cust_snap_json = JSON.stringify({ totalPaise: oldTotal, lines: existingLines });
        }
        if (calc.computed.totalPaise !== oldTotal || params.items) {
          upd.needs_cust_ack = 1;
        }
      }

      await trx('bill_doc').where({ id: cleanId }).update(upd);
      await replaceBillLines(trx, cleanId, calc.computed);

      const dto = (await fetchBillDto(trx, cleanId))!;
      this.sseHub?.emitBillEvent({
        event: 'bill:updated',
        shopId: billShopId,
        custUserId: billCustId,
        payload: { billId: cleanId, billState: dto.billState, totalPaise: dto.totalPaise },
      });
      return dto;
    });
  }

  async transitionState(params: {
    billId: string;
    toState: 'submitted' | 'verified' | 'cancelled';
    actorRole: 'customer' | 'shopkeeper';
    actorUserId: string;
    ownedShopId?: string;
    reason?: string | null;
  }): Promise<BillDocDto> {
    const cleanId = assertUuid36(params.billId, 'billId');
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: cleanId }).forUpdate().first();
      if (!b) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');

      const billShopId = mapString(pickCol(b, 'shop_id'), 'shop_id');
      const billCustId = mapOptionalString(pickCol(b, 'cust_user_id'));
      const curState = mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState;

      if (params.actorRole === 'customer' && billCustId !== params.actorUserId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another customer.');
      }
      if (params.actorRole === 'shopkeeper' && billShopId !== params.ownedShopId) {
        throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
      }

      assertValidBillTransition(curState, params.toState, params.actorRole);

      const upd: Record<string, unknown> = { bill_state: params.toState };
      if (params.toState === 'submitted') {
        const shopRow = await trx('shop_store').where({ id: billShopId }).first();
        if (!shopRow || mapFlag(pickCol(shopRow, 'is_susp') ?? 0)) {
          throw new BillingRuleError(409, 'SHOP_SUSPENDED', 'This shop is currently suspended.');
        }
        const customer = billCustId ? await trx('app_user').where({ id: billCustId }).first() : null;
        if (customer) {
          const city = await requireCity(trx, pickCol(customer, 'city_code'));
          if (city.code !== mapOptionalString(pickCol(shopRow, 'city_code')))
            throw new BillingRuleError(403, 'CITY_MISMATCH', 'This shop is outside your selected city.');
        }
        if (!mapFlag(pickCol(shopRow, 'is_open'))) {
          throw new BillingRuleError(409, 'SHOP_CLOSED', 'Shop closed before checkout submit.');
        }
        if (mapOptionalString(pickCol(b, 'fulfill_mode')) === 'delivery' && !mapFlag(pickCol(shopRow, 'is_deliv_now'))) {
          throw new BillingRuleError(409, 'NOT_DELIVERING', 'Shop stopped deliveries; switch to pickup.');
        }
        const lines = await trx('bill_line').where({ bill_id: cleanId });
        if (!lines.length) throw new BillingRuleError(400, 'EMPTY_BILL', 'Cannot submit empty cart.');
        for (const l of lines) {
          const inv = await trx('shop_inventory').where({ id: pickCol(l, 'inv_item_id') }).first();
          const avail = inv ? Number(pickCol(inv, 'stock_qty')) - Number(pickCol(inv, 'resv_qty')) : 0;
          if (avail < Number(pickCol(l, 'qty'))) {
            throw new BillingRuleError(409, 'INSUFFICIENT_STOCK', `Insufficient stock for ${mapString(pickCol(l, 'item_title'), 'item_title')}.`);
          }
        }
        upd.cust_snap_json = JSON.stringify({
          totalPaise: Number(pickCol(b, 'total_paise')),
          lines: lines.map((l) => ({ invItemId: pickCol(l, 'inv_item_id'), itemTitle: pickCol(l, 'item_title'), qty: Number(pickCol(l, 'qty')), lineTotPaise: Number(pickCol(l, 'line_tot_paise')) })),
        });
      }

      if (params.toState === 'verified' && mapString(pickCol(b, 'bill_cat'), 'bill_cat') === 'gst') {
        const lineRows = await trx('bill_line as bl')
          .leftJoin('shop_inventory as inv', 'bl.inv_item_id', 'inv.id')
          .select('bl.item_title', 'bl.hsn_code', 'inv.hsn_conf')
          .where({ 'bl.bill_id': cleanId });
        for (const lr of lineRows) {
          const conf = mapFlag(pickCol(lr, 'hsn_conf'));
          const hsn = mapOptionalString(pickCol(lr, 'hsn_code'));
          if (!conf || !hsn) {
            throw new BillingRuleError(
              400,
              'HSN_NOT_CONFIRMED',
              `Please confirm HSN and GST slab for "${mapString(pickCol(lr, 'item_title'), 'item_title')}" before verifying this GST bill.`,
            );
          }
        }
      }

      if (params.toState === 'cancelled') {
        upd.cancel_reason = (params.reason || '').trim().slice(0, 240) || (params.actorRole === 'customer' ? 'Cancelled by customer' : 'Rejected by shopkeeper');
        await releaseBillReservations(trx, cleanId, billShopId, 'released', this.sseHub);
        await trx('bill_payment').where({ bill_id: cleanId, pay_state: 'pending' }).update({ pay_state: 'failed' });
      }

      await trx('bill_doc').where({ id: cleanId }).update(upd);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'bill_doc',
        entity_id: cleanId,
        action_code: `bill.${params.toState}`,
        payload_json: JSON.stringify({ fromState: curState, reason: upd.cancel_reason ?? null }),
        created_utc: new Date(),
      });

      const dto = (await fetchBillDto(trx, cleanId))!;
      this.sseHub?.emitBillEvent({
        event: params.toState === 'submitted' ? 'bill:submitted' : 'bill:updated',
        shopId: billShopId,
        custUserId: billCustId,
        payload: { billId: cleanId, billState: dto.billState, totalPaise: dto.totalPaise },
      });
      return dto;
    });
  }

  async customerLookup(
    shopId: string,
    actorUserId: string,
    input: { qrToken?: string; phone?: string },
  ): Promise<{ customerId: string | null; firstName: string | null; registered: boolean; tierCode: string; discBps: number }> {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const rl = await this.rateLimiter.consume(`cust-lookup:${cleanShopId}`, 30, 60);
    if (!rl.allowed) {
      throw new BillingRuleError(429, 'RATE_LIMITED', 'Too many customer lookups. Please slow down.');
    }

    let userRow: Record<string, unknown> | undefined;
    if (input.qrToken && input.qrToken.trim()) {
      const qr = await this.db('cust_qr_token').where({ token_code: input.qrToken.trim(), is_active: 1 }).first();
      if (qr) {
        userRow = await this.db('app_user').where({ id: pickCol(qr, 'user_id'), is_active: 1 }).first();
      }
    } else if (input.phone && input.phone.trim()) {
      const norm = normalizeIndianPhone(input.phone);
      userRow = await this.db('app_user').where({ phone_e164: norm, is_active: 1 }).first();
    } else {
      throw new BillingRuleError(400, 'MISSING_LOOKUP', 'Provide qrToken or phone.');
    }

    const userId = userRow ? mapString(pickCol(userRow, 'id'), 'id') : null;
    const fullName = userRow ? mapString(pickCol(userRow, 'full_name'), 'full_name') : null;
    const firstName = fullName ? fullName.trim().split(/\s+/)[0] : null;
    const { tierCode, discBps } = await loadCustomerTierBps(this.db, cleanShopId, userId);

    await this.db('audit_event').insert({
      id: newUuid(),
      actor_user_id: actorUserId,
      entity_kind: 'shop_store',
      entity_id: cleanShopId,
      action_code: 'shop.customer_lookup',
      payload_json: JSON.stringify({ found: Boolean(userId), method: input.qrToken ? 'qr' : 'phone' }),
      created_utc: new Date(),
    });

    return { customerId: userId, firstName, registered: Boolean(userId), tierCode, discBps };
  }

  async listShopBills(
    shopId: string,
    filters: { state?: string; cat?: string; fromUtc?: string; toUtc?: string; limit?: number } = {},
  ): Promise<BillDocDto[]> {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const q = this.db('bill_doc').select('id').where({ shop_id: cleanShopId });
    if (filters.state) q.whereIn('bill_state', filters.state.split(',').map((s) => s.trim()));
    if (filters.cat) q.where({ bill_cat: filters.cat });
    if (filters.fromUtc) q.where('created_utc', '>=', new Date(filters.fromUtc));
    if (filters.toUtc) q.where('created_utc', '<=', new Date(filters.toUtc));
    const rows = await q.orderBy('created_utc', 'desc').limit(Math.min(100, filters.limit ?? 50));
    const results: BillDocDto[] = [];
    for (const r of rows) {
      const dto = await fetchBillDto(this.db, mapString(pickCol(r, 'id'), 'id'));
      if (dto) results.push(dto);
    }
    return results;
  }

  async listCustomerBills(custUserId: string): Promise<BillDocDto[]> {
    const cleanUid = assertUuid36(custUserId, 'custUserId');
    const rows = await this.db('bill_doc')
      .select('id')
      .where({ cust_user_id: cleanUid })
      .orderBy('created_utc', 'desc')
      .limit(50);
    const results: BillDocDto[] = [];
    for (const r of rows) {
      const dto = await fetchBillDto(this.db, mapString(pickCol(r, 'id'), 'id'));
      if (dto) results.push(dto);
    }
    return results;
  }

  async getBillForActor(billId: string, actorRole: 'customer' | 'shopkeeper', actorUserId: string, ownedShopId?: string): Promise<BillDocDto> {
    const dto = await fetchBillDto(this.db, billId);
    if (!dto) throw new BillingRuleError(404, 'BILL_NOT_FOUND', 'Bill not found.');
    if (actorRole === 'customer' && dto.custUserId !== actorUserId) {
      throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another customer.');
    }
    if (actorRole === 'shopkeeper' && dto.shopId !== ownedShopId) {
      throw new BillingRuleError(403, 'BILL_FORBIDDEN', 'Bill belongs to another shop.');
    }
    return dto;
  }
}
