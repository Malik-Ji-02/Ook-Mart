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
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';

export interface HouseholdListItemDto {
  id: string;
  listId: string;
  catItemId: string | null;
  itemLabel: string;
  sizeLabel: string | null;
  qty: number;
  isChecked: boolean;
}

export interface HouseholdListDto {
  id: string;
  title: string;
  budgetPaise: number;
  updatedUtc: string;
  items: HouseholdListItemDto[];
}

export class HouseholdListService {
  constructor(private readonly db: Knex) {}

  async getUserLists(userId: string): Promise<HouseholdListDto[]> {
    const cleanUid = assertUuid36(userId, 'userId');
    let lists = await this.db('cust_list').where({ user_id: cleanUid }).orderBy('updated_utc', 'desc');

    if (lists.length === 0) {
      const now = new Date();
      const listId = newUuid();
      await this.db('cust_list').insert({
        id: listId,
        user_id: cleanUid,
        title: 'Weekly Kitchen Essentials',
        budget_paise: 800000,
        updated_utc: now,
      });
      lists = await this.db('cust_list').where({ id: listId });
    }

    const listIds = lists.map((l) => mapString(pickCol(l, 'id'), 'id'));
    const allItems =
      listIds.length > 0 ? await this.db('cust_list_item').whereIn('list_id', listIds).orderBy('item_label', 'asc') : [];

    const byList = new Map<string, HouseholdListItemDto[]>();
    for (const it of allItems) {
      const lid = mapString(pickCol(it, 'list_id'), 'list_id');
      const arr = byList.get(lid) ?? [];
      arr.push({
        id: mapString(pickCol(it, 'id'), 'id'),
        listId: lid,
        catItemId: mapOptionalString(pickCol(it, 'cat_item_id')),
        itemLabel: mapString(pickCol(it, 'item_label'), 'item_label'),
        sizeLabel: mapOptionalString(pickCol(it, 'size_label')),
        qty: mapNumber(pickCol(it, 'qty'), 'qty', { isInteger: true }),
        isChecked: mapFlag(pickCol(it, 'is_checked')),
      });
      byList.set(lid, arr);
    }

    return lists.map((l) => {
      const id = mapString(pickCol(l, 'id'), 'id');
      return {
        id,
        title: mapString(pickCol(l, 'title'), 'title'),
        budgetPaise: mapMoney(pickCol(l, 'budget_paise'), 'budget_paise'),
        updatedUtc: parseDbTimestampToUtcIso(pickCol(l, 'updated_utc')),
        items: byList.get(id) ?? [],
      };
    });
  }

