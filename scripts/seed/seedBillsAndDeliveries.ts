import type { Knex } from 'knex';
import { encryptDeliveryPin, hashDeliveryPin } from '../../server/services/delivery/deliveryPin.js';
import { SeedCalculator } from './gstCalculator.js';
import { seedTimestamp, uuidV5 } from './prng.js';
import type { SeedEntitiesContext } from './seedTypes.js';
import { upsertById, upsertByWhere } from './upsertHelpers.js';

type BillState = 'draft' | 'submitted' | 'verified' | 'payment_pending' | 'paid' | 'closed' | 'cancelled';

interface BillSeedPlan {
  key: string;
  shopIdx: number;
  custIdx: number | null;
  custPhone: string;
  billState: BillState;
  fulfillMode: 'pickup' | 'delivery';
  posStateCode: string;
  linePick: Array<{ invIdx: number; qty: number }>;
  discPaise: number;
  tierDiscPaise: number;
  delivFeePaise: number;
  seqNo?: number;
  offsetMin: number;
  payMethod?: 'upi_qr' | 'cash' | 'online';
  payProv?: 'manual_confirm' | 'mock';
  resvState?: 'active' | 'committed' | 'released' | 'expired';
  deliv?: {
    driverIdx: number | null;
    mode: 'own' | 'platform';
    state: 'requested' | 'broadcasting' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';
  };
  walkInDiscrepancy?: boolean;
}

