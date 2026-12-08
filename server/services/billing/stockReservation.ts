import type { Knex } from 'knex';
import { mapNumber, mapString, newUuid, pickCol } from '../../db/rowMapper.js';
import type { SseHub } from '../sseHub.js';
import { BillingRuleError } from './moneyEngine.js';

export interface ReservationLine {
  invItemId: string;
  itemTitle: string;
  qty: number;
}

function nowPlusMinutes(minutes: number): Date {
  return new Date(Date.now() + Math.max(1, minutes) * 60 * 1000);
}

/**
 * Reserves stock inside a transaction when a bill enters `payment_pending`.
 * - `customer_cart`: strict stock check (`stock_qty - resv_qty >= qty`), throwing 409 on shortfall.
 * - `walk_in`: never fails; records shortfall as a `stock-discrepancy` audit_event.
 */
export async function reserveStockForBill(
  trx: Knex.Transaction,
  params: {
    billId: string;
    shopId: string;
    originKind: 'customer_cart' | 'walk_in';
    actorUserId: string;
    lines: ReservationLine[];
    ttlMin: number;
    sseHub?: SseHub;
  },
): Promise<{ expiresUtc: string }> {
  const expiresAt = nowPlusMinutes(params.ttlMin);
  const now = new Date();
  const sorted = [...params.lines].sort((a, b) => a.invItemId.localeCompare(b.invItemId));

  // Clear any prior expired/released reservation rows on the same (bill_id, inv_item_id) first?
  // Note: uq_sresv_line is unique on (bill_id, inv_item_id), so reuse existing row if present (no ON CONFLICT).
  for (const line of sorted) {
    const inv = await trx('shop_inventory').where({ id: line.invItemId }).forUpdate().first();
    if (!inv) {
      throw new BillingRuleError(404, 'INV_ITEM_NOT_FOUND', `Inventory item ${line.invItemId} missing.`);
    }
    const stockQty = mapNumber(pickCol(inv, 'stock_qty'), 'stock_qty', { isInteger: true });
    const resvQty = mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true });
    const avail = stockQty - resvQty;

    if (params.originKind === 'customer_cart' && avail < line.qty) {
      throw new BillingRuleError(
        409,
        'INSUFFICIENT_STOCK',
        `Only ${Math.max(0, avail)} left for "${line.itemTitle}" (requested ${line.qty}).`,
      );
    }

    const existingResv = await trx('stock_resv')
      .where({ bill_id: params.billId, inv_item_id: line.invItemId })
      .first();

    let deltaResv = line.qty;
    if (existingResv) {
      const prevState = mapString(pickCol(existingResv, 'resv_state'), 'resv_state');
      const prevQty = mapNumber(pickCol(existingResv, 'resv_qty'), 'resv_qty', { isInteger: true });
      deltaResv = prevState === 'active' ? line.qty - prevQty : line.qty;
      await trx('stock_resv')
        .where({ id: pickCol(existingResv, 'id') })
        .update({ resv_qty: line.qty, resv_state: 'active', expires_utc: expiresAt });
    } else {
      await trx('stock_resv').insert({
        id: newUuid(),
        bill_id: params.billId,
        inv_item_id: line.invItemId,
        resv_qty: line.qty,
        resv_state: 'active',
        expires_utc: expiresAt,
        created_utc: now,
      });
    }

    if (deltaResv !== 0) {
      const nextResv = Math.max(0, resvQty + deltaResv);
      await trx('shop_inventory')
        .where({ id: line.invItemId })
        .update({ resv_qty: nextResv, updated_utc: now });
    }

    if (params.originKind === 'walk_in' && avail < line.qty) {
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'shop_inventory',
        entity_id: line.invItemId,
        action_code: 'stock-discrepancy',
        payload_json: JSON.stringify({
          billId: params.billId,
          phase: 'reserve',
          requestedQty: line.qty,
          availableQty: avail,
        }),
        created_utc: now,
      });
    }

    params.sseHub?.emitToShop(params.shopId, 'inv:updated', {
      shopId: params.shopId,
      invItemId: line.invItemId,
    });
    params.sseHub?.emitPublicRetail('inventory.updated', {
      shopId: params.shopId,
      invItemId: line.invItemId,
    });
  }

  return { expiresUtc: expiresAt.toISOString() };
}

/**
 * Releases active reservations on a bill (`released` on cancel or `expired` on timeout), idempotently.
 */
export async function releaseBillReservations(
  trx: Knex.Transaction,
  billId: string,
  shopId: string,
  nextState: 'released' | 'expired',
  sseHub?: SseHub,
): Promise<number> {
  const activeRows = await trx('stock_resv')
    .where({ bill_id: billId, resv_state: 'active' })
    .orderBy('inv_item_id', 'asc');
  const now = new Date();
  let releasedCount = 0;

  for (const r of activeRows) {
    const resvId = mapString(pickCol(r, 'id'), 'id');
    const invItemId = mapString(pickCol(r, 'inv_item_id'), 'inv_item_id');
    const qty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });

    // Conditional transition prevents double-decrement under concurrent sweep + cancel
    const updated = await trx('stock_resv')
      .where({ id: resvId, resv_state: 'active' })
      .update({ resv_state: nextState });
    if (updated === 0) continue;

    releasedCount += 1;
    const inv = await trx('shop_inventory').where({ id: invItemId }).forUpdate().first();
    if (inv) {
      const curResv = mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true });
      await trx('shop_inventory')
        .where({ id: invItemId })
        .update({ resv_qty: Math.max(0, curResv - qty), updated_utc: now });
    }
    sseHub?.emitToShop(shopId, 'inv:updated', { shopId, invItemId });
    sseHub?.emitPublicRetail('inventory.updated', { shopId, invItemId });
  }

  return releasedCount;
}

