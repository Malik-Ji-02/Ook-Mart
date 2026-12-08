import { Router, type Response } from 'express';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { BillPaymentService } from '../services/billing/billPaymentService.js';
import type { BillService } from '../services/billing/billService.js';
import { BillingRuleError, type FulfillMode, type ShopkeeperDiscountInput } from '../services/billing/moneyEngine.js';

function handleBillRouteError(res: Response, err: unknown): void {
  if (err instanceof BillingRuleError) {
    sendApiError(res, err.statusCode, err.code, err.message);
    return;
  }
  handleRouteError(res, err);
}

function parseItems(raw: unknown): Array<{ invItemId: string; qty: number }> {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BillingRuleError(400, 'EMPTY_BILL', 'items must be a non-empty array.');
  }
  return raw.map((it) => {
    const r = it as Record<string, unknown>;
    return {
      invItemId: typeof r?.invItemId === 'string' ? r.invItemId : '',
      qty: typeof r?.qty === 'number' ? Math.trunc(r.qty) : 0,
    };
  });
}

function parseManualDiscount(raw: unknown): ShopkeeperDiscountInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const mode = r.mode === 'pct' ? 'pct' : r.mode === 'amount' ? 'amount' : null;
  if (!mode || typeof r.value !== 'number') {
    throw new BillingRuleError(400, 'INVALID_DISCOUNT', 'manualDiscount must specify mode (amount|pct) and numeric value.');
  }
  return { mode, value: r.value };
}