  async createList(userId: string, title: string, budgetPaise = 800000): Promise<HouseholdListDto> {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      throw new AuthError(400, 'INVALID_LIST_TITLE', 'List title must be 2–80 characters.');
    }
    if (!Number.isInteger(budgetPaise) || budgetPaise < 0) {
      throw new AuthError(400, 'INVALID_BUDGET', 'Budget must be non-negative integer paise.');
    }
    const id = newUuid();
    const now = new Date();
    await this.db('cust_list').insert({
      id,
      user_id: cleanUid,
      title: cleanTitle,
      budget_paise: budgetPaise,
      updated_utc: now,
    });
    return { id, title: cleanTitle, budgetPaise, updatedUtc: now.toISOString(), items: [] };
  }

  async updateList(userId: string, listId: string, patch: { title?: string; budgetPaise?: number }) {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanListId = assertUuid36(listId, 'listId');
    const existing = await this.db('cust_list').where({ id: cleanListId }).first();
    if (!existing) throw new AuthError(404, 'LIST_NOT_FOUND', 'Shopping list not found.');
    if (mapString(pickCol(existing, 'user_id'), 'user_id') !== cleanUid) {
      throw new AuthError(403, 'LIST_FORBIDDEN', 'Shopping list belongs to another account.');
    }

    const updates: Record<string, unknown> = { updated_utc: new Date() };
    if (typeof patch.title === 'string') {
      const t = patch.title.trim();
      if (t.length < 2 || t.length > 80) throw new AuthError(400, 'INVALID_LIST_TITLE', 'List title must be 2–80 chars.');
      updates.title = t;
    }
    if (typeof patch.budgetPaise === 'number') {
      if (!Number.isInteger(patch.budgetPaise) || patch.budgetPaise < 0) {
        throw new AuthError(400, 'INVALID_BUDGET', 'Budget must be non-negative integer paise.');
      }
      updates.budget_paise = patch.budgetPaise;
    }
    await this.db('cust_list').where({ id: cleanListId }).update(updates);
    return { updated: true };
  }

  async addItem(
    userId: string,
    listId: string,
    input: { itemLabel: string; sizeLabel?: string | null; qty?: number; catItemId?: string | null },
  ): Promise<HouseholdListItemDto> {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanListId = assertUuid36(listId, 'listId');
    const cleanLabel = input.itemLabel.trim();
    if (cleanLabel.length < 2 || cleanLabel.length > 160) {
      throw new AuthError(400, 'INVALID_ITEM_LABEL', 'Item label must be 2–160 characters.');
    }
    const qty = Math.max(1, Math.min(50, Math.round(input.qty || 1)));

    return withTransaction(this.db, async (trx) => {
      const list = await trx('cust_list').where({ id: cleanListId }).first();
      if (!list) throw new AuthError(404, 'LIST_NOT_FOUND', 'Shopping list not found.');
      if (mapString(pickCol(list, 'user_id'), 'user_id') !== cleanUid) {
        throw new AuthError(403, 'LIST_FORBIDDEN', 'Shopping list belongs to another account.');
      }

      const id = newUuid();
      const catItemId = input.catItemId ? assertUuid36(input.catItemId, 'catItemId') : null;
      await trx('cust_list_item').insert({
        id,
        list_id: cleanListId,
        cat_item_id: catItemId,
        item_label: cleanLabel,
        size_label: input.sizeLabel?.trim().slice(0, 40) || null,
        qty,
        is_checked: 0,
      });
      await trx('cust_list').where({ id: cleanListId }).update({ updated_utc: new Date() });

      return {
        id,
        listId: cleanListId,
        catItemId,
        itemLabel: cleanLabel,
        sizeLabel: input.sizeLabel?.trim().slice(0, 40) || null,
        qty,
        isChecked: false,
      };
    });
  }

  async toggleOrDeleteItem(userId: string, itemId: string, mode: 'patch' | 'delete', patch?: { isChecked?: boolean; qty?: number }) {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanItemId = assertUuid36(itemId, 'itemId');

    const row = await this.db('cust_list_item as ci')
      .join('cust_list as cl', 'ci.list_id', 'cl.id')
      .select('ci.*', 'cl.user_id')
      .where('ci.id', cleanItemId)
      .first();
    if (!row) throw new AuthError(404, 'LIST_ITEM_NOT_FOUND', 'Shopping list item not found.');
    if (mapString(pickCol(row, 'user_id'), 'user_id') !== cleanUid) {
      throw new AuthError(403, 'LIST_FORBIDDEN', 'Shopping list item belongs to another account.');
    }

    if (mode === 'delete') {
      await this.db('cust_list_item').where({ id: cleanItemId }).del();
      return { deleted: true };
    }

    const updates: Record<string, unknown> = {};
    if (typeof patch?.isChecked === 'boolean') updates.is_checked = patch.isChecked ? 1 : 0;
    if (typeof patch?.qty === 'number' && Number.isInteger(patch.qty) && patch.qty >= 1 && patch.qty <= 50) {
      updates.qty = patch.qty;
    }
    if (Object.keys(updates).length > 0) {
      await this.db('cust_list_item').where({ id: cleanItemId }).update(updates);
    }
    return { updated: true };
  }
}
