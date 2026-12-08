import type { Knex } from 'knex';
import { SeedCalculator } from './gstCalculator.js';
import { seedTimestamp, uuidV5 } from './prng.js';
import type { SeedEntitiesContext } from './seedTypes.js';
import { upsertById, upsertByWhere } from './upsertHelpers.js';

export async function seedWholesaleOrders(trx: Knex.Transaction, ctx: SeedEntitiesContext): Promise<void> {
  const wsPlans: Array<{
    key: string; buyerIdx: number; wsIdx: number;
    state: 'submitted' | 'accepted' | 'dispatched' | 'delivered';
    inclFlags: boolean[]; offsetMin: number;
  }> = [
    { key: 'wso-1', buyerIdx: 0, wsIdx: 0, state: 'submitted', inclFlags: [true, true], offsetMin: 300 },
    { key: 'wso-2', buyerIdx: 1, wsIdx: 0, state: 'accepted', inclFlags: [false, false], offsetMin: 310 },
    { key: 'wso-3', buyerIdx: 2, wsIdx: 1, state: 'dispatched', inclFlags: [true, false], offsetMin: 320 },
    { key: 'wso-4', buyerIdx: 0, wsIdx: 2, state: 'delivered', inclFlags: [false, true], offsetMin: 330 },
  ];

  for (let i = 0; i < wsPlans.length; i++) {
    const wp = wsPlans[i];
    const buyer = ctx.retailShops[wp.buyerIdx];
    const ws = ctx.wholesaleShops[wp.wsIdx];
    const wsInv = ctx.inventoryByShop.get(ws.id)!;
    const orderNo = `WSO2627/${String(i + 1).padStart(5, '0')}`;

    const calc = SeedCalculator.calculateWholesaleOrder(
      wp.inclFlags.map((incl, idx) => {
        const inv = wsInv[idx];
        return {
          invItemId: inv.id,
          itemTitle: inv.catItem.itemName,
          qty: 3 + idx,
          unitPaise: inv.sellPaise,
          priceInclTax: incl,
          gstBps: inv.catItem.gstBps,
        };
      }),
    );

    const ts = seedTimestamp(wp.offsetMin);
    const wsoId = await upsertByWhere(
      trx, 'ws_order', { order_no: orderNo }, uuidV5(`ws_order:${wp.key}`),
      {
        order_no: orderNo, buyer_shop_id: buyer.id, ws_shop_id: ws.id, ws_state: wp.state,
        subtotal_paise: calc.subtotalPaise, gst_paise: calc.gstPaise, total_paise: calc.totalPaise,
        created_utc: ts, updated_utc: ts,
      },
      { ws_state: wp.state, subtotal_paise: calc.subtotalPaise, gst_paise: calc.gstPaise, total_paise: calc.totalPaise },
    );

    for (let idx = 0; idx < calc.lines.length; idx++) {
      const l = calc.lines[idx];
      await upsertById(
        trx, 'ws_order_line', uuidV5(`ws_order_line:${wsoId}:${idx}`),
        {
          ws_order_id: wsoId, inv_item_id: l.invItemId, item_title: l.itemTitle, qty: l.qty,
          unit_paise: l.unitPaise, price_incl_tax: l.priceInclTax ? 1 : 0, gst_bps: l.gstBps,
          tax_paise: l.taxPaise, line_tot_paise: l.lineTotPaise,
        },
        { tax_paise: l.taxPaise, line_tot_paise: l.lineTotPaise },
      );
    }
  }
}
