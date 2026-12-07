import type { Knex } from 'knex';
import {
  bigText,
  bps,
  checkConstraint,
  fkRef,
  flag,
  id,
  intCol,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('ws_order', (t) => {
    id(t, 'wso', 'id', { primary: true });
    str(t, 'order_no', 16);
    id(t, 'wso', 'buyer_shop_id');
    id(t, 'wso', 'ws_shop_id');
    str(t, 'ws_state', 20);
    money(t, 'subtotal_paise', { defaultZero: true });
    money(t, 'gst_paise', { defaultZero: true });
    money(t, 'total_paise', { defaultZero: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'buyer_shop_id', 'shop_store', 'id', 'fk_wso_buyer');
    fkRef(t, 'ws_shop_id', 'shop_store', 'id', 'fk_wso_ws');
    checkConstraint(
      t,
      'ck_wso_state',
      "ws_state IN ('submitted', 'accepted', 'dispatched', 'delivered', 'cancelled')",
    );
    t.unique(['order_no'], { indexName: 'uq_wso_no' });
    t.index(['ws_shop_id', 'ws_state'], 'ix_wso_ws');
    t.index(['buyer_shop_id', 'created_utc'], 'ix_wso_buyer');
  });

  await knex.schema.createTable('ws_order_line', (t) => {
    id(t, 'wsl', 'id', { primary: true });
    id(t, 'wsl', 'ws_order_id');
    id(t, 'wsl', 'inv_item_id');
    str(t, 'item_title', 160);
    intCol(t, 'qty');
    money(t, 'unit_paise');
    flag(t, 'wsl', 'price_incl_tax', true);
    bps(t, 'gst_bps', { defaultZero: true });
    money(t, 'tax_paise', { defaultZero: true });
    money(t, 'line_tot_paise', { defaultZero: true });
    fkRef(t, 'ws_order_id', 'ws_order', 'id', 'fk_wsl_order');
    fkRef(t, 'inv_item_id', 'shop_inventory', 'id', 'fk_wsl_inv');
    checkConstraint(t, 'ck_ws_qty', 'qty > 0');
    t.index(['ws_order_id'], 'ix_wsl_order');
    t.index(['inv_item_id'], 'ix_wsl_inv');
  });

  await knex.schema.createTable('audit_event', (t) => {
    id(t, 'aud', 'id', { primary: true });
    id(t, 'aud', 'actor_user_id', { nullable: true });
    str(t, 'entity_kind', 32);
    id(t, 'aud', 'entity_id');
    str(t, 'action_code', 40);
    bigText(t, 'payload_json', { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'actor_user_id', 'app_user', 'id', 'fk_aud_actor');
    t.index(['entity_kind', 'entity_id', 'created_utc'], 'ix_audit_ent');
    t.index(['actor_user_id'], 'ix_audit_actor');
    t.index(['entity_id'], 'ix_audit_eid');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('audit_event');
  await knex.schema.dropTableIfExists('ws_order_line');
  await knex.schema.dropTableIfExists('ws_order');
}
