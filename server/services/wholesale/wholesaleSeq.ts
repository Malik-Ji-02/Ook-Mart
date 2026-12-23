import type { Knex } from 'knex';
import { mapNumber, newUuid, pickCol } from '../../db/rowMapper.js';
import { computeIstFyCode, formatWholesaleSeqNo } from './wholesaleMoneyEngine.js';

/**
 * Assigns a gapless per-wholesaler per-FY order or tax invoice sequence number using a row lock
 * (`SELECT ... FOR UPDATE`, zero `ON CONFLICT`).
 */
export async function assignNextWholesaleSeq(
  trx: Knex.Transaction,
  params: { wsShopId: string; storeName: string; kind: 'order' | 'invoice'; atDate?: Date },
): Promise<{ docNo: string; docKey: string }> {
  const fyCode = computeIstFyCode(params.atDate ?? new Date());
  const row = await trx('ws_seq_ctr')
    .where({ ws_shop_id: params.wsShopId, fy_code: fyCode, seq_kind: params.kind })
    .forUpdate()
    .first();

  let nextSeq = 1;
  if (!row) {
    await trx('ws_seq_ctr').insert({
      id: newUuid(),
      ws_shop_id: params.wsShopId,
      fy_code: fyCode,
      seq_kind: params.kind,
      last_seq: 1,
    });
  } else {
    nextSeq = mapNumber(pickCol(row, 'last_seq'), 'last_seq', { isInteger: true }) + 1;
    await trx('ws_seq_ctr')
      .where({ id: pickCol(row, 'id') })
      .update({ last_seq: nextSeq });
  }

  const base = params.storeName.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2) || 'WS';
  const prefix = params.kind === 'order' ? `${base}O` : `${base}I`;
  const docNo = formatWholesaleSeqNo(prefix, fyCode, nextSeq);
  return { docNo, docKey: `${params.wsShopId}_${docNo}` };
}