/**
 * Commits reservations and decrements `stock_qty` when moving a bill to `paid`.
 * Strict for customer carts; clamps to 0 with `stock-discrepancy` audit for walk-in bills.
 */
export async function commitAndDecrementAtPaid(
  trx: Knex.Transaction,
  params: {
    billId: string;
    shopId: string;
    originKind: 'customer_cart' | 'walk_in';
    actorUserId: string;
    lines: ReservationLine[];
    sseHub?: SseHub;
  },
): Promise<void> {
  const now = new Date();
  const sorted = [...params.lines].sort((a, b) => a.invItemId.localeCompare(b.invItemId));

  for (const line of sorted) {
    const inv = await trx('shop_inventory').where({ id: line.invItemId }).forUpdate().first();
    if (!inv) {
      throw new BillingRuleError(404, 'INV_ITEM_NOT_FOUND', `Inventory item ${line.invItemId} missing.`);
    }
    const stockQty = mapNumber(pickCol(inv, 'stock_qty'), 'stock_qty', { isInteger: true });
    const resvQty = mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true });

    const resvRow = await trx('stock_resv')
      .where({ bill_id: params.billId, inv_item_id: line.invItemId, resv_state: 'active' })
      .first();

    let resvReleaseQty = 0;
    if (resvRow) {
      const updatedResv = await trx('stock_resv')
        .where({ id: pickCol(resvRow, 'id'), resv_state: 'active' })
        .update({ resv_state: 'committed' });
      if (updatedResv > 0) {
        resvReleaseQty = mapNumber(pickCol(resvRow, 'resv_qty'), 'resv_qty', { isInteger: true });
      }
    }

    const nextResv = Math.max(0, resvQty - resvReleaseQty);
    if (params.originKind === 'customer_cart') {
      // Also guard against unreserved shortfall or concurrent cash decrement
      const updated = await trx('shop_inventory')
        .where({ id: line.invItemId })
        .andWhere('stock_qty', '>=', line.qty)
        .update({
          stock_qty: stockQty - line.qty,
          resv_qty: nextResv,
          updated_utc: now,
        });
      if (updated === 0) {
        throw new BillingRuleError(
          409,
          'INSUFFICIENT_STOCK',
          `Stock depleted for "${line.itemTitle}" (requested ${line.qty}, have ${stockQty}).`,
        );
      }
    } else {
      const nextStock = Math.max(0, stockQty - line.qty);
      await trx('shop_inventory').where({ id: line.invItemId }).update({
        stock_qty: nextStock,
        resv_qty: nextResv,
        updated_utc: now,
      });
      if (stockQty < line.qty) {
        await trx('audit_event').insert({
          id: newUuid(),
          actor_user_id: params.actorUserId,
          entity_kind: 'shop_inventory',
          entity_id: line.invItemId,
          action_code: 'stock-discrepancy',
          payload_json: JSON.stringify({
            billId: params.billId,
            phase: 'paid_commit',
            requestedQty: line.qty,
            stockBefore: stockQty,
            clampedTo: 0,
          }),
          created_utc: now,
        });
      }
    }

    params.sseHub?.emitToShop(params.shopId, 'inv:updated', {
      shopId: params.shopId,
      invItemId: line.invItemId,
    });
    params.sseHub?.emitPublicRetail('inventory.updated', {
      shopId: params.shopId,
      invItemId: line.invItemId,
    });
  }
}

/**
 * Idempotent sweeper expiring overdue active stock reservations and reverting `payment_pending` bills -> `verified`.
 */
export async function sweepExpiredReservations(db: Knex, sseHub?: SseHub): Promise<number> {
  const now = new Date();
  const dueBills = await db('stock_resv')
    .select('bill_id')
    .where({ resv_state: 'active' })
    .andWhere('expires_utc', '<=', now)
    .groupBy('bill_id')
    .limit(50);

  let expiredBills = 0;
  for (const row of dueBills) {
    const billId = mapString(pickCol(row, 'bill_id'), 'bill_id');
    const changed = await db.transaction(async (trx) => {
      const bill = await trx('bill_doc').where({ id: billId }).forUpdate().first();
      if (!bill) return false;
      const shopId = mapString(pickCol(bill, 'shop_id'), 'shop_id');
      const custUserId = pickCol<string | null>(bill, 'cust_user_id');
      const curState = mapString(pickCol(bill, 'bill_state'), 'bill_state');

      const rel = await releaseBillReservations(trx, billId, shopId, 'expired', sseHub);
      if (rel === 0 && curState !== 'payment_pending') return false;

      if (curState === 'payment_pending') {
        await trx('bill_doc')
          .where({ id: billId, bill_state: 'payment_pending' })
          .update({ bill_state: 'verified' });
        await trx('bill_payment')
          .where({ bill_id: billId, pay_state: 'pending' })
          .update({ pay_state: 'expired' });
        await trx('audit_event').insert({
          id: newUuid(),
          actor_user_id: null,
          entity_kind: 'bill_doc',
          entity_id: billId,
          action_code: 'bill.payment_qr_expired',
          payload_json: JSON.stringify({ releasedLines: rel }),
          created_utc: now,
        });
        sseHub?.emitToShop(shopId, 'bill:updated', { billId, billState: 'verified' });
        if (custUserId) sseHub?.emitToUser(custUserId, 'bill:updated', { billId, billState: 'verified' });
      }
      return true;
    });
    if (changed) expiredBills += 1;
  }

  return expiredBills;
}

export function startReservationSweeper(db: Knex, sseHub?: SseHub, intervalMs = 30_000): () => void {
  const timer = setInterval(() => {
    void sweepExpiredReservations(db, sseHub).catch(() => {});
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