export function createBillsRouter(
  billService: BillService,
  paymentService: BillPaymentService,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  // Shared preview endpoint (server computes exact totals from DB prices; client totals ignored)
  router.post('/bills/preview', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const shopId = typeof body.shopId === 'string' ? body.shopId : '';
      const fulfillMode: FulfillMode = body.fulfillMode === 'delivery' ? 'delivery' : 'pickup';
      const custUserId =
        req.auth!.activeRole === 'shopkeeper'
          ? (typeof body.custUserId === 'string' ? body.custUserId : null)
          : req.auth!.userId;
      const preview = await billService.previewBill({
        shopId,
        custUserId,
        fulfillMode,
        posStateCode: typeof body.posStateCode === 'string' ? body.posStateCode : null,
        manualDiscount: req.auth!.activeRole === 'shopkeeper' ? parseManualDiscount(body.manualDiscount) : null,
        items: parseItems(body.items),
      });
      res.status(200).json({ success: true, data: { preview } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  // ── Shopkeeper POS & Cart Queue Routes ───────────────────────────────────────────────────────────────
  router.post('/shop/customer-lookup', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await billService.customerLookup(req.ownedShop!.id, req.auth!.userId, {
        qrToken: typeof body.qrToken === 'string' ? body.qrToken : undefined,
        phone: typeof body.phone === 'string' ? body.phone : undefined,
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.createWalkInBill(req.ownedShop!.id, req.auth!.userId, {
        custUserId: typeof body.custUserId === 'string' ? body.custUserId : null,
        custPhone: typeof body.custPhone === 'string' ? body.custPhone : null,
        qrToken: typeof body.qrToken === 'string' ? body.qrToken : null,
        fulfillMode: body.fulfillMode === 'delivery' ? 'delivery' : 'pickup',
        manualDiscount: parseManualDiscount(body.manualDiscount),
        items: parseItems(body.items),
        verifyNow: body.verifyNow === true,
      });
      res.status(201).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.get('/shop/bills', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bills = await billService.listShopBills(req.ownedShop!.id, {
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
        cat: typeof req.query.cat === 'string' ? req.query.cat : undefined,
        fromUtc: typeof req.query.fromUtc === 'string' ? req.query.fromUtc : undefined,
        toUtc: typeof req.query.toUtc === 'string' ? req.query.toUtc : undefined,
      });
      res.status(200).json({ success: true, data: { bills } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.get('/shop/bills/:id', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await billService.getBillForActor(String(req.params.id), 'shopkeeper', req.auth!.userId, req.ownedShop!.id);
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.patch('/shop/bills/:id', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.editBill({
        billId: String(req.params.id),
        actorRole: 'shopkeeper',
        actorUserId: req.auth!.userId,
        ownedShopId: req.ownedShop!.id,
        items: body.items !== undefined ? parseItems(body.items) : undefined,
        fulfillMode: body.fulfillMode === 'delivery' ? 'delivery' : body.fulfillMode === 'pickup' ? 'pickup' : undefined,
        manualDiscount: body.manualDiscount !== undefined ? parseManualDiscount(body.manualDiscount) : undefined,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills/:id/verify', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await billService.transitionState({
        billId: String(req.params.id),
        toState: 'verified',
        actorRole: 'shopkeeper',
        actorUserId: req.auth!.userId,
        ownedShopId: req.ownedShop!.id,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills/:id/reject', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.transitionState({
        billId: String(req.params.id),
        toState: 'cancelled',
        actorRole: 'shopkeeper',
        actorUserId: req.auth!.userId,
        ownedShopId: req.ownedShop!.id,
        reason: typeof body.reason === 'string' ? body.reason : 'Rejected by shopkeeper',
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills/:id/payment-qr', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await paymentService.createPaymentQr({
        billId: String(req.params.id),
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills/:id/confirm-payment', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const method = body.method === 'cash' ? 'cash' : body.method === 'online' ? 'online' : 'upi_qr';
      const bill = await paymentService.confirmPayment({
        billId: String(req.params.id),
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
        actorRole: 'shopkeeper',
        amountPaise: typeof body.amountPaise === 'number' ? body.amountPaise : undefined,
        method,
        utrRef: typeof body.utrRef === 'string' ? body.utrRef : null,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/shop/bills/:id/close', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await paymentService.closeBill({
        billId: String(req.params.id),
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  // ── Customer Cart / Draft / Order / Cancel Routes ────────────────────────────────────────────────────
  router.post('/me/bills', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.createCustomerDraft(req.auth!.userId, {
        shopId: typeof body.shopId === 'string' ? body.shopId : '',
        fulfillMode: body.fulfillMode === 'delivery' ? 'delivery' : 'pickup',
        addressId: typeof body.addressId === 'string' ? body.addressId : null,
        items: parseItems(body.items),
      });
      res.status(201).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.get('/me/bills', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bills = await billService.listCustomerBills(req.auth!.userId);
      res.status(200).json({ success: true, data: { bills } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.get('/me/bills/:id', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await billService.getBillForActor(String(req.params.id), 'customer', req.auth!.userId);
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.patch('/me/bills/:id', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.editBill({
        billId: String(req.params.id),
        actorRole: 'customer',
        actorUserId: req.auth!.userId,
        items: body.items !== undefined ? parseItems(body.items) : undefined,
        fulfillMode: body.fulfillMode === 'delivery' ? 'delivery' : body.fulfillMode === 'pickup' ? 'pickup' : undefined,
        addressId: typeof body.addressId === 'string' ? body.addressId : null,
        ackShopEdits: body.ackShopEdits === true,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/me/bills/:id/submit', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const bill = await billService.transitionState({
        billId: String(req.params.id),
        toState: 'submitted',
        actorRole: 'customer',
        actorUserId: req.auth!.userId,
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  router.post('/me/bills/:id/cancel', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const bill = await billService.transitionState({
        billId: String(req.params.id),
        toState: 'cancelled',
        actorRole: 'customer',
        actorUserId: req.auth!.userId,
        reason: typeof body.reason === 'string' ? body.reason : 'Cancelled by customer',
      });
      res.status(200).json({ success: true, data: { bill } });
    } catch (err) {
      handleBillRouteError(res, err);
    }
  });

  return router;
}
