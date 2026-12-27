import type { Knex } from 'knex';
import {
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import type { WholesaleOrderState } from './wholesaleStateMachine.js';

export async function attachLinesToWholesaleOrders(
  db: Knex,
  orders: Array<Record<string, unknown>>,
) {
  const orderIds = orders.map((o) => mapString(pickCol(o, 'id'), 'id'));
  const allLines = orderIds.length > 0 ? await db('ws_order_line').whereIn('ws_order_id', orderIds) : [];
  const linesByOrder = new Map<string, Array<Record<string, unknown>>>();

  for (const l of allLines) {
    const oid = mapString(pickCol(l, 'ws_order_id'), 'ws_order_id');
    const arr = linesByOrder.get(oid) ?? [];
    arr.push({
      id: mapString(pickCol(l, 'id'), 'id'),
      invItemId: mapString(pickCol(l, 'inv_item_id'), 'inv_item_id'),
      itemTitle: mapString(pickCol(l, 'item_title'), 'item_title'),
      qty: mapNumber(pickCol(l, 'qty'), 'qty', { isInteger: true }),
      unitPaise: mapMoney(pickCol(l, 'unit_paise'), 'unit_paise'),
      priceInclTax: mapFlag(pickCol(l, 'price_incl_tax')),
      gstBps: mapNumber(pickCol(l, 'gst_bps'), 'gst_bps', { isInteger: true }),
      taxPaise: mapMoney(pickCol(l, 'tax_paise'), 'tax_paise'),
      lineTotPaise: mapMoney(pickCol(l, 'line_tot_paise'), 'line_tot_paise'),
    });
    linesByOrder.set(oid, arr);
  }

  return orders.map((o) => {
    const id = mapString(pickCol(o, 'id'), 'id');
    return {
      id,
      orderNo: mapString(pickCol(o, 'order_no'), 'order_no'),
      invNo: mapOptionalString(pickCol(o, 'inv_no')),
      buyerShopId: mapOptionalString(pickCol(o, 'buyer_shop_id')),
      wsShopId: mapString(pickCol(o, 'ws_shop_id'), 'ws_shop_id'),
      wsName: mapOptionalString(pickCol(o, 'ws_name')) || undefined,
      wsGstin: mapOptionalString(pickCol(o, 'ws_gstin')) || undefined,
      buyerName: mapOptionalString(pickCol(o, 'buyer_name')) || mapOptionalString(pickCol(o, 'raw_buyer_name')) || undefined,
      buyerGstin: mapOptionalString(pickCol(o, 'buyer_gstin')),
      wsState: mapString(pickCol(o, 'ws_state'), 'ws_state') as WholesaleOrderState,
      fulfillMode: (mapOptionalString(pickCol(o, 'fulfill_mode')) || 'delivery') as 'delivery' | 'pickup',
      orderKind: (mapOptionalString(pickCol(o, 'order_kind')) || 'online') as 'online' | 'counter' | 'raw',
      payState: mapOptionalString(pickCol(o, 'pay_state')) || 'unpaid',
      payTerms: mapOptionalString(pickCol(o, 'pay_terms')),
      paidUtc: mapOptionalUtcIso(pickCol(o, 'paid_utc')),
      rejectReason: mapOptionalString(pickCol(o, 'reject_reason')),
      stockAdded: mapFlag(pickCol(o, 'stock_added') ?? 0),
      subtotalPaise: mapMoney(pickCol(o, 'subtotal_paise'), 'subtotal_paise'),
      taxablePaise: mapMoney(pickCol(o, 'taxable_paise') ?? 0, 'taxable_paise'),
      cgstPaise: mapMoney(pickCol(o, 'cgst_paise') ?? 0, 'cgst_paise'),
      sgstPaise: mapMoney(pickCol(o, 'sgst_paise') ?? 0, 'sgst_paise'),
      igstPaise: mapMoney(pickCol(o, 'igst_paise') ?? 0, 'igst_paise'),
      gstPaise: mapMoney(pickCol(o, 'gst_paise'), 'gst_paise'),
      totalPaise: mapMoney(pickCol(o, 'total_paise'), 'total_paise'),
      createdUtc: parseDbTimestampToUtcIso(pickCol(o, 'created_utc')),
      lines: linesByOrder.get(id) ?? [],
    };
  });
}
