import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapNumber,
  mapOptionalNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { AuthError } from './authService.js';
import type { SseHub } from './sseHub.js';

export interface ServiceCategoryDto {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  iconName: string;
  sortOrder: number;
}

export interface ShopServiceDto {
  id: string;
  shopId: string;
  shopName?: string;
  cityCode?: string;
  catId: string;
  catNameEn?: string;
  catNameHi?: string;
  title: string;
  descrText: string | null;
  pricePaise: number | null;
  priceUnit: string | null;
  isActive: boolean;
}

export interface ServiceRequestDto {
  id: string;
  shopId: string;
  shopName?: string;
  custUserId: string;
  serviceId: string | null;
  serviceTitle?: string | null;
  catId: string;
  catNameEn?: string;
  catNameHi?: string;
  reqState: 'requested' | 'accepted' | 'completed' | 'cancelled';
  noteText: string | null;
  prefSlot: string | null;
  addrLine: string | null;
  custPhone: string | null;
  shopNote: string | null;
  createdUtc: string;
  updatedUtc: string;
}

const VALID_TRANSITIONS: Record<string, string[]> = {
  requested: ['accepted', 'cancelled'],
  accepted: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

function mapCategory(raw: unknown): ServiceCategoryDto {
  const r = raw as Record<string, unknown>;
  return {
    id: mapString(pickCol(r, 'id'), 'id'),
    slug: mapString(pickCol(r, 'slug'), 'slug'),
    nameEn: mapString(pickCol(r, 'name_en'), 'name_en'),
    nameHi: mapString(pickCol(r, 'name_hi'), 'name_hi'),
    iconName: mapString(pickCol(r, 'icon_name'), 'icon_name'),
    sortOrder: mapNumber(pickCol(r, 'sort_order'), 'sort_order', { isInteger: true }),
  };
}

export class ShopServicesService {
  constructor(private readonly db: Knex, private readonly sseHub?: SseHub) {}

  async listCategories(): Promise<ServiceCategoryDto[]> {
    const rows = await this.db('service_category')
      .where({ is_active: 1 })
      .orderBy('sort_order', 'asc');
    return rows.map(mapCategory);
  }

  async listPublicServices(filters: { catId?: string; q?: string }): Promise<ShopServiceDto[]> {
    const rows = await this.db('shop_service as s')
      .join('shop_store as sh', 'sh.id', 's.shop_id')
      .join('service_category as c', 'c.id', 's.cat_id')
      .select(
        's.id',
        's.shop_id',
        's.cat_id',
        's.title',
        's.descr_text',
        's.price_paise',
        's.price_unit',
        's.is_active',
        'sh.store_name',
        'sh.city_code',
        'c.name_en as cat_name_en',
        'c.name_hi as cat_name_hi',
      )
      .where('s.is_active', 1)
      .where('sh.store_kind', 'retail')
      .where('sh.verify_state', 'verified')
      .where('sh.is_susp', 0)
      .where('sh.offers_services', 1)
      .orderBy('s.created_utc', 'desc');

    const q = (filters.q || '').trim().toLowerCase();
    return rows
      .map((raw) => {
        const r = raw as Record<string, unknown>;
        return {
          id: mapString(pickCol(r, 'id'), 'id'),
          shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
          shopName: mapString(pickCol(r, 'store_name'), 'store_name'),
          cityCode: mapOptionalString(pickCol(r, 'city_code')) || 'Panipat',
          catId: mapString(pickCol(r, 'cat_id'), 'cat_id'),
          catNameEn: mapString(pickCol(r, 'cat_name_en'), 'cat_name_en'),
          catNameHi: mapString(pickCol(r, 'cat_name_hi'), 'cat_name_hi'),
          title: mapString(pickCol(r, 'title'), 'title'),
          descrText: mapOptionalString(pickCol(r, 'descr_text')),
          pricePaise: mapOptionalNumber(pickCol(r, 'price_paise'), 'price_paise', true),
          priceUnit: mapOptionalString(pickCol(r, 'price_unit')),
          isActive: mapFlag(pickCol(r, 'is_active')),
        };
      })
      .filter((it) => {
        if (filters.catId && it.catId !== filters.catId) return false;
        if (q && !it.title.toLowerCase().includes(q) && !(it.descrText || '').toLowerCase().includes(q) && !(it.shopName || '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      });
  }

  async getShopServicesProfile(shopId: string): Promise<{
    sellsProducts: boolean;
    offersServices: boolean;
    professionCatIds: string[];
    services: ShopServiceDto[];
  }> {
    const shopRow = await this.db('shop_store')
      .select('sells_products', 'offers_services')
      .where({ id: shopId })
      .first();
    if (!shopRow) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');

    const [profRows, svcRows] = await Promise.all([
      this.db('shop_profession').where({ shop_id: shopId, is_active: 1 }).select('cat_id'),
      this.db('shop_service as s')
        .join('service_category as c', 'c.id', 's.cat_id')
        .select('s.*', 'c.name_en as cat_name_en', 'c.name_hi as cat_name_hi')
        .where('s.shop_id', shopId)
        .orderBy('s.created_utc', 'desc'),
    ]);

    const sr = shopRow as Record<string, unknown>;
    return {
      sellsProducts: mapFlag(pickCol(sr, 'sells_products')),
      offersServices: mapFlag(pickCol(sr, 'offers_services')),
      professionCatIds: profRows.map((p) => mapString(pickCol(p as Record<string, unknown>, 'cat_id'), 'cat_id')),
      services: svcRows.map((raw) => {
        const r = raw as Record<string, unknown>;
        return {
          id: mapString(pickCol(r, 'id'), 'id'),
          shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
          catId: mapString(pickCol(r, 'cat_id'), 'cat_id'),
          catNameEn: mapString(pickCol(r, 'cat_name_en'), 'cat_name_en'),
          catNameHi: mapString(pickCol(r, 'cat_name_hi'), 'cat_name_hi'),
          title: mapString(pickCol(r, 'title'), 'title'),
          descrText: mapOptionalString(pickCol(r, 'descr_text')),
          pricePaise: mapOptionalNumber(pickCol(r, 'price_paise'), 'price_paise', true),
          priceUnit: mapOptionalString(pickCol(r, 'price_unit')),
          isActive: mapFlag(pickCol(r, 'is_active')),
        };
      }),
    };
  }

  async updateShopServiceSettings(
    shopId: string,
    actorUserId: string,
    input: { sellsProducts?: boolean; offersServices?: boolean; professionCatIds?: string[] },
  ) {
    return withTransaction(this.db, async (trx) => {
      const updates: Record<string, unknown> = {};
      if (input.sellsProducts !== undefined) updates.sells_products = input.sellsProducts ? 1 : 0;
      if (input.offersServices !== undefined) updates.offers_services = input.offersServices ? 1 : 0;
      if (Object.keys(updates).length > 0) {
        await trx('shop_store').where({ id: shopId }).update(updates);
      }
      if (input.professionCatIds) {
        const cleanIds = input.professionCatIds.filter((c) => typeof c === 'string' && c.length === 36);
        await trx('shop_profession').where({ shop_id: shopId }).update({ is_active: 0 });
        for (const catId of cleanIds) {
          assertUuid36(catId, 'catId');
          const existing = await trx('shop_profession').where({ shop_id: shopId, cat_id: catId }).first();
          if (existing) {
            await trx('shop_profession').where({ shop_id: shopId, cat_id: catId }).update({ is_active: 1 });
          } else {
            await trx('shop_profession').insert({
              id: newUuid(),
              shop_id: shopId,
              cat_id: catId,
              is_active: 1,
              created_utc: new Date(),
            });
          }
        }
      }
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_store',
        entity_id: shopId,
        action_code: 'shop.service_settings_updated',
        payload_json: JSON.stringify(input),
        created_utc: new Date(),
      });
    });
    this.sseHub?.emitPublicRetail('services.updated', { shopId });
  }

  async createShopService(
    shopId: string,
    input: { catId: string; title: string; descrText?: string | null; pricePaise?: number | null; priceUnit?: string | null },
  ): Promise<ShopServiceDto> {
    assertUuid36(input.catId, 'catId');
    const title = input.title.trim();
    if (!title || title.length < 2) throw new AuthError(400, 'INVALID_TITLE', 'Service title is required.');
    const cat = await this.db('service_category').where({ id: input.catId, is_active: 1 }).first();
    if (!cat) throw new AuthError(404, 'CATEGORY_NOT_FOUND', 'Service category not found.');

    const id = newUuid();
    await this.db('shop_service').insert({
      id,
      shop_id: shopId,
      cat_id: input.catId,
      title: title.slice(0, 160),
      descr_text: input.descrText?.trim() || null,
      price_paise: input.pricePaise !== undefined && input.pricePaise !== null ? Math.max(0, Math.trunc(input.pricePaise)) : null,
      price_unit: input.priceUnit?.trim().slice(0, 40) || null,
      is_active: 1,
      created_utc: new Date(),
    });
    const prof = await this.getShopServicesProfile(shopId);
    this.sseHub?.emitPublicRetail('services.updated', { shopId });
    return prof.services.find((s) => s.id === id)!;
  }

  async updateShopService(
    shopId: string,
    serviceId: string,
    input: { title?: string; descrText?: string | null; pricePaise?: number | null; priceUnit?: string | null; isActive?: boolean },
  ): Promise<ShopServiceDto> {
    assertUuid36(serviceId, 'serviceId');
    const existing = await this.db('shop_service').where({ id: serviceId, shop_id: shopId }).first();
    if (!existing) throw new AuthError(404, 'SERVICE_NOT_FOUND', 'Service not found for this shop.');
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title.trim().slice(0, 160);
    if (input.descrText !== undefined) patch.descr_text = input.descrText?.trim() || null;
    if (input.pricePaise !== undefined) patch.price_paise = input.pricePaise === null ? null : Math.max(0, Math.trunc(input.pricePaise));
    if (input.priceUnit !== undefined) patch.price_unit = input.priceUnit?.trim().slice(0, 40) || null;
    if (input.isActive !== undefined) patch.is_active = input.isActive ? 1 : 0;
    if (Object.keys(patch).length > 0) {
      await this.db('shop_service').where({ id: serviceId, shop_id: shopId }).update(patch);
    }
    const prof = await this.getShopServicesProfile(shopId);
    return prof.services.find((s) => s.id === serviceId)!;
  }

  async createServiceRequest(
    custUserId: string,
    input: { shopId: string; catId: string; serviceId?: string | null; noteText?: string | null; prefSlot?: string | null; addrLine?: string | null },
  ): Promise<ServiceRequestDto> {
    assertUuid36(input.shopId, 'shopId');
    assertUuid36(input.catId, 'catId');
    const shop = await this.db('shop_store')
      .where({ id: input.shopId, store_kind: 'retail', verify_state: 'verified', is_susp: 0, offers_services: 1 })
      .first();
    if (!shop) throw new AuthError(404, 'SHOP_UNAVAILABLE', 'This shop is not accepting service requests.');

    const userRow = await this.db('app_user').where({ id: custUserId }).select('phone_e164').first();
    const custPhone = userRow ? mapOptionalString(pickCol(userRow as Record<string, unknown>, 'phone_e164')) : null;
    const id = newUuid();
    const now = new Date();
    await this.db('service_request').insert({
      id,
      shop_id: input.shopId,
      cust_user_id: custUserId,
      service_id: input.serviceId ? (assertUuid36(input.serviceId, 'serviceId'), input.serviceId) : null,
      cat_id: input.catId,
      req_state: 'requested',
      note_text: input.noteText?.trim() || null,
      pref_slot: input.prefSlot?.trim().slice(0, 80) || null,
      addr_line: input.addrLine?.trim().slice(0, 240) || null,
      cust_phone: custPhone,
      shop_note: null,
      created_utc: now,
      updated_utc: now,
    });
    const list = await this.listCustomerRequests(custUserId);
    const created = list.find((r) => r.id === id)!;
    this.sseHub?.emitPublicRetail('service_request.updated', { reqId: id, shopId: input.shopId, reqState: 'requested' });
    return created;
  }

  async listCustomerRequests(custUserId: string): Promise<ServiceRequestDto[]> {
    const rows = await this.db('service_request as r')
      .join('shop_store as sh', 'sh.id', 'r.shop_id')
      .join('service_category as c', 'c.id', 'r.cat_id')
      .leftJoin('shop_service as s', 's.id', 'r.service_id')
      .select('r.*', 'sh.store_name', 'c.name_en as cat_name_en', 'c.name_hi as cat_name_hi', 's.title as service_title')
      .where('r.cust_user_id', custUserId)
      .orderBy('r.created_utc', 'desc');
    return rows.map((raw) => this.mapReq(raw));
  }

  async listShopRequests(shopId: string): Promise<ServiceRequestDto[]> {
    const rows = await this.db('service_request as r')
      .join('shop_store as sh', 'sh.id', 'r.shop_id')
      .join('service_category as c', 'c.id', 'r.cat_id')
      .leftJoin('shop_service as s', 's.id', 'r.service_id')
      .select('r.*', 'sh.store_name', 'c.name_en as cat_name_en', 'c.name_hi as cat_name_hi', 's.title as service_title')
      .where('r.shop_id', shopId)
      .orderBy('r.created_utc', 'desc');
    return rows.map((raw) => this.mapReq(raw));
  }

  async transitionRequest(params: {
    reqId: string;
    actorRole: 'customer' | 'shopkeeper';
    actorUserId: string;
    ownedShopId?: string;
    toState: 'accepted' | 'completed' | 'cancelled';
    shopNote?: string | null;
  }): Promise<ServiceRequestDto> {
    assertUuid36(params.reqId, 'reqId');
    const row = await this.db('service_request').where({ id: params.reqId }).first();
    if (!row) throw new AuthError(404, 'REQUEST_NOT_FOUND', 'Service request not found.');
    const r = row as Record<string, unknown>;
    const shopId = mapString(pickCol(r, 'shop_id'), 'shop_id');
    const custUserId = mapString(pickCol(r, 'cust_user_id'), 'cust_user_id');
    const curState = mapString(pickCol(r, 'req_state'), 'req_state');

    if (params.actorRole === 'customer') {
      if (custUserId !== params.actorUserId) throw new AuthError(403, 'FORBIDDEN', 'Not your service request.');
      if (params.toState !== 'cancelled' || curState !== 'requested') {
        throw new AuthError(409, 'INVALID_TRANSITION', 'Customers can only cancel requested bookings.');
      }
    } else {
      if (shopId !== params.ownedShopId) throw new AuthError(403, 'FORBIDDEN', 'Not your shop service request.');
      if (!VALID_TRANSITIONS[curState]?.includes(params.toState)) {
        throw new AuthError(409, 'INVALID_TRANSITION', `Cannot move from ${curState} to ${params.toState}.`);
      }
    }

    await this.db('service_request').where({ id: params.reqId }).update({
      req_state: params.toState,
      shop_note: params.shopNote !== undefined ? params.shopNote?.trim().slice(0, 240) || null : pickCol(r, 'shop_note'),
      updated_utc: new Date(),
    });

    const list = params.actorRole === 'customer'
      ? await this.listCustomerRequests(custUserId)
      : await this.listShopRequests(shopId);
    this.sseHub?.emitPublicRetail('service_request.updated', { reqId: params.reqId, shopId, reqState: params.toState });
    return list.find((it) => it.id === params.reqId)!;
  }

  private mapReq(raw: unknown): ServiceRequestDto {
    const r = raw as Record<string, unknown>;
    return {
      id: mapString(pickCol(r, 'id'), 'id'),
      shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
      shopName: mapOptionalString(pickCol(r, 'store_name')) || undefined,
      custUserId: mapString(pickCol(r, 'cust_user_id'), 'cust_user_id'),
      serviceId: mapOptionalString(pickCol(r, 'service_id')),
      serviceTitle: mapOptionalString(pickCol(r, 'service_title')),
      catId: mapString(pickCol(r, 'cat_id'), 'cat_id'),
      catNameEn: mapOptionalString(pickCol(r, 'cat_name_en')) || undefined,
      catNameHi: mapOptionalString(pickCol(r, 'cat_name_hi')) || undefined,
      reqState: mapString(pickCol(r, 'req_state'), 'req_state') as ServiceRequestDto['reqState'],
      noteText: mapOptionalString(pickCol(r, 'note_text')),
      prefSlot: mapOptionalString(pickCol(r, 'pref_slot')),
      addrLine: mapOptionalString(pickCol(r, 'addr_line')),
      custPhone: mapOptionalString(pickCol(r, 'cust_phone')),
      shopNote: mapOptionalString(pickCol(r, 'shop_note')),
      createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      updatedUtc: parseDbTimestampToUtcIso(pickCol(r, 'updated_utc')),
    };
  }
}
