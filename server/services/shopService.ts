import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import type { ShopStoreRecord } from '../repositories/interfaces.js';
import { ShopRepo } from '../repositories/ShopRepo.js';
import { AuthError } from './authService.js';
import { resolveProductImageUrls } from './productMediaService.js';
import { computeShopEligibility } from './shopEligibility.js';
import { validateUpiVpa } from './billing/moneyEngine.js';
import { TIER_ORDER, type TierCode, type TierConfigInput } from './suggestionProvider.js';

export interface PublicServiceAreaConfig {
  cityCode: string;
  cityName: string;
  stateName: string;
  centerLat: number;
  centerLng: number;
  maxRadiusKm: number;
}

export function readServiceAreaConfig(env: NodeJS.ProcessEnv = process.env): PublicServiceAreaConfig {
  return {
    cityCode: (env.SERVICE_CITY_CODE || 'panipat_in').trim(),
    cityName: (env.SERVICE_CITY_NAME || 'Panipat').trim(),
    stateName: (env.SERVICE_STATE_NAME || 'Haryana').trim(),
    centerLat: Number(env.SERVICE_CENTER_LAT) || 29.3885,
    centerLng: Number(env.SERVICE_CENTER_LNG) || 76.9652,
    maxRadiusKm: Number(env.SERVICE_MAX_RADIUS_KM) || 25,
  };
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  return Math.round(6371 * c * 10) / 10;
}

const SHOP_VISUAL_PRESETS = [
  { img: 'photo-1542838132-92c53300491e', tag: 'Fresh groceries, dairy & daily staples', badge: 'VERIFIED KIRANA', color: 'green', rating: 4.9 },
  { img: 'photo-1578916171728-46686eac8d58', tag: 'Own delivery · Fresh provisions', badge: 'EXPRESS OWN FLEET', color: 'amber', rating: 4.8 },
  { img: 'photo-1604719312566-8912e9227c6a', tag: 'Local neighbourhood convenience store', badge: 'NO-GST LOCAL', color: 'green', rating: 4.7 },
  { img: 'photo-1534723452862-4c874018d66d', tag: 'Pickup ready · Morning staples', badge: 'PICKUP READY', color: 'green', rating: 4.6 },
  { img: 'photo-1583258292688-d0213dc5a3a8', tag: 'Family essentials & packaged grains', badge: 'SUPER BAZAAR', color: 'amber', rating: 4.7 },
  { img: 'photo-1608686207856-001b95cf60ca', tag: 'Interstate grocery specials & spices', badge: 'GST VERIFIED', color: 'green', rating: 4.8 },
];

const PRODUCT_IMAGE_POOL: Record<string, string> = {
  'Dairy & eggs': 'photo-1563636619-e9143da7973b',
  'Atta, rice & dal': 'photo-1586201375761-83865001e31c',
  'Fruits & vegetables': 'photo-1619566636858-adf3ef46400b',
  'Snacks & drinks': 'photo-1621939514649-280e2ee25f60',
  'Personal care': 'photo-1608571423902-eed4a5ad8108',
  'Home essentials': 'photo-1563453392212-326f5e854473',
};

