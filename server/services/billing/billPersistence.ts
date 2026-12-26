import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import type { BillCategory } from '../../repositories/interfaces.js';
import {
  BillingRuleError,
  computeBillTotals,
  type BillLineInput,
  type ComputedBillResult,
  type FulfillMode,
  type ShopkeeperDiscountInput,
} from './moneyEngine.js';
import type { BillState } from './stateMachine.js';

export interface BillLineDto {
  id: string;
  invItemId: string;
  itemTitle: string;
  packLabel: string | null;
  hsnCode: string | null;
  qty: number;
  unitMrpPaise: number;
  unitSellPaise: number;
  lineDiscPaise: number;
  gstBps: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotPaise: number;
}

export interface BillPaymentDto {
  id: string;
  providerCode: string;
  payMethod: string;
  payState: string;
  amountPaise: number;
  qrPayload: string | null;
  txnRef: string | null;
  utrRef: string | null;
  expiresUtc: string | null;
  capturedUtc: string | null;
}

export interface BillDocDto {
  id: string;
  billNo: string | null;
  shopId: string;
  shopName: string;
  shopAddr: string | null;
  custUserId: string | null;
  custPhone: string | null;
  billCat: BillCategory;
  billState: BillState;
  fulfillMode: FulfillMode;
  originKind: 'customer_cart' | 'walk_in';
  shopGstin: string | null;
  posStateCode: string | null;
  dropAddr: string | null;
  dropLat: number | null;
  dropLng: number | null;
  cancelReason: string | null;
  needsCustAck: boolean;
  custSnapJson: string | null;
  subtotalPaise: number;
  discPaise: number;
  tierDiscPaise: number;
  delivFeePaise: number;
  delivGstBps: number;
  delivTaxPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  isImmutable: boolean;
  createdUtc: string;
  paidUtc: string | null;
  closedUtc: string | null;
  lines: BillLineDto[];
  activePayment: BillPaymentDto | null;
}

export async function loadCustomerTierBps(
  trxOrDb: Knex | Knex.Transaction,
  shopId: string,
  custUserId: string | null,
): Promise<{ tierCode: string; discBps: number }> {
  if (!custUserId) return { tierCode: 'bronze', discBps: 0 };
  const sct = await trxOrDb('shop_cust_tier')
    .where({ shop_id: shopId, cust_user_id: custUserId })
    .first();
  if (!sct) return { tierCode: 'bronze', discBps: 0 };
  const tierCode = mapString(pickCol(sct, 'tier_code'), 'tier_code');
  const cfg = await trxOrDb('shop_tier_cfg').where({ shop_id: shopId, tier_code: tierCode }).first();
  const discBps = cfg ? mapNumber(pickCol(cfg, 'disc_bps'), 'disc_bps', { isInteger: true }) : 0;
  return { tierCode, discBps };
}

