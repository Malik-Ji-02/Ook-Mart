import { Router, type Request, type Response } from 'express';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import { AuthService, normalizeRoleParam, type AuthSessionResult } from '../services/authService.js';
import { parseCookieHeader } from '../services/tokenService.js';

const REFRESH_COOKIE_NAME = 'ook_refresh';

function setRefreshCookie(res: Response, refreshToken: string, env: NodeJS.ProcessEnv): void {
  const isProd = (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/api/auth',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response, env: NodeJS.ProcessEnv): void {
  const isProd = (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/api/auth',
  });
}

function isNativeClient(req: Request): boolean {
  return String(req.headers['x-ook-client'] || '').trim().toLowerCase() === 'native';
}

function buildSessionResponse(req: Request, res: Response, session: AuthSessionResult, env: NodeJS.ProcessEnv) {
  setRefreshCookie(res, session.refreshToken, env);
  const data: Record<string, unknown> = {
    accessToken: session.accessToken,
    expiresInSec: session.expiresInSec,
    activeRole: session.activeRole,
    roles: session.roles,
    needsName: session.needsName,
    user: session.user,
  };
  if (isNativeClient(req)) {
    data.refreshToken = session.refreshToken;
  }
  return { success: true, data };
}

export function createAuthRouter(
  authService: AuthService,
  mw: ReturnType<typeof createAuthMiddleware>,
  env: NodeJS.ProcessEnv = process.env,
): Router {
  const router = Router();

  router.post('/auth/otp/request', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
      const result = await authService.requestOtp(body.phone, clientIp, body.purpose);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/otp/verify', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await authService.verifyOtpForProof({
        phone: body.phone,
        code: body.code,
        challengeId: body.challengeId,
        purpose: body.purpose,
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/signup', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const session = await authService.signupWithPassword({
        phone: body.phone,
        name: body.name,
        password: body.password,
        proofToken: body.proofToken,
      });
      res.status(201).json(buildSessionResponse(req, res, session, env));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
      const session = await authService.loginWithPassword({
        phone: body.phone,
        password: body.password,
        clientIp,
      });
      res.status(200).json(buildSessionResponse(req, res, session, env));
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await authService.resetPasswordWithProof({
        phone: body.phone,
        newPassword: body.newPassword,
        proofToken: body.proofToken,
      });
      clearRefreshCookie(res, env);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/change-password', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const body = (req.body || {}) as Record<string, unknown>;
      const currentRefreshToken =
        cookies[REFRESH_COOKIE_NAME] ||
        (isNativeClient(req) && typeof body.refreshToken === 'string' ? body.refreshToken : undefined);
      const result = await authService.changePassword({
        userId: req.auth!.userId,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        currentRefreshToken,
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/reauth', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await authService.verifyReauth(req.auth!.userId, body.password);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/refresh', async (req: Request, res: Response) => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const body = (req.body || {}) as Record<string, unknown>;
      const rawToken =
        cookies[REFRESH_COOKIE_NAME] ||
        (isNativeClient(req) && typeof body.refreshToken === 'string' ? body.refreshToken : '');
      const preferredRole = body.activeRole ? normalizeRoleParam(body.activeRole) : undefined;
      const session = await authService.refreshSession(rawToken, preferredRole);
      res.status(200).json(buildSessionResponse(req, res, session, env));
    } catch (err) {
      clearRefreshCookie(res, env);
      handleRouteError(res, err);
    }
  });

  router.post('/auth/logout', async (req: Request, res: Response) => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const body = (req.body || {}) as Record<string, unknown>;
      const rawToken =
        cookies[REFRESH_COOKIE_NAME] ||
        (typeof body.refreshToken === 'string' ? body.refreshToken : undefined);
      await authService.logout(rawToken);
      clearRefreshCookie(res, env);
      res.status(200).json({ success: true, data: { loggedOut: true } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/auth/switch-role', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const targetRole = normalizeRoleParam(body.role);
      const result = await authService.switchRole(req.auth!.userId, targetRole);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/me', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await authService.getMe(req.auth!.userId, req.auth!.activeRole);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/me', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const updated = await authService.updateMe(req.auth!.userId, {
        fullName: typeof body.fullName === 'string' ? body.fullName : undefined,
        emailAddr: body.emailAddr === null || typeof body.emailAddr === 'string' ? body.emailAddr : undefined,
        cityCode: body.cityCode === null || typeof body.cityCode === 'string' ? body.cityCode : undefined,
      });
      res.status(200).json({ success: true, data: { user: updated } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/me/qr-token', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const qr = await authService.getOrCreateQrToken(req.auth!.userId);
      res.status(200).json({ success: true, data: qr });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/me/qr-token/rotate', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const qr = await authService.rotateQrToken(req.auth!.userId);
      res.status(200).json({ success: true, data: qr });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