const BILL_PLANS: BillSeedPlan[] = [
  { key: 'b1-draft', shopIdx: 0, custIdx: 0, custPhone: '+919000000011', billState: 'draft', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 0, qty: 2 }, { invIdx: 1, qty: 1 }], discPaise: 0, tierDiscPaise: 0, delivFeePaise: 2500, offsetMin: 200 },
  { key: 'b2-submitted', shopIdx: 0, custIdx: 1, custPhone: '+919000000012', billState: 'submitted', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 7, qty: 1 }, { invIdx: 8, qty: 2 }, { invIdx: 6, qty: 1 }], discPaise: 500, tierDiscPaise: 1500, delivFeePaise: 2500, offsetMin: 210 },
  { key: 'b3-verified-local', shopIdx: 2, custIdx: 2, custPhone: '+919000000013', billState: 'verified', fulfillMode: 'pickup', posStateCode: '06', linePick: [{ invIdx: 0, qty: 1 }, { invIdx: 5, qty: 2 }], discPaise: 1000, tierDiscPaise: 0, delivFeePaise: 0, offsetMin: 220 },
  { key: 'b4-paypend-s1', shopIdx: 0, custIdx: 3, custPhone: '+919000000014', billState: 'payment_pending', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 5, qty: 2 }, { invIdx: 6, qty: 1 }], discPaise: 0, tierDiscPaise: 500, delivFeePaise: 2500, offsetMin: 230, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'active' },
  { key: 'b5-paypend-s2', shopIdx: 1, custIdx: 4, custPhone: '+919000000015', billState: 'payment_pending', fulfillMode: 'pickup', posStateCode: '06', linePick: [{ invIdx: 1, qty: 2 }, { invIdx: 4, qty: 1 }], discPaise: 1000, tierDiscPaise: 1000, delivFeePaise: 0, offsetMin: 235, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'active' },
  { key: 'b6-paid-intra', shopIdx: 0, custIdx: 0, custPhone: '+919000000011', billState: 'paid', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 7, qty: 1 }, { invIdx: 8, qty: 2 }], discPaise: 500, tierDiscPaise: 1200, delivFeePaise: 2500, seqNo: 1, offsetMin: 240, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'committed', deliv: { driverIdx: null, mode: 'platform', state: 'broadcasting' } },
  { key: 'b7-paid-interstate', shopIdx: 5, custIdx: 5, custPhone: '+919000000016', billState: 'paid', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 2, qty: 2 }, { invIdx: 4, qty: 1 }], discPaise: 1000, tierDiscPaise: 0, delivFeePaise: 3500, seqNo: 1, offsetMin: 245, payMethod: 'online', payProv: 'mock', resvState: 'committed', deliv: { driverIdx: 5, mode: 'platform', state: 'assigned' } },
  { key: 'b8-closed-walkin', shopIdx: 0, custIdx: null, custPhone: '+919000000017', billState: 'closed', fulfillMode: 'pickup', posStateCode: '06', linePick: [{ invIdx: 24, qty: 1 }, { invIdx: 9, qty: 1 }], discPaise: 0, tierDiscPaise: 0, delivFeePaise: 0, seqNo: 2, offsetMin: 250, payMethod: 'cash', payProv: 'manual_confirm', walkInDiscrepancy: true },
  { key: 'b9-closed-local-deliv', shopIdx: 2, custIdx: 6, custPhone: '+919000000017', billState: 'closed', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 2, qty: 3 }], discPaise: 500, tierDiscPaise: 0, delivFeePaise: 1500, seqNo: 1, offsetMin: 255, payMethod: 'cash', payProv: 'manual_confirm', resvState: 'committed', deliv: { driverIdx: 0, mode: 'platform', state: 'delivered' } },
  { key: 'b10-paid-own-deliv', shopIdx: 1, custIdx: 7, custPhone: '+919000000018', billState: 'paid', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 3, qty: 2 }], discPaise: 0, tierDiscPaise: 0, delivFeePaise: 2000, seqNo: 1, offsetMin: 260, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'committed', deliv: { driverIdx: null, mode: 'own', state: 'requested' } },
  { key: 'b11-paid-picked', shopIdx: 1, custIdx: 8, custPhone: '+919000000019', billState: 'paid', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 6, qty: 1 }, { invIdx: 7, qty: 1 }], discPaise: 500, tierDiscPaise: 0, delivFeePaise: 2000, seqNo: 2, offsetMin: 265, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'committed', deliv: { driverIdx: 5, mode: 'platform', state: 'picked_up' } },
  { key: 'b12-cancelled', shopIdx: 2, custIdx: 9, custPhone: '+919000000020', billState: 'cancelled', fulfillMode: 'delivery', posStateCode: '06', linePick: [{ invIdx: 4, qty: 1 }], discPaise: 0, tierDiscPaise: 0, delivFeePaise: 1500, offsetMin: 270, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'released', deliv: { driverIdx: null, mode: 'platform', state: 'cancelled' } },
  { key: 'b13-expired-resv', shopIdx: 3, custIdx: 10, custPhone: '+919000000021', billState: 'verified', fulfillMode: 'pickup', posStateCode: '06', linePick: [{ invIdx: 0, qty: 1 }], discPaise: 0, tierDiscPaise: 0, delivFeePaise: 0, offsetMin: 275, payMethod: 'upi_qr', payProv: 'manual_confirm', resvState: 'expired' },
];