export async function loadAndComputeForShop(
  trxOrDb: Knex | Knex.Transaction,
  params: {
    shopId: string;
    custUserId: string | null;
    fulfillMode: FulfillMode;
    posStateCode: string | null;
    manualDiscount?: ShopkeeperDiscountInput | null;
    allowUnconfirmedHsn?: boolean;
    items: Array<{ invItemId: string; qty: number }>;
  },
): Promise<{
  shop: Record<string, unknown>;
  tierCode: string;
  tierDiscBps: number;
  computed: ComputedBillResult;
}> {
  const cleanShopId = assertUuid36(params.shopId, 'shopId');
  const shop = await trxOrDb('shop_store').where({ id: cleanShopId }).first();
  if (!shop) {
    throw new BillingRuleError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
  }

  const requestedIds = [...new Set(params.items.map((it) => assertUuid36(it.invItemId, 'invItemId')))];
  const invRows = await trxOrDb('shop_inventory as inv')
    .join('global_catalog as g', 'g.id', 'inv.cat_item_id')
    .where('inv.shop_id', cleanShopId)
    .whereIn('inv.id', requestedIds)
    .select(
      'inv.id',
      'inv.mrp_paise',
      'inv.sell_paise',
      'inv.hsn_conf',
      'inv.gst_bps_ovrd',
      'inv.is_active',
      'g.item_name',
      'g.pack_qty',
      'g.pack_unit',
      'g.hsn_code',
      'g.gst_bps as cat_gst_bps',
    );

  const byId = new Map<string, Record<string, unknown>>();
  for (const r of invRows) {
    byId.set(mapString(pickCol(r, 'id'), 'id'), r);
  }

  const lineInputs: BillLineInput[] = params.items.map((it) => {
    const r = byId.get(it.invItemId);
    if (!r) {
      throw new BillingRuleError(404, 'INV_ITEM_NOT_FOUND', `Item ${it.invItemId} does not belong to this shop.`);
    }
    if (!mapFlag(pickCol(r, 'is_active'))) {
      throw new BillingRuleError(400, 'ITEM_INACTIVE', `${mapString(pickCol(r, 'item_name'), 'item_name')} is currently inactive.`);
    }
    const rawOvrd = pickCol(r, 'gst_bps_ovrd');
    return {
      invItemId: it.invItemId,
      itemTitle: mapString(pickCol(r, 'item_name'), 'item_name'),
      packLabel: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
      hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
      hsnConf: mapFlag(pickCol(r, 'hsn_conf')),
      qty: it.qty,
      unitMrpPaise: mapMoney(pickCol(r, 'mrp_paise'), 'mrp_paise'),
      unitSellPaise: mapMoney(pickCol(r, 'sell_paise'), 'sell_paise'),
      catGstBps: mapNumber(pickCol(r, 'cat_gst_bps'), 'cat_gst_bps', { isInteger: true }),
      gstBpsOvrd: rawOvrd === null || rawOvrd === undefined ? null : mapNumber(rawOvrd, 'gst_bps_ovrd', { isInteger: true }),
    };
  });

  const { tierCode, discBps } = await loadCustomerTierBps(trxOrDb, cleanShopId, params.custUserId);
  const billCat = mapString(pickCol(shop, 'bill_cat'), 'bill_cat') as BillCategory;
  const shopStateCode = mapOptionalString(pickCol(shop, 'state_code'));

  const computed = computeBillTotals({
    billCat,
    shopVerified: mapString(pickCol(shop, 'verify_state'), 'verify_state') === 'verified',
    shopGstin: mapOptionalString(pickCol(shop, 'gstin_code')),
    shopStateCode,
    posStateCode: params.posStateCode ?? shopStateCode,
    fulfillMode: params.fulfillMode,
    minDelivFeePaise: mapMoney(pickCol(shop, 'min_deliv_fee_paise'), 'min_deliv_fee_paise'),
    minOrderPaise: mapMoney(pickCol(shop, 'min_order_paise'), 'min_order_paise'),
    delivGstBps: mapNumber(pickCol(shop, 'deliv_gst_bps') ?? 0, 'deliv_gst_bps', { isInteger: true }),
    tierDiscBps: discBps,
    manualDiscount: params.manualDiscount,
    allowUnconfirmedHsn: params.allowUnconfirmedHsn,
    lines: lineInputs,
  });

  return { shop, tierCode, tierDiscBps: discBps, computed };
}

export async function replaceBillLines(trx: Knex.Transaction, billId: string, computed: ComputedBillResult): Promise<void> {
  await trx('bill_line').where({ bill_id: billId }).delete();
  for (const l of computed.lines) {
    await trx('bill_line').insert({
      id: newUuid(),
      bill_id: billId,
      inv_item_id: l.invItemId,
      item_title: l.itemTitle,
      pack_label: l.packLabel,
      hsn_code: l.hsnCode,
      qty: l.qty,
      unit_mrp_paise: l.unitMrpPaise,
      unit_sell_paise: l.unitSellPaise,
      line_disc_paise: l.lineDiscPaise,
      gst_bps: l.gstBps,
      taxable_paise: l.taxablePaise,
      cgst_paise: l.cgstPaise,
      sgst_paise: l.sgstPaise,
      igst_paise: l.igstPaise,
      line_tot_paise: l.lineTotPaise,
    });
  }
}

