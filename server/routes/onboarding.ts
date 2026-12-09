import express, { Router } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import { OnboardingDocService } from '../services/onboarding/onboardingDocService.js';
import type { OnboardingService } from '../services/onboarding/onboardingService.js';
import { AuthError } from '../services/otpService.js';

export function createOnboardingRouter(
  onboarding: OnboardingService,
  docs: OnboardingDocService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();
  const largeJsonParser = express.json({ limit: '8mb' });

  router.get('/onboarding/me', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await onboarding.getMyApplications(req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.put('/onboarding/shop', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await onboarding.upsertShopApplication(req.auth!.userId, {
        storeKind: body.storeKind === 'wholesale' ? 'wholesale' : 'retail',
        storeName: String(body.storeName ?? ''),
        ownerName: String(body.ownerName ?? ''),
        categoryCode: String(body.categoryCode ?? ''),
        billCat: body.billCat === 'gst' ? 'gst' : 'local',
        gstinCode: body.gstinCode !== undefined ? String(body.gstinCode ?? '') : null,
        fssaiCode: body.fssaiCode !== undefined ? String(body.fssaiCode ?? '') : null,
        panNumber: body.panNumber !== undefined ? String(body.panNumber ?? '') : null,
        bankIfsc: body.bankIfsc !== undefined ? String(body.bankIfsc ?? '') : null,
        bankAccountNumber: body.bankAccountNumber !== undefined ? String(body.bankAccountNumber ?? '') : null,
        upiVpa: body.upiVpa !== undefined ? String(body.upiVpa ?? '') : null,
        addrLine: String(body.addrLine ?? ''),
        pincode: String(body.pincode ?? ''),
        latDec: body.latDec !== undefined ? Number(body.latDec) : undefined,
        lngDec: body.lngDec !== undefined ? Number(body.lngDec) : undefined,
        submit: Boolean(body.submit),
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.put('/onboarding/driver', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const vehKind =
        body.vehKind === 'three_wheeler' || body.vehKind === 'mini_van' ? body.vehKind : 'two_wheeler';
      const data = await onboarding.upsertDriverApplication(req.auth!.userId, {
        vehKind,
        vehRegNo: String(body.vehRegNo ?? ''),
        dlNum: String(body.dlNum ?? ''),
        panNumber: body.panNumber !== undefined ? String(body.panNumber ?? '') : null,
        bankIfsc: body.bankIfsc !== undefined ? String(body.bankIfsc ?? '') : null,
        bankAccountNumber: body.bankAccountNumber !== undefined ? String(body.bankAccountNumber ?? '') : null,
        upiVpa: body.upiVpa !== undefined ? String(body.upiVpa ?? '') : null,
        cityCode: body.cityCode !== undefined ? String(body.cityCode ?? '') : null,
        submit: Boolean(body.submit),
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/onboarding/docs/upload', auth.requireAuth, largeJsonParser, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const scope = body.scope === 'driver' ? 'driver' : body.scope === 'shop' ? 'shop' : null;
      if (!scope) {
        throw new AuthError(400, 'INVALID_SCOPE', 'scope must be "shop" or "driver".');
      }
      const rawBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
      const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',', 2)[1] : rawBase64;
      if (!cleanBase64) {
        throw new AuthError(400, 'EMPTY_UPLOAD', 'fileBase64 payload is required.');
      }
      const fileBuffer = Buffer.from(cleanBase64, 'base64');
      const data = await docs.uploadDocument({
        actorUserId: req.auth!.userId,
        scope,
        targetId: String(body.targetId ?? ''),
        docKind: String(body.docKind ?? ''),
        maskedRef: typeof body.maskedRef === 'string' ? body.maskedRef : null,
        expiresUtc: typeof body.expiresUtc === 'string' ? body.expiresUtc : null,
        fileBuffer,
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/docs/:scope/:docId', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const scope = req.params.scope === 'driver' ? 'driver' : req.params.scope === 'shop' ? 'shop' : null;
      if (!scope) {
        throw new AuthError(400, 'INVALID_SCOPE', 'scope must be "shop" or "driver".');
      }
      const doc = await docs.readAuthorizedDocument({
        scope,
        docId: String(req.params.docId ?? ''),
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.activeRole,
      });
      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.setHeader('Content-Disposition', `inline; filename="${doc.fileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(doc.buffer);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
