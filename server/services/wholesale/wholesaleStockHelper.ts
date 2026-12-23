import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';

/**
 * Idempotently credits delivered wholesale line quantities to the buying retail shop's inventory.
 * Never overwrites existing retail prices (`mrp_paise`, `sell_paise`).
 */
export async function addDeliveredOrderToRetailStockTx(
  db: Knex,
  buyerShopId: string,
  actorUserId: string,
  orderId: string,
) {
  const cleanId = assertUuid36(orderId, 'orderId');
  const now = new Date();

  return withTransaction(db, async (trx) => {
    const order = await trx('ws_order').where({ id: cleanId }).forUpdate().first();
    if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
    if (mapString(pickCol(order, 'buyer_shop_id'), 'buyer_shop_id') !== buyerShopId) {
      throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another shop.');
    }
    if (mapString(pickCol(order, 'ws_state'), 'ws_state') !== 'delivered') {
      throw new AuthError(409, 'NOT_DELIVERED', 'Only delivered wholesale orders can be added to retail inventory.');
    }
    if (mapFlag(pickCol(order, 'stock_added') ?? 0)) {
      return { orderId: cleanId, alreadyAdded: true, itemsUpdated: 0 };
    }

    const lines = await trx('ws_order_line').where({ ws_order_id: cleanId });
    let itemsUpdated = 0;

    for (const line of lines) {
      const wsInvId = mapString(pickCol(line, 'inv_item_id'), 'inv_item_id');
      const qty = mapNumber(pickCol(line, 'qty'), 'qty', { isInteger: true });
      const wsInvRow = await trx('shop_inventory').where({ id: wsInvId }).first();
      if (!wsInvRow) continue;

      const catItemId = mapString(pickCol(wsInvRow, 'cat_item_id'), 'cat_item_id');
      const existingRetail = await trx('shop_inventory')
        .where({ shop_id: buyerShopId, cat_item_id: catItemId })
        .forUpdate()
        .first();

      if (existingRetail) {
        await trx('shop_inventory')
          .where({ id: pickCol(existingRetail, 'id') })
          .update({
            stock_qty: trx.raw('stock_qty + ?', [qty]),
            is_active: 1,
            updated_utc: now,
          });
        itemsUpdated += 1;
      } else {
        const mrp = mapMoney(pickCol(wsInvRow, 'mrp_paise'), 'mrp_paise');
        const sell = Math.min(mrp, mapMoney(pickCol(wsInvRow, 'sell_paise'), 'sell_paise'));
        await trx('shop_inventory').insert({
          id: newUuid(),
          shop_id: buyerShopId,
          cat_item_id: catItemId,
          mrp_paise: mrp,
          sell_paise: sell,
          stock_qty: qty,
          resv_qty: 0,
          low_thresh: 3,
          hsn_conf: 0,
          is_active: 1,
          updated_utc: now,
        });
        itemsUpdated += 1;
      }
    }

    await trx('ws_order').where({ id: cleanId }).update({ stock_added: 1, updated_utc: now });
    await trx('audit_event').insert({
      id: newUuid(),
      actor_user_id: actorUserId,
      entity_kind: 'ws_order',
      entity_id: cleanId,
      action_code: 'wholesale.add_to_stock',
      payload_json: JSON.stringify({ buyerShopId, itemsUpdated }),
      created_utc: now,
    });

    return { orderId: cleanId, alreadyAdded: false, itemsUpdated };
  });
}
