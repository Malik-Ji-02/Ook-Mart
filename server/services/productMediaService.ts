import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Knex } from 'knex';
import { assertUuid36, mapNumber, mapOptionalString, mapString, newUuid, pickCol } from '../db/rowMapper.js';
import { withTransaction } from '../db/knex.js';
import { AuthError } from './otpService.js';
import { detectMagicFileType, FileUploadError } from './onboarding/fileStorage.js';

export type MediaStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface ProcessedProductMedia {
  mainKey: string;
  thumbKey: string;
  mainBytes: number;
  thumbBytes: number;
}

const SAFE_MEDIA_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(main|thumb)\.webp$/i;

export function resolveMediaRootDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = (env.PRODUCT_MEDIA_DIR || '').trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), '.local', 'product_media');
}

export function resolveProductImageUrls(input: {
  invImgKey?: string | null;
  invImgThumb?: string | null;
  invImgStatus?: string | null;
  catImgKey?: string | null;
  catImgThumb?: string | null;
  catImgStatus?: string | null;
}): { imageUrl: string | null; thumbUrl: string | null; photoSource: 'shop' | 'catalog' | 'none' } {
  if (input.invImgStatus === 'approved' && input.invImgKey) {
    return {
      imageUrl: `/api/media/products/${input.invImgKey}`,
      thumbUrl: `/api/media/products/${input.invImgThumb || input.invImgKey}`,
      photoSource: 'shop',
    };
  }
  if (input.catImgStatus === 'approved' && input.catImgKey) {
    return {
      imageUrl: `/api/media/products/${input.catImgKey}`,
      thumbUrl: `/api/media/products/${input.catImgThumb || input.catImgKey}`,
      photoSource: 'catalog',
    };
  }
  return { imageUrl: null, thumbUrl: null, photoSource: 'none' };
}

export class ProductMediaService {
  private readonly rootDir: string;

  constructor(
    private readonly db: Knex,
    rootDir?: string,
  ) {
    this.rootDir = rootDir ? path.resolve(rootDir) : resolveMediaRootDir();
  }

  /** Re-encodes JPG/PNG/WEBP via sharp, strips all EXIF/metadata, and writes 1000px main + 300px thumb WebP files. */
  async processAndStore(rawBuffer: Buffer): Promise<ProcessedProductMedia> {
    let detected;
    try {
      detected = detectMagicFileType(rawBuffer);
    } catch (err) {
      if (err instanceof FileUploadError) {
        throw new AuthError(err.statusCode, err.code, err.message);
      }
      throw err;
    }
    if (detected.mimeType === 'application/pdf') {
      throw new AuthError(400, 'INVALID_IMAGE_TYPE', 'Only JPG, PNG, or WEBP images are allowed for product photos.');
    }

    let mainBuf: Buffer;
    let thumbBuf: Buffer;
    try {
      // sharp strips EXIF/XMP/IPTC metadata by default when not calling .keepMetadata()
      mainBuf = await sharp(rawBuffer)
        .rotate()
        .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();

      thumbBuf = await sharp(rawBuffer)
        .rotate()
        .resize(300, 300, { fit: 'cover' })
        .webp({ quality: 78 })
        .toBuffer();
    } catch {
      throw new AuthError(400, 'CORRUPT_IMAGE', 'Image could not be decoded safely.');
    }

    await fs.mkdir(this.rootDir, { recursive: true });
    const baseId = newUuid();
    const mainKey = `${baseId}-main.webp`;
    const thumbKey = `${baseId}-thumb.webp`;

    await Promise.all([
      fs.writeFile(path.join(this.rootDir, mainKey), mainBuf),
      fs.writeFile(path.join(this.rootDir, thumbKey), thumbBuf),
    ]);

    return {
      mainKey,
      thumbKey,
      mainBytes: mainBuf.length,
      thumbBytes: thumbBuf.length,
    };
  }

