import { Router, type Request, type Response } from 'express';
import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import { assertUuid36, mapMoney, mapNumber, mapOptionalString, mapString, newUuid, pickCol } from '../db/rowMapper.js';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import { AuthError } from '../services/authService.js';
import { mapGlobalCatalogRow, type ICatalogMatcher } from '../services/catalogMatcher.js';
import type { CatalogEnrichWorker } from '../services/enrichWorker.js';

export function createCatalogRouter(
  db: Knex,
  matcher: ICatalogMatcher,
  worker: CatalogEnrichWorker,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  // Public lookup by name/catItemId for ProductQualityModal
  router.get('/public/catalog/lookup', async (req: Request, res: Response) => {
    try {
      const q = String(req.query.name || req.query.q || '').trim().toLowerCase();
      if (!q) {
        sendApiError(res, 400, 'MISSING_QUERY', 'Product name query is required.');
        return;
      }
      const row = await db('global_catalog')
        .whereRaw('LOWER(item_name) = ?', [q])
        .orWhereRaw('LOWER(item_name) LIKE ?', [`%${q}%`])
        .first();
      if (!row) {
        sendApiError(res, 404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
        return;
      }
      res.status(200).json({ success: true, data: { catalogItem: mapGlobalCatalogRow(row) } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/public/catalog/:catItemId', async (req: Request, res: Response) => {
    try {
      const catId = assertUuid36(String(req.params.catItemId || ''), 'catItemId');
      const row = await db('global_catalog').where({ id: catId }).first();
      if (!row) {
        sendApiError(res, 404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
        return;
      }
      res.status(200).json({ success: true, data: { catalogItem: mapGlobalCatalogRow(row) } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/catalog/match', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const brand = String(b.brand || '').trim();
      const itemName = String(b.itemName || b.name || '').trim();
      if (!itemName) {
        sendApiError(res, 400, 'INVALID_PRODUCT_NAME', 'Product name is required.');
        return;
      }
      const result = await matcher.matchProduct({
        barcodeEan: typeof b.barcodeEan === 'string' ? b.barcodeEan : null,
        brand,
        itemName,
        packQty: typeof b.packQty === 'string' || typeof b.packQty === 'number' ? b.packQty : '1',
        packUnit: typeof b.packUnit === 'string' ? b.packUnit : 'pcs',
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post(
    '/shop/inventory/from-catalog',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shopId = req.ownedShop!.id;
        const b = (req.body || {}) as Record<string, unknown>;
        const catItemId = assertUuid36(String(b.catItemId || ''), 'catItemId');
        const mrpPaise = Math.round(Number(b.mrpPaise));
        const sellPaise = Math.round(Number(b.sellPaise));
        const stockQty = Math.floor(Number(b.stockQty ?? 10));

        if (!Number.isInteger(mrpPaise) || mrpPaise <= 0 || !Number.isInteger(sellPaise) || sellPaise <= 0 || sellPaise > mrpPaise) {
          sendApiError(res, 400, 'INVALID_PRICING', 'sellPaise must be > 0 and <= mrpPaise.');
          return;
        }
        if (!Number.isInteger(stockQty) || stockQty < 0) {
          sendApiError(res, 400, 'INVALID_STOCK', 'stockQty must be >= 0.');
          return;
        }

        const catRow = await db('global_catalog').where({ id: catItemId }).first();
        if (!catRow) {
          sendApiError(res, 404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
          return;
        }

        const invId = await withTransaction(db, async (trx) => {
          const existing = await trx('shop_inventory').where({ shop_id: shopId, cat_item_id: catItemId }).first();
          if (existing) {
            const id = mapString(pickCol(existing, 'id'), 'id');
            await trx('shop_inventory').where({ id }).update({
              mrp_paise: mrpPaise,
              sell_paise: sellPaise,
              stock_qty: stockQty,
              is_active: 1,
              updated_utc: new Date(),
            });
            return id;
          }
          const id = newUuid();
          await trx('shop_inventory').insert({
            id,
            shop_id: shopId,
            cat_item_id: catItemId,
            mrp_paise: mrpPaise,
            sell_paise: sellPaise,
            stock_qty: stockQty,
            resv_qty: 0,
            low_thresh: 5,
            hsn_conf: 0,
            gst_bps_ovrd: null,
            is_active: 1,
            updated_utc: new Date(),
          });
          return id;
        });

        res.status(201).json({
          success: true,
          data: {
            inventoryItemId: invId,
            shopId,
            catalogItem: mapGlobalCatalogRow(catRow),
          },
        });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.post(
    '/shop/inventory/new-product',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shopId = req.ownedShop!.id;
        const b = (req.body || {}) as Record<string, unknown>;
        const itemName = String(b.itemName || b.name || '').trim();
        const brand = String(b.brand || '').trim() || 'Local Brand';
        const packQty = typeof b.packQty === 'string' || typeof b.packQty === 'number' ? b.packQty : '1';
        const packUnit = String(b.packUnit || 'pcs').trim();
        const mrpPaise = Math.round(Number(b.mrpPaise));
        const sellPaise = Math.round(Number(b.sellPaise));
        const stockQty = Math.floor(Number(b.stockQty ?? 10));

        if (!itemName) {
          sendApiError(res, 400, 'INVALID_NAME', 'Product name is required.');
          return;
        }

        const out = await worker.createOrAttachProduct({
          shopId,
          brand,
          itemName,
          packQty,
          packUnit,
          categoryCode: typeof b.categoryCode === 'string' ? b.categoryCode : null,
          barcodeEan: typeof b.barcodeEan === 'string' ? b.barcodeEan : null,
          mrpPaise,
          sellPaise,
          stockQty,
        });

        if (out.job) {
          // Process asynchronously without blocking request latency
          setImmediate(() => {
            void worker.processPendingJobs(5);
          });
        }

        res.status(201).json({ success: true, data: out });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.get(
    '/catalog/enrich-jobs/:jobId',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const job = await worker.getJobStatus(String(req.params.jobId || ''));
        res.status(200).json({ success: true, data: { job } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.patch(
    '/shop/inventory/:invItemId/confirm-tax',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shopId = req.ownedShop!.id;
        const invItemId = assertUuid36(String(req.params.invItemId || ''), 'invItemId');
        const b = (req.body || {}) as Record<string, unknown>;
        const hsnCode = typeof b.hsnCode === 'string' ? b.hsnCode.replace(/\D/g, '').slice(0, 12) : undefined;
        const gstBpsOvrd = b.gstBpsOvrd !== undefined && b.gstBpsOvrd !== null ? Math.round(Number(b.gstBpsOvrd)) : undefined;

        if (gstBpsOvrd !== undefined && (!Number.isInteger(gstBpsOvrd) || gstBpsOvrd < 0 || gstBpsOvrd > 2800)) {
          sendApiError(res, 400, 'INVALID_GST_BPS', 'GST bps override must be between 0 and 2800.');
          return;
        }

        const result = await withTransaction(db, async (trx) => {
          const inv = await trx('shop_inventory').where({ id: invItemId }).first();
          if (!inv) throw new AuthError(404, 'INVENTORY_NOT_FOUND', 'Inventory item not found.');
          if (mapString(pickCol(inv, 'shop_id'), 'shop_id') !== shopId) {
            throw new AuthError(403, 'FORBIDDEN_SHOP_ITEM', 'Cannot confirm tax on another shop item.');
          }

          const catId = mapString(pickCol(inv, 'cat_item_id'), 'cat_item_id');
          const invUpdates: Record<string, unknown> = { hsn_conf: 1, updated_utc: new Date() };
          if (gstBpsOvrd !== undefined) invUpdates.gst_bps_ovrd = gstBpsOvrd;
          await trx('shop_inventory').where({ id: invItemId }).update(invUpdates);

          const cat = await trx('global_catalog').where({ id: catId }).first();
          if (cat) {
            const catUpdates: Record<string, unknown> = {};
            if (hsnCode) catUpdates.hsn_code = hsnCode;
            if (mapString(pickCol(cat, 'verify_state'), 'verify_state') === 'ai_generated') {
              catUpdates.verify_state = 'shopkeeper_confirmed';
            }
            if (Object.keys(catUpdates).length > 0) {
              await trx('global_catalog').where({ id: catId }).update(catUpdates);
            }
          }

          await trx('audit_event').insert({
            id: newUuid(),
            actor_user_id: req.auth!.userId,
            entity_kind: 'shop_inventory',
            entity_id: invItemId,
            action_code: 'inventory.confirm_tax',
            payload_json: JSON.stringify({ shopId, catItemId: catId, hsnCode, gstBpsOvrd }),
            created_utc: new Date(),
          });

          const freshInv = await trx('shop_inventory').where({ id: invItemId }).first();
          const freshCat = await trx('global_catalog').where({ id: catId }).first();
          return {
            invItemId,
            hsnConf: true,
            gstBpsOvrd: freshInv ? mapOptionalString(pickCol(freshInv, 'gst_bps_ovrd')) : null,
            mrpPaise: mapMoney(pickCol(freshInv!, 'mrp_paise'), 'mrp_paise'),
            sellPaise: mapMoney(pickCol(freshInv!, 'sell_paise'), 'sell_paise'),
            effectiveGstBps: gstBpsOvrd ?? mapNumber(pickCol(freshCat!, 'gst_bps'), 'gst_bps'),
            catalogItem: freshCat ? mapGlobalCatalogRow(freshCat) : null,
          };
        });

        res.status(200).json({ success: true, data: result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.post('/catalog/:catItemId/report', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const catId = assertUuid36(String(req.params.catItemId || ''), 'catItemId');
      const cat = await db('global_catalog').where({ id: catId }).first();
      if (!cat) {
        sendApiError(res, 404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
        return;
      }
      const b = (req.body || {}) as Record<string, unknown>;
      const reason = String(b.reason || 'Inaccurate product information').trim().slice(0, 300);

      await db('audit_event').insert({
        id: newUuid(),
        actor_user_id: req.auth!.userId,
        entity_kind: 'global_catalog',
        entity_id: catId,
        action_code: 'catalog.flagged',
        payload_json: JSON.stringify({ reason }),
        created_utc: new Date(),
      });

      res.status(201).json({ success: true, data: { reported: true, catItemId: catId } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/catalog/enrichment-status', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const shopId = req.ownedShop!.id;
      const jobs = await db('cat_enrich_job as j')
        .join('shop_inventory as si', 'j.cat_item_id', 'si.cat_item_id')
        .where('si.shop_id', shopId)
        .select('j.id', 'j.cat_item_id', 'j.job_state', 'j.created_utc')
        .orderBy('j.created_utc', 'desc')
        .limit(25);

      const pendingCount = jobs.filter((j) => ['queued', 'running', 'pending'].includes(String(pickCol(j, 'job_state')))).length;
      const completedCount = jobs.filter((j) => ['done', 'completed'].includes(String(pickCol(j, 'job_state')))).length;
      const failedCount = jobs.filter((j) => String(pickCol(j, 'job_state')) === 'failed').length;

      res.json({
        success: true,
        data: {
          pendingCount,
          completedCount,
          failedCount,
          latestJobs: jobs.slice(0, 10).map((j) => ({
            id: mapString(pickCol(j, 'id'), 'id'),
            catItemId: mapString(pickCol(j, 'cat_item_id'), 'cat_item_id'),
            jobState: mapString(pickCol(j, 'job_state'), 'job_state'),
          })),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
