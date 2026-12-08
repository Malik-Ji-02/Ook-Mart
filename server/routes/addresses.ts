import { Router, type Response } from 'express';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { AddressService } from '../services/billing/addressService.js';
import { BillingRuleError } from '../services/billing/moneyEngine.js';

function handleAddrErr(res: Response, err: unknown): void {
  if (err instanceof BillingRuleError) {
    sendApiError(res, err.statusCode, err.code, err.message);
    return;
  }
  handleRouteError(res, err);
}

export function createAddressesRouter(
  addressService: AddressService,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  router.get('/me/addresses', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const addresses = await addressService.list(req.auth!.userId);
      res.status(200).json({ success: true, data: { addresses } });
    } catch (err) {
      handleAddrErr(res, err);
    }
  });

  router.post('/me/addresses', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const address = await addressService.create(req.auth!.userId, {
        label: typeof b.label === 'string' ? b.label : undefined,
        addrLine: typeof b.addrLine === 'string' ? b.addrLine : undefined,
        pincode: typeof b.pincode === 'string' ? b.pincode : undefined,
        latDec: typeof b.latDec === 'number' ? b.latDec : null,
        lngDec: typeof b.lngDec === 'number' ? b.lngDec : null,
        isDefault: typeof b.isDefault === 'boolean' ? b.isDefault : undefined,
      });
      res.status(201).json({ success: true, data: { address } });
    } catch (err) {
      handleAddrErr(res, err);
    }
  });

  router.patch('/me/addresses/:id', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const address = await addressService.update(req.auth!.userId, String(req.params.id), {
        label: typeof b.label === 'string' ? b.label : undefined,
        addrLine: typeof b.addrLine === 'string' ? b.addrLine : undefined,
        pincode: typeof b.pincode === 'string' ? b.pincode : undefined,
        latDec: typeof b.latDec === 'number' ? b.latDec : undefined,
        lngDec: typeof b.lngDec === 'number' ? b.lngDec : undefined,
        isDefault: typeof b.isDefault === 'boolean' ? b.isDefault : undefined,
      });
      res.status(200).json({ success: true, data: { address } });
    } catch (err) {
      handleAddrErr(res, err);
    }
  });

  router.delete('/me/addresses/:id', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await addressService.remove(req.auth!.userId, String(req.params.id));
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleAddrErr(res, err);
    }
  });

  return router;
}