export function mapPublicShopDto(shop: ShopStoreRecord, origin: { lat: number; lng: number }, idx = 0) {
  const straightKm = haversineKm(origin, { lat: shop.latDec, lng: shop.lngDec });
  const roadKm = Math.round(straightKm * 1.25 * 10) / 10;
  const bikeMins = Math.max(4, Math.round((roadKm / 18) * 60));
  const minEta = 10 + bikeMins;
  const maxEta = minEta + 10;
  const preset = SHOP_VISUAL_PRESETS[idx % SHOP_VISUAL_PRESETS.length];
  const feeRupees = Math.round(shop.minDelivFeePaise / 100);
  const minOrderRupees = Math.round(shop.minOrderPaise / 100);
  const delivRadKm = Math.round((shop.delivRadM ?? 5000) / 100) / 10;
  const { isDeliverable } = computeShopEligibility({
    storeKind: shop.storeKind,
    verifyState: shop.verifyState,
    isSusp: shop.isSusp,
    isOpen: shop.isOpen,
    isDelivNow: shop.isDelivNow,
    roadKm,
    delivRadKm,
  });

  return {
    id: shop.id,
    name: shop.storeName,
    storeKind: shop.storeKind,
    billCat: shop.billCat,
    gstinCode: shop.gstinCode,
    verifyState: shop.verifyState,
    isOpen: shop.isOpen,
    isDelivNow: shop.isDelivNow,
    ownDelivOnly: shop.ownDelivOnly,
    delivRadKm,
    isDeliverable,
    minDelivFeePaise: shop.minDelivFeePaise,
    minOrderPaise: shop.minOrderPaise,
    city: shop.cityCode || 'panipat_in',
    state: shop.stateCode || '06',
    address: shop.addrLine || 'Panipat, Haryana',
    pincode: shop.pincode || '132103',
    lat: shop.latDec,
    lng: shop.lngDec,
    distance: String(roadKm),
    straightDistanceKm: straightKm,
    time: shop.isOpen ? (shop.isDelivNow ? `${minEta}–${maxEta}` : 'Pickup only') : 'Closed',
    fee: feeRupees === 0 ? 'Free' : `₹${feeRupees}`,
    min: minOrderRupees,
    rating: preset.rating,
    tag: preset.tag,
    offer: minOrderRupees > 0 ? `Free delivery over ₹${minOrderRupees}` : 'Direct store pickup rates',
    badge: !shop.isOpen ? 'CLOSED NOW' : !shop.isDelivNow ? 'PICKUP ONLY' : preset.badge,
    color: preset.color,
    img: preset.img,
  };
}

export class ShopService {
  private readonly shops: ShopRepo;

  constructor(
    private readonly db: Knex,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.shops = new ShopRepo(db);
  }

  async listPublicRetailShops(params: { lat?: number; lng?: number; openOnly?: boolean; filter?: string; q?: string }) {
    const area = readServiceAreaConfig(this.env);
    const origin = {
      lat: Number.isFinite(params.lat) ? Number(params.lat) : area.centerLat,
      lng: Number.isFinite(params.lng) ? Number(params.lng) : area.centerLng,
    };

    // Bounded query around requested origin (widened to service area radius)
    const degDelta = area.maxRadiusKm / 111;
    const rawShops = await this.shops.findRetailInBoundingBox({
      minLat: origin.lat - degDelta,
      maxLat: origin.lat + degDelta,
      minLng: origin.lng - degDelta,
      maxLng: origin.lng + degDelta,
      openOnly: params.openOnly,
    });

    const verifiedRetail = rawShops.filter(
      (s) => s.storeKind === 'retail' && s.verifyState === 'verified' && s.appState === 'approved' && !s.isSusp,
    );
    const qLower = (params.q || '').trim().toLowerCase();

    const mapped = verifiedRetail
      .map((s, idx) => mapPublicShopDto(s, origin, idx))
      .filter((s) => {
        if (qLower && !s.name.toLowerCase().includes(qLower) && !s.address.toLowerCase().includes(qLower)) {
          return false;
        }
        if (params.filter === 'Open now') return s.isOpen;
        if (params.filter === 'Free delivery') return s.minDelivFeePaise === 0;
        if (params.filter === 'Top rated') return s.rating >= 4.7;
        return true;
      })
      .sort((a, b) => Number(b.isDeliverable) - Number(a.isDeliverable) || Number(a.distance) - Number(b.distance));

    return mapped;
  }

  async getPublicRetailShopDetail(shopId: string, origin?: { lat?: number; lng?: number }) {
    const cleanId = assertUuid36(shopId, 'shopId');
    const shop = await this.shops.findById(cleanId);
    if (!shop || shop.storeKind !== 'retail' || shop.verifyState !== 'verified' || shop.appState !== 'approved' || shop.isSusp) {
      throw new AuthError(404, 'SHOP_NOT_FOUND', 'Retail shop not found.');
    }
    const area = readServiceAreaConfig(this.env);
    const pt = {
      lat: Number.isFinite(origin?.lat) ? Number(origin?.lat) : area.centerLat,
      lng: Number.isFinite(origin?.lng) ? Number(origin?.lng) : area.centerLng,
    };
    const dto = mapPublicShopDto(shop, pt, 0);
    const inventory = await this.listShopInventory(cleanId, { publicOnly: true });
    return { shop: dto, inventory };
  }