export async function fetchBillDto(trxOrDb: Knex | Knex.Transaction, billId: string): Promise<BillDocDto | null> {
  const cleanId = assertUuid36(billId, 'billId');
  const b = await trxOrDb('bill_doc as b')
    .join('shop_store as s', 's.id', 'b.shop_id')
    .where('b.id', cleanId)
    .select('b.*', 's.store_name as _shop_name', 's.addr_line as _shop_addr')
    .first();
  if (!b) return null;

  const lineRows = await trxOrDb('bill_line').where({ bill_id: cleanId }).orderBy('item_title', 'asc');
  const payRow = await trxOrDb('bill_payment')
    .where({ bill_id: cleanId })
    .orderByRaw("CASE WHEN pay_state = 'captured' THEN 0 WHEN pay_state = 'pending' THEN 1 ELSE 2 END")
    .first();

  const rawLat = pickCol(b, 'drop_lat');
  const rawLng = pickCol(b, 'drop_lng');
  const billCat = mapString(pickCol(b, 'bill_cat'), 'bill_cat') as BillCategory;

  return {
    id: mapString(pickCol(b, 'id'), 'id'),
    billNo: mapOptionalString(pickCol(b, 'bill_no')),
    shopId: mapString(pickCol(b, 'shop_id'), 'shop_id'),
    shopName: mapString(pickCol(b, '_shop_name'), '_shop_name'),
    shopAddr: mapOptionalString(pickCol(b, '_shop_addr')),
    custUserId: mapOptionalString(pickCol(b, 'cust_user_id')),
    custPhone: mapOptionalString(pickCol(b, 'cust_phone')),
    billCat,
    billState: mapString(pickCol(b, 'bill_state'), 'bill_state') as BillState,
    fulfillMode: (mapOptionalString(pickCol(b, 'fulfill_mode')) || 'pickup') as FulfillMode,
    originKind: (mapOptionalString(pickCol(b, 'origin_kind')) || 'customer_cart') as 'customer_cart' | 'walk_in',
    shopGstin: billCat === 'gst' ? mapOptionalString(pickCol(b, 'shop_gstin')) : null,
    posStateCode: mapOptionalString(pickCol(b, 'pos_state_code')),
    dropAddr: mapOptionalString(pickCol(b, 'drop_addr')),
    dropLat: rawLat === null || rawLat === undefined ? null : mapNumber(rawLat, 'drop_lat'),
    dropLng: rawLng === null || rawLng === undefined ? null : mapNumber(rawLng, 'drop_lng'),
    cancelReason: mapOptionalString(pickCol(b, 'cancel_reason')),
    needsCustAck: mapFlag(pickCol(b, 'needs_cust_ack')),
    custSnapJson: mapOptionalString(pickCol(b, 'cust_snap_json')),
    subtotalPaise: mapMoney(pickCol(b, 'subtotal_paise'), 'subtotal_paise'),
    discPaise: mapMoney(pickCol(b, 'disc_paise'), 'disc_paise'),
    tierDiscPaise: mapMoney(pickCol(b, 'tier_disc_paise'), 'tier_disc_paise'),
    delivFeePaise: mapMoney(pickCol(b, 'deliv_fee_paise'), 'deliv_fee_paise'),
    delivGstBps: mapNumber(pickCol(b, 'deliv_gst_bps') ?? 0, 'deliv_gst_bps', { isInteger: true }),
    delivTaxPaise: mapMoney(pickCol(b, 'deliv_tax_paise') ?? 0, 'deliv_tax_paise'),
    taxablePaise: mapMoney(pickCol(b, 'taxable_paise'), 'taxable_paise'),
    cgstPaise: mapMoney(pickCol(b, 'cgst_paise'), 'cgst_paise'),
    sgstPaise: mapMoney(pickCol(b, 'sgst_paise'), 'sgst_paise'),
    igstPaise: mapMoney(pickCol(b, 'igst_paise'), 'igst_paise'),
    totalPaise: mapMoney(pickCol(b, 'total_paise'), 'total_paise'),
    isImmutable: mapFlag(pickCol(b, 'is_immutable')),
    createdUtc: parseDbTimestampToUtcIso(pickCol(b, 'created_utc')),
    paidUtc: mapOptionalUtcIso(pickCol(b, 'paid_utc')),
    closedUtc: mapOptionalUtcIso(pickCol(b, 'closed_utc')),
    lines: lineRows.map((l) => ({
      id: mapString(pickCol(l, 'id'), 'id'),
      invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
      itemTitle: mapString(pickCol(l, 'item_title'), 'item_title'),
      packLabel: mapOptionalString(pickCol(l, 'pack_label')),
      hsnCode: billCat === 'gst' ? mapOptionalString(pickCol(l, 'hsn_code')) : null,
      qty: mapNumber(pickCol(l, 'qty'), 'qty', { isInteger: true }),
      unitMrpPaise: mapMoney(pickCol(l, 'unit_mrp_paise'), 'unit_mrp_paise'),
      unitSellPaise: mapMoney(pickCol(l, 'unit_sell_paise'), 'unit_sell_paise'),
      lineDiscPaise: mapMoney(pickCol(l, 'line_disc_paise'), 'line_disc_paise'),
      gstBps: mapNumber(pickCol(l, 'gst_bps'), 'gst_bps', { isInteger: true }),
      taxablePaise: mapMoney(pickCol(l, 'taxable_paise'), 'taxable_paise'),
      cgstPaise: mapMoney(pickCol(l, 'cgst_paise'), 'cgst_paise'),
      sgstPaise: mapMoney(pickCol(l, 'sgst_paise'), 'sgst_paise'),
      igstPaise: mapMoney(pickCol(l, 'igst_paise'), 'igst_paise'),
      lineTotPaise: mapMoney(pickCol(l, 'line_tot_paise'), 'line_tot_paise'),
    })),
    activePayment: payRow
      ? {
          id: mapString(pickCol(payRow, 'id'), 'id'),
          providerCode: mapString(pickCol(payRow, 'provider_code'), 'provider_code'),
          payMethod: mapString(pickCol(payRow, 'pay_method'), 'pay_method'),
          payState: mapString(pickCol(payRow, 'pay_state'), 'pay_state'),
          amountPaise: mapMoney(pickCol(payRow, 'amount_paise'), 'amount_paise'),
          qrPayload: mapOptionalString(pickCol(payRow, 'qr_payload')),
          txnRef: mapOptionalString(pickCol(payRow, 'txn_ref')),
          utrRef: mapOptionalString(pickCol(payRow, 'utr_ref')),
          expiresUtc: mapOptionalUtcIso(pickCol(payRow, 'expires_utc')),
          capturedUtc: mapOptionalUtcIso(pickCol(payRow, 'captured_utc')),
        }
      : null,
  };
}