  async readMediaFile(fileName: string): Promise<Buffer> {
    const clean = String(fileName || '').trim();
    if (!SAFE_MEDIA_FILE_RE.test(clean)) {
      throw new AuthError(400, 'INVALID_MEDIA_KEY', 'Invalid media file identifier.');
    }
    const resolved = path.resolve(this.rootDir, clean);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new AuthError(400, 'INVALID_MEDIA_KEY', 'Invalid media path.');
    }
    try {
      return await fs.readFile(resolved);
    } catch {
      throw new AuthError(404, 'MEDIA_NOT_FOUND', 'Product media file not found.');
    }
  }

  async uploadInventoryPhoto(shopId: string, invItemId: string, actorUserId: string, rawBuffer: Buffer) {
    const cleanShopId = assertUuid36(shopId, 'shopId');
    const cleanInvId = assertUuid36(invItemId, 'invItemId');

    const existing = await this.db('shop_inventory').where({ id: cleanInvId }).first();
    if (!existing) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Inventory item not found.');
    if (mapString(pickCol(existing, 'shop_id'), 'shop_id') !== cleanShopId) {
      throw new AuthError(403, 'FORBIDDEN_SHOP_ITEM', 'Inventory item belongs to another shop.');
    }

    const stored = await this.processAndStore(rawBuffer);
    const now = new Date();
    await withTransaction(this.db, async (trx) => {
      await trx('shop_inventory').where({ id: cleanInvId }).update({
        img_key: stored.mainKey,
        img_thumb: stored.thumbKey,
        img_status: 'pending',
        img_reject_rsn: null,
        updated_utc: now,
      });
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: actorUserId,
        entity_kind: 'shop_inventory',
        entity_id: cleanInvId,
        action_code: 'inventory.photo_uploaded',
        payload_json: JSON.stringify({
          shopId: cleanShopId,
          mainKey: stored.mainKey,
          thumbKey: stored.thumbKey,
          mainBytes: stored.mainBytes,
          thumbBytes: stored.thumbBytes,
        }),
        created_utc: now,
      });
    });

    return {
      invItemId: cleanInvId,
      imgStatus: 'pending' as MediaStatus,
      imgKey: stored.mainKey,
      imgThumb: stored.thumbKey,
      previewUrl: `/api/media/products/${stored.mainKey}`,
      thumbUrl: `/api/media/products/${stored.thumbKey}`,
    };
  }

  async listModerationQueue(statusFilter?: string) {
    const filter = statusFilter && ['pending', 'approved', 'rejected'].includes(statusFilter) ? statusFilter : null;
    const invQuery = this.db('shop_inventory as inv')
      .join('shop_store as s', 'inv.shop_id', 's.id')
      .join('global_catalog as g', 'inv.cat_item_id', 'g.id')
      .select(
        'inv.id as inv_id',
        'inv.shop_id',
        'inv.cat_item_id',
        'inv.img_key',
        'inv.img_thumb',
        'inv.img_status',
        'inv.img_reject_rsn',
        'inv.updated_utc',
        's.store_name',
        's.store_kind',
        'g.item_name',
        'g.brand_name',
        'g.pack_qty',
        'g.pack_unit',
        'g.img_status as cat_img_status',
      )
      .whereNotNull('inv.img_key')
      .orderBy('inv.updated_utc', 'desc')
      .limit(100);

    if (filter) {
      invQuery.andWhere('inv.img_status', filter);
    } else {
      invQuery.whereIn('inv.img_status', ['pending', 'approved', 'rejected']);
    }

    const rows = await invQuery;
    return rows.map((r) => {
      const mainKey = mapOptionalString(pickCol(r, 'img_key'));
      const thumbKey = mapOptionalString(pickCol(r, 'img_thumb'));
      return {
        kind: 'inventory' as const,
        id: mapString(pickCol(r, 'inv_id'), 'inv_id'),
        shopId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
        catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
        storeName: mapString(pickCol(r, 'store_name'), 'store_name'),
        storeKind: mapString(pickCol(r, 'store_kind'), 'store_kind'),
        itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
        brandName: mapString(pickCol(r, 'brand_name'), 'brand_name'),
        packLabel: `${mapString(pickCol(r, 'pack_qty'), 'pack_qty')} ${mapString(pickCol(r, 'pack_unit'), 'pack_unit')}`,
        imgStatus: mapString(pickCol(r, 'img_status'), 'img_status') as MediaStatus,
        catImgStatus: mapString(pickCol(r, 'cat_img_status'), 'cat_img_status') as MediaStatus,
        rejectReason: mapOptionalString(pickCol(r, 'img_reject_rsn')),
        imageUrl: mainKey ? `/api/media/products/${mainKey}` : null,
        thumbUrl: thumbKey ? `/api/media/products/${thumbKey}` : null,
        updatedUtc: pickCol(r, 'updated_utc') ? new Date(String(pickCol(r, 'updated_utc'))).toISOString() : null,
      };
    });
  }

  async approveInventoryPhoto(invItemId: string, adminUserId: string, promoteToCatalog = false) {
    const cleanInvId = assertUuid36(invItemId, 'invItemId');
    return withTransaction(this.db, async (trx) => {
      const row = await trx('shop_inventory').where({ id: cleanInvId }).first();
      if (!row) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Inventory item not found.');
      const mainKey = mapOptionalString(pickCol(row, 'img_key'));
      const thumbKey = mapOptionalString(pickCol(row, 'img_thumb'));
      if (!mainKey) throw new AuthError(400, 'NO_PHOTO_ATTACHED', 'No uploaded photo exists on this item.');

      const shopId = mapString(pickCol(row, 'shop_id'), 'shop_id');
      const catItemId = mapString(pickCol(row, 'cat_item_id'), 'cat_item_id');
      const now = new Date();

      await trx('shop_inventory').where({ id: cleanInvId }).update({
        img_status: 'approved',
        img_reject_rsn: null,
        updated_utc: now,
      });

      if (promoteToCatalog) {
        await trx('global_catalog').where({ id: catItemId }).update({
          img_key: mainKey,
          img_thumb: thumbKey || mainKey,
          img_status: 'approved',
          img_by_shop: shopId,
          img_reject_rsn: null,
        });
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: adminUserId,
        entity_kind: 'shop_inventory',
        entity_id: cleanInvId,
        action_code: 'admin.photo_approved',
        payload_json: JSON.stringify({ shopId, catItemId, promoteToCatalog, mainKey }),
        created_utc: now,
      });

      const countRows = await trx('shop_inventory').where({ shop_id: shopId }).whereNotNull('img_key').count('id as cnt');
      return {
        invItemId: cleanInvId,
        shopId,
        catItemId,
        imgStatus: 'approved' as MediaStatus,
        promotedToCatalog: promoteToCatalog,
        imageUrl: `/api/media/products/${mainKey}`,
        thumbUrl: `/api/media/products/${thumbKey || mainKey}`,
        shopPhotoCount: mapNumber(countRows[0]?.cnt ?? 0, 'cnt'),
      };
    });
  }

  async rejectInventoryPhoto(invItemId: string, adminUserId: string, reason: string) {
    const cleanInvId = assertUuid36(invItemId, 'invItemId');
    const cleanReason = String(reason || '').trim().slice(0, 240);
    if (!cleanReason) {
      throw new AuthError(400, 'REASON_REQUIRED', 'Rejection reason is required.');
    }

    return withTransaction(this.db, async (trx) => {
      const row = await trx('shop_inventory').where({ id: cleanInvId }).first();
      if (!row) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Inventory item not found.');
      const shopId = mapString(pickCol(row, 'shop_id'), 'shop_id');
      const now = new Date();

      await trx('shop_inventory').where({ id: cleanInvId }).update({
        img_status: 'rejected',
        img_reject_rsn: cleanReason,
        updated_utc: now,
      });

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: adminUserId,
        entity_kind: 'shop_inventory',
        entity_id: cleanInvId,
        action_code: 'admin.photo_rejected',
        payload_json: JSON.stringify({ shopId, reason: cleanReason }),
        created_utc: now,
      });

      return { invItemId: cleanInvId, shopId, imgStatus: 'rejected' as MediaStatus, reason: cleanReason };
    });
  }
}