  async listShopInventory(shopId: string, opts: { publicOnly?: boolean } = {}) {
    const cleanId = assertUuid36(shopId, 'shopId');
    if (opts.publicOnly) {
      const shop = await this.shops.findById(cleanId);
      if (!shop || shop.storeKind !== 'retail' || shop.verifyState !== 'verified' || shop.appState !== 'approved' || shop.isSusp) {
        throw new AuthError(404, 'SHOP_NOT_FOUND', 'Retail shop not found.');
      }
    }

    const q = this.db('shop_inventory as inv')
      .join('global_catalog as g', 'inv.cat_item_id', 'g.id')
      .select(
        'inv.id as inv_id',
        'inv.shop_id',
        'inv.cat_item_id',
        'inv.mrp_paise',
        'inv.sell_paise',
        'inv.stock_qty',
        'inv.resv_qty',
        'inv.hsn_conf',
        'inv.low_thresh',
        'inv.hsn_conf',
        'inv.gst_bps_ovrd',
        'inv.is_active',
        'inv.img_key as inv_img_key',
        'inv.img_thumb as inv_img_thumb',
        'inv.img_status as inv_img_status',
        'inv.img_reject_rsn as inv_img_reject_rsn',
        'inv.updated_utc',
        'g.item_name',
        'g.brand_name',
        'g.pack_qty',
        'g.pack_unit',
        'g.category_code',
        'g.hsn_code',
        'g.gst_bps',
        'g.verify_state as cat_verify_state',
        'g.barcode_ean',
        'g.img_key as cat_img_key',
        'g.img_thumb as cat_img_thumb',
        'g.img_status as cat_img_status',
      )
      .where('inv.shop_id', cleanId)
      .orderBy('g.item_name', 'asc');

    if (opts.publicOnly) {
      q.andWhere('inv.is_active', 1);
    }

    const rows = await q;
    return rows.map((r) => {
      const stockQty = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty');
      const resvQty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty');
      const availableQty = Math.max(0, stockQty - resvQty);
      const mrpPaise = mapMoney(pickCol(r, 'mrp_paise'), 'mrp_paise');
      const sellPaise = mapMoney(pickCol(r, 'sell_paise'), 'sell_paise');
      const cat = mapOptionalString(pickCol(r, 'category_code')) || 'All essentials';
      const qty = mapString(pickCol(r, 'pack_qty'), 'pack_qty');
      const unit = mapString(pickCol(r, 'pack_unit'), 'pack_unit');
      const ovrdBps = mapOptionalNumber(pickCol(r, 'gst_bps_ovrd'), 'gst_bps_ovrd', true);
      const baseBps = mapNumber(pickCol(r, 'gst_bps'), 'gst_bps');
      const invImgKey = mapOptionalString(pickCol(r, 'inv_img_key'));
      const invImgThumb = mapOptionalString(pickCol(r, 'inv_img_thumb'));
      const invImgStatus = mapOptionalString(pickCol(r, 'inv_img_status')) || 'none';
      const resolvedMedia = resolveProductImageUrls({
        invImgKey,
        invImgThumb,
        invImgStatus,
        catImgKey: mapOptionalString(pickCol(r, 'cat_img_key')),
        catImgThumb: mapOptionalString(pickCol(r, 'cat_img_thumb')),
        catImgStatus: mapOptionalString(pickCol(r, 'cat_img_status')),
      });

      return {
        id: mapString(pickCol(r, 'inv_id'), 'inv_id'),
        shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
        catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
        name: mapString(pickCol(r, 'item_name'), 'item_name'),
        brand: mapString(pickCol(r, 'brand_name'), 'brand_name'),
        size: `${qty} ${unit}`,
        category: cat,
        mrpPaise,
        sellPaise,
        price: Math.round(sellPaise / 100),
        original_price: Math.round(mrpPaise / 100),
        stockQty,
        resvQty,
        availableQty,
        inStock: availableQty > 0,
        lowThresh: mapNumber(pickCol(r, 'low_thresh'), 'low_thresh'),
        hsnConf: mapFlag(pickCol(r, 'hsn_conf')),
        hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
        effectiveGstBps: ovrdBps ?? baseBps,
        isActive: mapFlag(pickCol(r, 'is_active')),
        catVerifyState: mapString(pickCol(r, 'cat_verify_state'), 'cat_verify_state'),
        barcodeEan: mapOptionalString(pickCol(r, 'barcode_ean')),
        imageUrl: resolvedMedia.imageUrl,
        thumbUrl: resolvedMedia.thumbUrl,
        photoSource: resolvedMedia.photoSource,
        ...(opts.publicOnly
          ? {}
          : {
              ownImgStatus: invImgStatus,
              ownImgRejectReason: mapOptionalString(pickCol(r, 'inv_img_reject_rsn')),
              ownPreviewUrl: invImgKey ? `/api/media/products/${invImgKey}` : null,
            }),
        img: PRODUCT_IMAGE_POOL[cat] || 'photo-1542838132-92c53300491e',
        updatedUtc: parseDbTimestampToUtcIso(pickCol(r, 'updated_utc')),
      };
    });
  }

