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

/**
 * Idempotently credits delivered wholesale line quantities (qty * retail_units_per_unit)
 * to the buying retail shop's inventory inside an existing transaction.
 * Existing SKUs keep their retail prices; new SKUs start inactive (needs_price) until priced.
 */
export async function applyWholesaleStockCreditInTrx(
  trx: Knex.Transaction,
  orderId: string,
  actorUserId: string,
): Promise<{ orderId: string; alreadyAdded: boolean; itemsUpdated: number; buyerShopId: string | null }> {
  const cleanId = assertUuid36(orderId, 'orderId');
  const now = new Date();
  const order = await trx('ws_order').where({ id: cleanId }).forUpdate().first();
  if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');

  const buyerShopId = mapOptionalString(pickCol(order, 'buyer_shop_id'));
  const orderKind = mapOptionalString(pickCol(order, 'order_kind')) || 'online';
  if (!buyerShopId || orderKind === 'raw') {
    return { orderId: cleanId, alreadyAdded: true, itemsUpdated: 0, buyerShopId };
  }
  if (mapString(pickCol(order, 'ws_state'), 'ws_state') !== 'delivered') {
    throw new AuthError(409, 'NOT_DELIVERED', 'Only delivered wholesale orders can be added to retail inventory.');
  }
  if (mapFlag(pickCol(order, 'stock_added') ?? 0)) {
    return { orderId: cleanId, alreadyAdded: true, itemsUpdated: 0, buyerShopId };
  }

  const lines = await trx('ws_order_line').where({ ws_order_id: cleanId });
  let itemsUpdated = 0;

  for (const line of lines) {
    const wsInvId = mapString(pickCol(line, 'inv_item_id'), 'inv_item_id');
    const qty = mapNumber(pickCol(line, 'qty'), 'qty', { isInteger: true });
    const wsInvRow = await trx('shop_inventory').where({ id: wsInvId }).first();
    if (!wsInvRow) continue;

    const retailUnitsPerUnit = Math.max(
      1,
      mapNumber(pickCol(wsInvRow, 'retail_units_per_unit') ?? 1, 'retail_units_per_unit', { isInteger: true }),
    );
    const addedUnits = qty * retailUnitsPerUnit;
    const catItemId = mapString(pickCol(wsInvRow, 'cat_item_id'), 'cat_item_id');
    const existingRetail = await trx('shop_inventory')
      .where({ shop_id: buyerShopId, cat_item_id: catItemId })
      .forUpdate()
      .first();

    if (existingRetail) {
      await trx('shop_inventory')
        .where({ id: pickCol(existingRetail, 'id') })
        .update({
          stock_qty: trx.raw('stock_qty + ?', [addedUnits]),
          updated_utc: now,
        });
      itemsUpdated += 1;
    } else {
      const mrpPack = mapMoney(pickCol(wsInvRow, 'mrp_paise'), 'mrp_paise');
      const sellPack = Math.min(mrpPack, mapMoney(pickCol(wsInvRow, 'sell_paise'), 'sell_paise'));
      const mrpUnit = Math.max(100, Math.round(mrpPack / retailUnitsPerUnit));
      const sellUnit = Math.max(100, Math.min(mrpUnit, Math.round(sellPack / retailUnitsPerUnit)));
      await trx('shop_inventory').insert({
        id: newUuid(),
        shop_id: buyerShopId,
        cat_item_id: catItemId,
        mrp_paise: mrpUnit,
        sell_paise: sellUnit,
        stock_qty: addedUnits,
        resv_qty: 0,
        low_thresh: 3,
        hsn_conf: 0,
        is_active: 0,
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
    action_code: 'wholesale.auto_stock',
    payload_json: JSON.stringify({ buyerShopId, itemsUpdated }),
    created_utc: now,
  });

  return { orderId: cleanId, alreadyAdded: false, itemsUpdated, buyerShopId };
}

/**
 * Legacy/manual endpoint wrapper: delegates to idempotent applyWholesaleStockCreditInTrx.
 */
export async function addDeliveredOrderToRetailStockTx(
  db: Knex,
  buyerShopId: string,
  actorUserId: string,
  orderId: string,
) {
  const cleanId = assertUuid36(orderId, 'orderId');
  return withTransaction(db, async (trx) => {
    const order = await trx('ws_order').where({ id: cleanId }).forUpdate().first();
    if (!order) throw new AuthError(404, 'ORDER_NOT_FOUND', 'Wholesale order not found.');
    if (mapOptionalString(pickCol(order, 'buyer_shop_id')) !== buyerShopId) {
      throw new AuthError(403, 'ORDER_FORBIDDEN', 'Wholesale order belongs to another shop.');
    }
    const res = await applyWholesaleStockCreditInTrx(trx, cleanId, actorUserId);
    return { orderId: res.orderId, alreadyAdded: res.alreadyAdded, itemsUpdated: res.itemsUpdated };
  });
}