export async function seedBillsAndDeliveries(trx: Knex.Transaction, ctx: SeedEntitiesContext): Promise<void> {
  const futureExp = new Date('2028-01-01T00:00:00.000Z');
  const pastExp = new Date('2026-06-01T00:00:00.000Z');
  const maxSeqByShop = new Map<string, number>();
  const activeResvByInv = new Map<string, number>();

  for (const p of BILL_PLANS) {
    const shop = ctx.retailShops[p.shopIdx];
    const shopInv = ctx.inventoryByShop.get(shop.id)!;
    const taxableInv = shopInv.filter((r) => r.catItem.gstBps > 0 && r.stockQty > 0 && r.catItem.verifyState !== 'ai_generated');
    const billId = uuidV5(`bill_doc:${p.key}`);
    const custUserId = p.custIdx !== null ? ctx.customerIds[p.custIdx] : null;
    const isFinal = p.billState === 'paid' || p.billState === 'closed';
    const billNo = isFinal && p.seqNo ? `${shop.prefixCode}2627/${String(p.seqNo).padStart(6, '0')}` : null;
    const billNoKey = billNo ? `${shop.id}_${billNo}` : null;
    if (isFinal && p.seqNo) {
      maxSeqByShop.set(shop.id, Math.max(maxSeqByShop.get(shop.id) ?? 0, p.seqNo));
    }

    const calc = SeedCalculator.calculateRetailBill({
      billCat: shop.billCat,
      shopStateCode: shop.stateCode,
      posStateCode: p.posStateCode,
      lines: p.linePick.map(({ invIdx, qty }, idx) => {
        const useTaxable = (p.key === 'b2-submitted' || p.key === 'b6-paid-intra' || p.key === 'b7-paid-interstate') && taxableInv.length > idx;
        const inv = useTaxable ? taxableInv[idx] : shopInv[invIdx];
        return {
          invItemId: inv.id,
          itemTitle: inv.catItem.itemName,
          packLabel: `${inv.catItem.packQty} ${inv.catItem.packUnit}`,
          hsnCode: inv.catItem.hsnCode,
          qty,
          unitMrpPaise: inv.mrpPaise,
          unitSellPaise: inv.sellPaise,
          gstBps: inv.catItem.gstBps,
        };
      }),
      discPaise: p.discPaise,
      tierDiscPaise: p.tierDiscPaise,
      delivFeePaise: p.delivFeePaise,
    });

    const createdAt = seedTimestamp(p.offsetMin);
    const paidAt = isFinal ? seedTimestamp(p.offsetMin + 5) : null;
    const closedAt = p.billState === 'closed' ? seedTimestamp(p.offsetMin + 25) : null;

    const existingBill = await trx('bill_doc').select('bill_state', 'is_immutable').where({ id: billId }).first();
    const alreadyImmutableOrTerminal =
      Boolean(existingBill) &&
      (Number(existingBill.is_immutable) === 1 || String(existingBill.bill_state) === 'cancelled');

    if (!alreadyImmutableOrTerminal) {
      const insertState = isFinal ? 'verified' : p.billState;
      await upsertById(
        trx, 'bill_doc', billId,
        {
          bill_no: billNo, bill_no_key: billNoKey, shop_id: shop.id, cust_user_id: custUserId,
          cust_phone: p.custPhone, bill_cat: shop.billCat, bill_state: insertState, fulfill_mode: p.fulfillMode,
          shop_gstin: shop.gstinCode, pos_state_code: p.posStateCode, subtotal_paise: calc.subtotalPaise,
          disc_paise: calc.discPaise, tier_disc_paise: calc.tierDiscPaise, deliv_fee_paise: calc.delivFeePaise,
          taxable_paise: calc.taxablePaise, cgst_paise: calc.cgstPaise, sgst_paise: calc.sgstPaise,
          igst_paise: calc.igstPaise, total_paise: calc.totalPaise, is_immutable: 0,
          origin_kind: p.custIdx === null ? 'walk_in' : 'customer_cart',
          created_utc: createdAt, paid_utc: paidAt, closed_utc: closedAt,
        },
        {
          bill_state: insertState, subtotal_paise: calc.subtotalPaise, taxable_paise: calc.taxablePaise,
          cgst_paise: calc.cgstPaise, sgst_paise: calc.sgstPaise, igst_paise: calc.igstPaise,
          total_paise: calc.totalPaise, is_immutable: 0,
        },
      );
    }

    for (let idx = 0; idx < calc.lines.length; idx++) {
      const l = calc.lines[idx];
      if (!alreadyImmutableOrTerminal) {
        await upsertById(
          trx, 'bill_line', uuidV5(`bill_line:${billId}:${idx}`),
          {
            bill_id: billId, inv_item_id: l.invItemId, item_title: l.itemTitle, pack_label: l.packLabel,
            hsn_code: l.hsnCode, qty: l.qty, unit_mrp_paise: l.unitMrpPaise, unit_sell_paise: l.unitSellPaise,
            line_disc_paise: l.lineDiscPaise, gst_bps: l.gstBps, taxable_paise: l.taxablePaise,
            cgst_paise: l.cgstPaise, sgst_paise: l.sgstPaise, igst_paise: l.igstPaise, line_tot_paise: l.lineTotPaise,
          },
          { line_tot_paise: l.lineTotPaise },
        );
      }

      if (p.resvState) {
        const resvExp = p.resvState === 'expired' ? pastExp : futureExp;
        await upsertByWhere(
          trx, 'stock_resv', { bill_id: billId, inv_item_id: l.invItemId },
          uuidV5(`stock_resv:${billId}:${l.invItemId}`),
          { bill_id: billId, inv_item_id: l.invItemId, resv_qty: l.qty, resv_state: p.resvState, expires_utc: resvExp, created_utc: createdAt },
          { resv_qty: l.qty, resv_state: p.resvState, expires_utc: resvExp },
        );
        if (p.resvState === 'active') {
          activeResvByInv.set(l.invItemId, (activeResvByInv.get(l.invItemId) ?? 0) + l.qty);
        }
      }
    }

    if (!alreadyImmutableOrTerminal && isFinal) {
      await trx('bill_doc').where({ id: billId }).update({ bill_state: p.billState, is_immutable: 1 });
    }

    if (p.payMethod && p.payProv) {
      const payState = isFinal ? 'captured' : p.billState === 'payment_pending' ? 'pending' : 'expired';
      await upsertById(
        trx, 'bill_payment', uuidV5(`bill_payment:${billId}`),
        {
          bill_id: billId, provider_code: p.payProv, pay_method: p.payMethod, pay_state: payState,
          amount_paise: calc.totalPaise,
          qr_payload: p.payMethod === 'upi_qr' ? `upi://pay?pa=seed@ookmart&am=${(calc.totalPaise / 100).toFixed(2)}&tr=${p.key}` : null,
          txn_ref: isFinal ? `TXN-SEED-${p.key.toUpperCase()}` : null,
          conf_by_user_id: isFinal && p.payProv === 'manual_confirm' ? shop.ownerUserId : null,
          expires_utc: p.billState === 'payment_pending' ? futureExp : pastExp,
          captured_utc: paidAt,
        },
        { pay_state: payState, amount_paise: calc.totalPaise, captured_utc: paidAt },
      );
    }

    if (p.deliv) {
      const dJobId = uuidV5(`delivery_job:${billId}`);
      const drvId = p.deliv.driverIdx !== null ? ctx.driverProfileIds[p.deliv.driverIdx] : null;
      const pinCode = '1234';
      await upsertByWhere(
        trx, 'delivery_job', { bill_id: billId }, dJobId,
        {
          bill_id: billId, shop_id: shop.id, driver_id: drvId, deliv_mode: p.deliv.mode,
          deliv_state: p.deliv.state, fee_paise: calc.delivFeePaise,
          eta_utc: seedTimestamp(p.offsetMin + 30),
          max_due_utc: ['requested', 'broadcasting', 'assigned', 'picked_up'].includes(p.deliv.state) ? futureExp : seedTimestamp(p.offsetMin + 1440),
          drop_lat: Number((shop.lat + 0.004).toFixed(6)), drop_lng: Number((shop.lng + 0.003).toFixed(6)),
          drop_addr: `Seed Drop Address for ${p.key}`,
          assigned_utc: drvId ? seedTimestamp(p.offsetMin + 7) : null,
          picked_utc: p.deliv.state === 'picked_up' || p.deliv.state === 'delivered' ? seedTimestamp(p.offsetMin + 12) : null,
          delivered_utc: p.deliv.state === 'delivered' ? seedTimestamp(p.offsetMin + 24) : null,
          deliv_code_hash: hashDeliveryPin(dJobId, pinCode),
          deliv_code_enc: encryptDeliveryPin(pinCode),
          ring_level: 0,
          ring_exp_utc: p.deliv.state === 'broadcasting' ? futureExp : null,
        },
        {
          driver_id: drvId,
          deliv_state: p.deliv.state,
          max_due_utc: ['requested', 'broadcasting', 'assigned', 'picked_up'].includes(p.deliv.state) ? futureExp : seedTimestamp(p.offsetMin + 1440),
          deliv_code_hash: hashDeliveryPin(dJobId, pinCode),
          deliv_code_enc: encryptDeliveryPin(pinCode),
        },
      );

      if (p.deliv.state === 'broadcasting') {
        const offerDrvId = ctx.driverProfileIds[0];
        await upsertByWhere(
          trx, 'dispatch_offer', { job_id: dJobId, driver_id: offerDrvId }, uuidV5(`dispatch_offer:${dJobId}:${offerDrvId}`),
          {
            job_id: dJobId, driver_id: offerDrvId, offer_state: 'offered', ring_idx: 0,
            dist_meters: 850, offered_utc: seedTimestamp(p.offsetMin + 5), expires_utc: futureExp, responded_utc: null,
          },
          { offer_state: 'offered', expires_utc: futureExp },
        );
      }

      if (p.deliv.state === 'delivered' && drvId) {
        await upsertByWhere(
          trx, 'driver_ledger', { job_id: dJobId }, uuidV5(`driver_ledger:${dJobId}`),
          {
            job_id: dJobId, driver_id: drvId, shop_id: shop.id, amount_paise: calc.delivFeePaise,
            ledger_state: 'owed', settled_utc: null, settled_by: null,
            note: 'Seeded platform delivery payout (offline settlement)',
            created_utc: seedTimestamp(p.offsetMin + 24),
          },
          { amount_paise: calc.delivFeePaise },
        );
      }

      if (drvId && (p.deliv.state === 'picked_up' || p.deliv.state === 'delivered')) {
        for (let ping = 0; ping < 3; ping++) {
          await upsertById(
            trx, 'driver_loc_ping', uuidV5(`driver_loc_ping:${dJobId}:${ping}`),
            {
              driver_id: drvId, deliv_job_id: dJobId,
              lat_dec: Number((shop.lat + 0.001 * (ping + 1)).toFixed(6)),
              lng_dec: Number((shop.lng + 0.001 * (ping + 1)).toFixed(6)),
              ping_utc: seedTimestamp(p.offsetMin + 12 + ping * 2),
            },
          );
        }
      }
    }

    if (p.walkInDiscrepancy) {
      await upsertById(
        trx, 'audit_event', uuidV5(`audit_event:stock-discrepancy:${billId}`),
        {
          actor_user_id: shop.ownerUserId, entity_kind: 'bill_doc', entity_id: billId,
          action_code: 'stock-discrepancy',
          payload_json: JSON.stringify({
            reason: 'Walk-in POS sale recorded with 0 stock; clamped stock_qty at 0',
            billNo,
            invItemId: calc.lines[0].invItemId,
            requestedQty: calc.lines[0].qty,
          }),
          created_utc: createdAt,
        },
      );
    }
  }

  for (const [shopId, seq] of maxSeqByShop.entries()) {
    const curRow = await trx('shop_inv_seq').select('last_seq').where({ shop_id: shopId, fy_code: '2627' }).first();
    const curSeq = curRow ? Number(curRow.last_seq ?? 0) : 0;
    if (curSeq < seq) {
      await trx('shop_inv_seq').where({ shop_id: shopId, fy_code: '2627' }).update({ last_seq: seq });
    }
  }
  for (const [invId, resvTotal] of activeResvByInv.entries()) {
    await trx('shop_inventory').where({ id: invId }).update({ resv_qty: resvTotal });
  }
}