  async searchPublicRetailProducts(params: { q?: string; category?: string; limit?: number }) {
    const q = this.db('shop_inventory as inv')
      .join('global_catalog as g', 'inv.cat_item_id', 'g.id')
      .join('shop_store as s', 'inv.shop_id', 's.id')
      .select(
        'inv.id as inv_id',
        'inv.shop_id',
        'inv.cat_item_id',
        'inv.mrp_paise',
        'inv.sell_paise',
        'inv.stock_qty',
        'inv.resv_qty',
        'inv.hsn_conf',
        'inv.img_key as inv_img_key',
        'inv.img_thumb as inv_img_thumb',
        'inv.img_status as inv_img_status',
        'g.item_name',
        'g.brand_name',
        'g.pack_qty',
        'g.pack_unit',
        'g.category_code',
        'g.img_key as cat_img_key',
        'g.img_thumb as cat_img_thumb',
        'g.img_status as cat_img_status',
        's.store_name',
        's.is_open',
        's.is_deliv_now',
      )
      .where('s.store_kind', 'retail')
      .andWhere('s.verify_state', 'verified')
      .andWhere('s.app_state', 'approved')
      .andWhere('s.is_susp', 0)
      .andWhere('inv.is_active', 1)
      .orderBy('g.item_name', 'asc')
      .limit(Math.min(100, Math.max(1, params.limit ?? 40)));

    if (params.category && params.category !== 'All' && params.category !== 'All essentials') {
      q.andWhere('g.category_code', params.category);
    }
    const term = (params.q || '').trim().toLowerCase();
    if (term) {
      q.andWhere((qb) => {
        qb.whereRaw('LOWER(g.item_name) LIKE ?', [`%${term}%`])
          .orWhereRaw('LOWER(g.brand_name) LIKE ?', [`%${term}%`]);
      });
    }

    const rows = await q;
    return rows.map((r) => {
      const cat = mapOptionalString(pickCol(r, 'category_code')) || 'All essentials';
      const stockQty = mapNumber(pickCol(r, 'stock_qty'), 'stock_qty');
      const resvQty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty');
      const availableQty = Math.max(0, stockQty - resvQty);
      const mrpPaise = mapMoney(pickCol(r, 'mrp_paise'), 'mrp_paise');
      const sellPaise = mapMoney(pickCol(r, 'sell_paise'), 'sell_paise');
      const resolvedMedia = resolveProductImageUrls({
        invImgKey: mapOptionalString(pickCol(r, 'inv_img_key')),
        invImgThumb: mapOptionalString(pickCol(r, 'inv_img_thumb')),
        invImgStatus: mapOptionalString(pickCol(r, 'inv_img_status')),
        catImgKey: mapOptionalString(pickCol(r, 'cat_img_key')),
        catImgThumb: mapOptionalString(pickCol(r, 'cat_img_thumb')),
        catImgStatus: mapOptionalString(pickCol(r, 'cat_img_status')),
      });
      return {
        id: mapString(pickCol(r, 'inv_id'), 'inv_id'),
        shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
        catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
        shopName: mapString(pickCol(r, 'store_name'), 'store_name'),
        shopOpen: mapFlag(pickCol(r, 'is_open')),
        shopDelivNow: mapFlag(pickCol(r, 'is_deliv_now')),
        name: mapString(pickCol(r, 'item_name'), 'item_name'),
        brand: mapString(pickCol(r, 'brand_name'), 'brand_name'),
        size: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
        category: cat,
        mrpPaise,
        sellPaise,
        price: Math.round(sellPaise / 100),
        original_price: Math.round(mrpPaise / 100),
        availableQty,
        inStock: availableQty > 0,
        hsnConf: mapFlag(pickCol(r, 'hsn_conf')),
        imageUrl: resolvedMedia.imageUrl,
        thumbUrl: resolvedMedia.thumbUrl,
        photoSource: resolvedMedia.photoSource,
        img: PRODUCT_IMAGE_POOL[cat] || 'photo-1542838132-92c53300491e',
      };
    });
  }

