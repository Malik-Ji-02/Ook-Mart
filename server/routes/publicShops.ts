import { Router, type Request, type Response } from 'express';
import type { Knex } from 'knex';
import { handleRouteError } from '../middleware/auth.js';
import { AdminCatalogOpsService } from '../services/admin/adminCatalogOpsService.js';
import { readServiceAreaConfig, type ShopService } from '../services/shopService.js';

function parseCoord(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function createPublicShopsRouter(
  shopService: ShopService,
  env: NodeJS.ProcessEnv = process.env,
  db?: Knex,
): Router {
  const router = Router();

  router.get('/public/config', async (_req: Request, res: Response) => {
    const area = readServiceAreaConfig(env);
    if (db) {
      try {
        const s = await new AdminCatalogOpsService(db).getSettings(env);
        res.status(200).json({
          success: true,
          data: {
            serviceArea: {
              ...area,
              centerLat: s.centerLat,
              centerLng: s.centerLng,
              maxRadiusKm: s.serviceRadiusKm,
              cityCode: s.cityCode,
              defaultDelivRadiusKm: s.defaultDelivRadiusKm,
              adsKillSwitch: s.adsKillSwitch,
            },
          },
        });
        return;
      } catch {
        // fall back to env config
      }
    }
    res.status(200).json({ success: true, data: { serviceArea: area } });
  });

  const handleListShops = async (req: Request, res: Response) => {
    try {
      const lat = parseCoord(req.query.lat);
      const lng = parseCoord(req.query.lng);
      const openOnly = req.query.openOnly === '1' || req.query.openOnly === 'true';
      const filter = typeof req.query.filter === 'string' ? req.query.filter : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const shops = await shopService.listPublicRetailShops({ lat, lng, openOnly, filter, q });
      res.status(200).json({ success: true, shops, data: { shops } });
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  router.get('/public/shops', handleListShops);
  router.get('/shops', handleListShops);

  const handleShopDetail = async (req: Request, res: Response) => {
    try {
      const shopId = String(req.params.shopId || '');
      const lat = parseCoord(req.query.lat);
      const lng = parseCoord(req.query.lng);
      const detail = await shopService.getPublicRetailShopDetail(shopId, { lat, lng });
      res.status(200).json({ success: true, data: detail });
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  router.get('/public/shops/:shopId', handleShopDetail);
  router.get('/shops/:shopId', handleShopDetail);

  const handleShopInventory = async (req: Request, res: Response) => {
    try {
      const shopId = String(req.params.shopId || '');
      const inventory = await shopService.listShopInventory(shopId, { publicOnly: true });
      res.status(200).json({ success: true, items: inventory, data: { items: inventory } });
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  router.get('/public/shops/:shopId/inventory', handleShopInventory);
  router.get('/shops/:shopId/inventory', handleShopInventory);

  const handleSearchProducts = async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : typeof req.query.search === 'string' ? req.query.search : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const limit = parseCoord(req.query.limit);
      const cityCode = typeof req.query.cityCode === 'string' ? req.query.cityCode : undefined;
      const products = await shopService.searchPublicRetailProducts({ q, category, limit, cityCode });
      res.status(200).json({ success: true, products, data: { products } });
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  router.get('/public/search', handleSearchProducts);
  router.get('/products', handleSearchProducts);

  return router;
}