  async updateOwnedShopStatus(
    shopId: string,
    actorUserId: string,
    patch: {
      isOpen?: boolean;
      isDelivNow?: boolean;
      ownDelivOnly?: boolean;
      minDelivFeePaise?: number;
      minOrderPaise?: number;
      upiVpa?: string | null;
      delivGstBps?: number;
    },
  ) {
    const cleanId = assertUuid36(shopId, 'shopId');
    return withTransaction(this.db, async (trx) => {
      const updates: Record<string, unknown> = { updated_utc: new Date() };
      if (patch.isOpen !== undefined) updates.is_open = patch.isOpen ? 1 : 0;
      if (patch.isDelivNow !== undefined) updates.is_deliv_now = patch.isDelivNow ? 1 : 0;
      if (patch.ownDelivOnly !== undefined) updates.own_deliv_only = patch.ownDelivOnly ? 1 : 0;
      if (patch.minDelivFeePaise !== undefined) {
        if (!Number.isInteger(patch.minDelivFeePaise) || patch.minDelivFeePaise < 0) {
          throw new AuthError(400, 'INVALID_FEE', 'Delivery fee must be a non-negative integer in paise.');
        }
        updates.min_deliv_fee_paise = patch.minDelivFeePaise;
      }
      if (patch.minOrderPaise !== undefined) {
        if (!Number.isInteger(patch.minOrderPaise) || patch.minOrderPaise < 0) {
          throw new AuthError(400, 'INVALID_MIN_ORDER', 'Minimum order must be a non-negative integer in paise.');
        }
        updates.min_order_paise = patch.minOrderPaise;
      }
      if (patch.upiVpa !== undefined) {
        const cleaned = patch.upiVpa === null ? null : patch.upiVpa.trim();
        if (cleaned && !validateUpiVpa(cleaned)) {
          throw new AuthError(400, 'INVALID_UPI_VPA', 'UPI ID must be in valid handle format (e.g. merchant@okaxis).');
        }
        updates.upi_vpa = cleaned || null;
      }
      if (patch.delivGstBps !== undefined) {
        if (![0, 500, 1200, 1800, 2800].includes(patch.delivGstBps)) {
          throw new AuthError(400, 'INVALID_DELIV_GST', 'Delivery GST rate must be 0, 500, 1200, 1800, or 2800 bps.');
        }
        updates.deliv_gst_bps = patch.delivGstBps;
      }

      await trx('shop_store').where({ id: cleanId }).update(updates);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_store',
        entity_id: cleanId,
        action_code: 'shop.status_updated',
        payload_json: JSON.stringify(patch),
        created_utc: new Date(),
      });
      const updated = await this.shops.findById(cleanId, trx);
      if (!updated) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      return updated;
    });
  }

  async adjustInventoryItem(
    shopId: string,
    invItemId: string,
    actorUserId: string,
    patch: { sellPaise?: number; mrpPaise?: number; stockQty?: number; lowThresh?: number; isActive?: boolean },
  ) {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const cleanInvId = assertUuid36(invItemId, 'invItemId');

    return withTransaction(this.db, async (trx) => {
      const existing = await trx('shop_inventory').where({ id: cleanInvId }).first();
      if (!existing) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Inventory item not found.');
      if (mapString(pickCol(existing, 'shop_id'), 'shop_id') !== cleanShopId) {
        throw new AuthError(403, 'FORBIDDEN_SHOP_ITEM', 'Inventory item belongs to another shop.');
      }

      const nextMrp = patch.mrpPaise ?? mapMoney(pickCol(existing, 'mrp_paise'), 'mrp_paise');
      const nextSell = patch.sellPaise ?? mapMoney(pickCol(existing, 'sell_paise'), 'sell_paise');
      const nextStock = patch.stockQty ?? mapNumber(pickCol(existing, 'stock_qty'), 'stock_qty');
      const nextLow = patch.lowThresh ?? mapNumber(pickCol(existing, 'low_thresh'), 'low_thresh');
      const nextActive = patch.isActive ?? mapFlag(pickCol(existing, 'is_active'));
      const resvQty = mapNumber(pickCol(existing, 'resv_qty'), 'resv_qty');

      if (!Number.isInteger(nextMrp) || nextMrp <= 0) {
        throw new AuthError(400, 'INVALID_MRP', 'MRP must be > 0 paise.');
      }
      if (!Number.isInteger(nextSell) || nextSell <= 0 || nextSell > nextMrp) {
        throw new AuthError(400, 'INVALID_SELL_PRICE', 'Selling price must be > 0 and <= MRP.');
      }
      if (!Number.isInteger(nextStock) || nextStock < 0) {
        throw new AuthError(400, 'INVALID_STOCK', 'Stock quantity must be >= 0.');
      }
      if (!Number.isInteger(nextLow) || nextLow < 0) {
        throw new AuthError(400, 'INVALID_THRESHOLD', 'Low-stock threshold must be >= 0.');
      }

      const now = new Date();
      await trx('shop_inventory').where({ id: cleanInvId }).update({
        mrp_paise: nextMrp,
        sell_paise: nextSell,
        stock_qty: nextStock,
        low_thresh: nextLow,
        is_active: nextActive ? 1 : 0,
        updated_utc: now,
      });

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_inventory',
        entity_id: cleanInvId,
        action_code: 'inventory.manual_adjust',
        payload_json: JSON.stringify({
          shopId: cleanShopId,
          prevStock: mapNumber(pickCol(existing, 'stock_qty'), 'stock_qty'),
          nextStock,
          nextSell,
          nextMrp,
        }),
        created_utc: now,
      });

      return {
        id: cleanInvId,
        shopId: cleanShopId,
        mrpPaise: nextMrp,
        sellPaise: nextSell,
        stockQty: nextStock,
        resvQty,
        availableQty: Math.max(0, nextStock - resvQty),
        lowThresh: nextLow,
        isActive: nextActive,
        updatedUtc: now.toISOString(),
      };
    });
  }

  async getShopTierConfigs(shopId: string): Promise<TierConfigInput[]> {
    const cleanId = assertUuid36(shopId, 'shopId');
    const rows = await this.db('shop_tier_cfg').where({ shop_id: cleanId }).orderBy('tier_rank', 'asc');
    return rows.map((r) => ({
      tierCode: mapString(pickCol(r, 'tier_code'), 'tier_code') as TierCode,
      tierRank: mapNumber(pickCol(r, 'tier_rank'), 'tier_rank'),
      minSpendPaise: mapMoney(pickCol(r, 'min_spend_paise'), 'min_spend_paise'),
      discBps: mapNumber(pickCol(r, 'disc_bps'), 'disc_bps'),
    }));
  }

  async updateShopTierConfigs(shopId: string, actorUserId: string, tiers: TierConfigInput[]) {
    const cleanId = assertUuid36(shopId, 'shopId');
    if (!Array.isArray(tiers) || tiers.length !== 5) {
      throw new AuthError(400, 'INVALID_TIER_CONFIG', 'All 5 tier configs (bronze..platinum) must be provided.');
    }

    const byCode = new Map<TierCode, TierConfigInput>();
    for (const t of tiers) {
      if (!TIER_ORDER.includes(t.tierCode)) {
        throw new AuthError(400, 'INVALID_TIER_CODE', `Unsupported tier code "${t.tierCode}".`);
      }
      if (!Number.isInteger(t.minSpendPaise) || t.minSpendPaise < 0) {
        throw new AuthError(400, 'INVALID_SPEND_THRESHOLD', 'minSpendPaise must be a non-negative integer.');
      }
      if (!Number.isInteger(t.discBps) || t.discBps < 0 || t.discBps > 5000) {
        throw new AuthError(400, 'INVALID_DISCOUNT_BPS', 'discBps must be between 0 and 5000.');
      }
      byCode.set(t.tierCode, t);
    }

    const ordered = TIER_ORDER.map((code, idx) => {
      const cfg = byCode.get(code);
      if (!cfg) throw new AuthError(400, 'MISSING_TIER_CODE', `Missing config for "${code}".`);
      return { ...cfg, tierRank: idx + 1 };
    });

    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].minSpendPaise < ordered[i - 1].minSpendPaise) {
        throw new AuthError(400, 'NON_MONOTONIC_TIERS', 'Tier thresholds must be monotonically non-decreasing.');
      }
    }

    return withTransaction(this.db, async (trx) => {
      const now = new Date();
      for (const t of ordered) {
        const updated = await trx('shop_tier_cfg')
          .where({ shop_id: cleanId, tier_code: t.tierCode })
          .update({ tier_rank: t.tierRank, min_spend_paise: t.minSpendPaise, disc_bps: t.discBps, updated_utc: now });
        if (updated === 0) {
          await trx('shop_tier_cfg').insert({
            id: newUuid(),
            shop_id: cleanId,
            tier_code: t.tierCode,
            tier_rank: t.tierRank,
            min_spend_paise: t.minSpendPaise,
            disc_bps: t.discBps,
            updated_utc: now,
          });
        }
      }
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_tier_cfg',
        entity_id: cleanId,
        action_code: 'tier.config_updated',
        payload_json: JSON.stringify(ordered),
        created_utc: now,
      });
      return ordered;
    });
  }

  async listShopCustomers(shopId: string) {
    const cleanId = assertUuid36(shopId, 'shopId');
    const rows = await this.db('shop_cust_tier as sct')
      .join('app_user as u', 'sct.cust_user_id', 'u.id')
      .select(
        'sct.cust_user_id',
        'sct.tier_code',
        'sct.total_spend_paise',
        'sct.points_bal',
        'sct.is_manual_ovrd',
        'sct.ovrd_reason',
        'sct.updated_utc',
        'u.full_name',
        'u.phone_e164',
      )
      .where('sct.shop_id', cleanId)
      .orderBy('sct.total_spend_paise', 'desc');

    return rows.map((r) => {
      const phone = mapString(pickCol(r, 'phone_e164'), 'phone_e164');
      return {
        custUserId: mapString(pickCol(r, 'cust_user_id'), 'cust_user_id'),
        fullName: mapString(pickCol(r, 'full_name'), 'full_name'),
        phoneMasked: `***${phone.slice(-4)}`,
        tierCode: mapString(pickCol(r, 'tier_code'), 'tier_code') as TierCode,
        totalSpendPaise: mapMoney(pickCol(r, 'total_spend_paise'), 'total_spend_paise'),
        pointsBal: mapNumber(pickCol(r, 'points_bal'), 'points_bal'),
        isManualOvrd: mapFlag(pickCol(r, 'is_manual_ovrd')),
        ovrdReason: mapOptionalString(pickCol(r, 'ovrd_reason')),
        updatedUtc: parseDbTimestampToUtcIso(pickCol(r, 'updated_utc')),
      };
    });
  }

  async overrideCustomerTier(params: {
    shopId: string;
    custUserId: string;
    actorUserId: string;
    tierCode: TierCode;
    reason?: string;
    isManualOvrd?: boolean;
  }) {
    const cleanShopId = assertUuid36(params.shopId, 'shopId');
    const cleanCustId = assertUuid36(params.custUserId, 'custUserId');
    if (!TIER_ORDER.includes(params.tierCode)) {
      throw new AuthError(400, 'INVALID_TIER_CODE', 'Unsupported tier code.');
    }

    return withTransaction(this.db, async (trx) => {
      const cust = await trx('app_user').where({ id: cleanCustId }).first();
      if (!cust) throw new AuthError(404, 'CUSTOMER_NOT_FOUND', 'Customer user not found.');

      const now = new Date();
      const manual = params.isManualOvrd ?? true;
      const cleanReason = mapOptionalString(params.reason ?? null);
      const existing = await trx('shop_cust_tier').where({ shop_id: cleanShopId, cust_user_id: cleanCustId }).first();

      let nextTier = params.tierCode;
      if (!manual && existing) {
        const spend = mapMoney(pickCol(existing, 'total_spend_paise'), 'total_spend_paise');
        const cfgs = await this.getShopTierConfigs(cleanShopId);
        nextTier = 'bronze';
        for (const c of cfgs.sort((a, b) => a.tierRank - b.tierRank)) {
          if (spend >= c.minSpendPaise) nextTier = c.tierCode;
        }
      }

      if (existing) {
        await trx('shop_cust_tier').where({ shop_id: cleanShopId, cust_user_id: cleanCustId }).update({
          tier_code: nextTier,
          is_manual_ovrd: manual ? 1 : 0,
          ovrd_reason: manual ? cleanReason || 'Manual shopkeeper tier adjustment' : null,
          updated_utc: now,
        });
      } else {
        await trx('shop_cust_tier').insert({
          id: newUuid(),
          shop_id: cleanShopId,
          cust_user_id: cleanCustId,
          tier_code: nextTier,
          total_spend_paise: 0,
          points_bal: 0,
          is_manual_ovrd: manual ? 1 : 0,
          ovrd_reason: manual ? cleanReason || 'Manual shopkeeper tier adjustment' : null,
          updated_utc: now,
        });
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'shop_cust_tier',
        entity_id: cleanCustId,
        action_code: 'tier.manual_override',
        payload_json: JSON.stringify({
          shopId: cleanShopId,
          custUserId: cleanCustId,
          tierCode: nextTier,
          isManualOvrd: manual,
          reason: cleanReason,
        }),
        created_utc: now,
      });

      return {
        shopId: cleanShopId,
        custUserId: cleanCustId,
        tierCode: nextTier,
        isManualOvrd: manual,
        ovrdReason: manual ? cleanReason || 'Manual shopkeeper tier adjustment' : null,
        updatedUtc: now.toISOString(),
      };
    });
  }

  async listCustomerTiersAcrossRetailShops(custUserId: string) {
    const cleanCustId = assertUuid36(custUserId, 'custUserId');
    const rows = await this.db('shop_cust_tier as sct')
      .join('shop_store as s', 'sct.shop_id', 's.id')
      .select(
        'sct.shop_id',
        'sct.tier_code',
        'sct.total_spend_paise',
        'sct.points_bal',
        'sct.is_manual_ovrd',
        'sct.ovrd_reason',
        's.store_name',
        's.city_code',
      )
      .where('sct.cust_user_id', cleanCustId)
      .andWhere('s.store_kind', 'retail')
      .orderBy('sct.total_spend_paise', 'desc');

    const result = [];
    for (const r of rows) {
      const shopId = mapString(pickCol(r, 'shop_id'), 'shop_id');
      const roadmap = await this.getShopTierConfigs(shopId);
      const tierCode = mapString(pickCol(r, 'tier_code'), 'tier_code') as TierCode;
      const currentCfg = roadmap.find((c) => c.tierCode === tierCode);
      const nextCfg = roadmap.find((c) => currentCfg && c.tierRank === currentCfg.tierRank + 1) ?? null;

      result.push({
        shopId,
        shopName: mapString(pickCol(r, 'store_name'), 'store_name'),
        tierCode,
        discBps: currentCfg?.discBps ?? 0,
        totalSpendPaise: mapMoney(pickCol(r, 'total_spend_paise'), 'total_spend_paise'),
        pointsBal: mapNumber(pickCol(r, 'points_bal'), 'points_bal'),
        isManualOvrd: mapFlag(pickCol(r, 'is_manual_ovrd')),
        ovrdReason: mapOptionalString(pickCol(r, 'ovrd_reason')),
        nextTier: nextCfg,
        roadmap,
      });
    }
    return result;
  }
}
