import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { Knex } from 'knex';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertProdSafeStartup, validateEnvFlags } from './config/envGuard.js';
import { getDb } from './db/knex.js';
import { createAuthMiddleware, sendApiError } from './middleware/auth.js';
import { ConsoleErrorReporter, type IErrorReporter } from './services/errorReporter.js';
import { logStructured } from './services/logger.js';
import { createAdminRouter } from './routes/admin.js';
import { createAdminConsoleRouter } from './routes/adminConsole.js';
import { createAuthRouter } from './routes/auth.js';
import { createAddressesRouter } from './routes/addresses.js';
import { createBillsRouter } from './routes/bills.js';
import { createCatalogRouter } from './routes/catalog.js';
import { createCustomerTiersRouter } from './routes/customerTiers.js';
import { createDeliveryRouter } from './routes/delivery.js';
import { createDriverStatusRouter } from './routes/driverStatus.js';
import { createEventsRouter } from './routes/events.js';
import { createMediaRouter } from './routes/media.js';
import { createServiceCitiesRouter } from './routes/serviceCities.js';
import { createHomeBannersRouter } from './routes/homeBanners.js';
import { startBannerSweeper } from './services/bannerSweeper.js';
import { createOnboardingRouter } from './routes/onboarding.js';
import { createIntelligenceRouter } from './routes/intelligence.js';
import { createWholesaleRouter } from './routes/wholesale.js';
import { createPublicShopsRouter } from './routes/publicShops.js';
import { createRoleScopeRouter } from './routes/roleScopes.js';
import { createShopOwnerRouter } from './routes/shopOwner.js';
import { createServicesRouter } from './routes/services.js';
import { createProfilesRouter } from './routes/profiles.js';
import { ShopAnalyticsService } from './services/shopAnalyticsService.js';
import { ShopServicesService } from './services/shopServicesService.js';
import { ProfileService } from './services/profileService.js';
import { ProductMediaService } from './services/productMediaService.js';
import { createSupportRouter } from './routes/support.js';
import { AuthService } from './services/authService.js';
import { AddressService } from './services/billing/addressService.js';
import { BillPaymentService } from './services/billing/billPaymentService.js';
import { BillService } from './services/billing/billService.js';
import { startReservationSweeper } from './services/billing/stockReservation.js';
import { DbCatalogMatcher, type ICatalogMatcher } from './services/catalogMatcher.js';
import { CatalogEnrichWorker, resolveCatalogEnricher, type ICatalogEnricher } from './services/enrichWorker.js';
import { DeliveryLifecycleService } from './services/delivery/deliveryLifecycleService.js';
import { DeliveryQueryService } from './services/delivery/deliveryQueryService.js';
import { DispatchService } from './services/delivery/dispatchService.js';
import { startDispatchSweeper } from './services/delivery/dispatchSweeper.js';
import { LocationTrackingService } from './services/delivery/locationTrackingService.js';
import { WholesaleBuyerService } from './services/wholesale/wholesaleBuyerService.js';
import { WholesaleOwnerService } from './services/wholesale/wholesaleOwnerService.js';
import { WholesaleAnalyticsService } from './services/wholesale/wholesaleAnalyticsService.js';
import { ForecastService } from './services/intelligence/forecastService.js';
import { HouseholdListService } from './services/intelligence/householdListService.js';
import { RoleMapService } from './services/intelligence/roleMapService.js';
import { SmartCartService } from './services/intelligence/smartCartService.js';
import { AdminActionService } from './services/onboarding/adminActionService.js';
import { AdminService } from './services/onboarding/adminService.js';
import { DriverStatusService, startDriverExpirySweeper } from './services/onboarding/driverStatusService.js';
import { LocalPrivateStorage, type IFileStorage } from './services/onboarding/fileStorage.js';
import { OnboardingDocService } from './services/onboarding/onboardingDocService.js';
import { OnboardingService } from './services/onboarding/onboardingService.js';
import { resolveOtpProvider, type IOtpProvider } from './services/otpProvider.js';
import { InMemoryRateLimiter, readRateLimitConfig, type IRateLimiter } from './services/rateLimiter.js';
import { ShopService } from './services/shopService.js';
import { SseHub } from './services/sseHub.js';
import { HeuristicSuggestionProvider, type ISuggestionProvider } from './services/suggestionProvider.js';

const NODE_ENV = (process.env.NODE_ENV || 'development').trim();
const API_PORT = Number(process.env.API_PORT || 8444);

export interface CreateAppOptions {
  db?: Knex;
  otpProvider?: IOtpProvider;
  rateLimiter?: IRateLimiter;
  suggestionProvider?: ISuggestionProvider;
  sseHub?: SseHub;
  catalogMatcher?: ICatalogMatcher;
  catalogEnricher?: ICatalogEnricher;
  fileStorage?: IFileStorage;
  enableEnrichPolling?: boolean;
  enableReservationSweeper?: boolean;
  enableDriverExpirySweeper?: boolean;
  errorReporter?: IErrorReporter;
  env?: NodeJS.ProcessEnv;
}

/**
 * Parse allowed CORS origins from CORS_ALLOWED_ORIGINS.
 * In development, falls back to localhost Vite origins if unset.
 * In production, CORS_ALLOWED_ORIGINS is mandatory; startup refuses if missing/empty.
 */
export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = (env.CORS_ALLOWED_ORIGINS || '').trim();
  if (raw) {
    return raw
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  if ((env.NODE_ENV || 'development').trim().toLowerCase() === 'production') {
    throw new Error(
      '[ook-mart-api] FATAL: CORS_ALLOWED_ORIGINS must be configured when NODE_ENV=production.',
    );
  }
  return ['http://localhost:8443', 'http://127.0.0.1:8443', 'http://localhost:28443', 'http://127.0.0.1:28443'];
}

/** Build the standalone Express API application with allowlisted CORS, auth/RBAC, rate limits, and /api/health. */
export function createApp(options: CreateAppOptions = {}) {
  const env = options.env ?? process.env;
  const currentEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  validateEnvFlags(env);

  const app = express();
  const allowedOrigins = getAllowedOrigins(env);
  const rlConfig = readRateLimitConfig(env);
  const rateLimiter = options.rateLimiter ?? new InMemoryRateLimiter();
  const errorReporter = options.errorReporter ?? new ConsoleErrorReporter();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com', 'https://*.basemaps.cartocdn.com'],
          mediaSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'", ...allowedOrigins],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  const jsonParser = express.json({ limit: rlConfig.jsonBodyLimit });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/api/onboarding/docs/upload') {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Ook-Client'],
      credentials: true,
    }),
  );

  // Global IP API rate limit & no-store on dynamic API responses
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' && !req.path.startsWith('/events/stream') && !req.path.startsWith('/media/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const result = await rateLimiter.consume(`global:${ip}`, rlConfig.globalRateLimitMax, 60);
    if (!result.allowed) {
      sendApiError(res, 429, 'RATE_LIMITED', 'Too many API requests. Please slow down.', result.retryAfterSec);
      return;
    }
    next();
  });

  const pgConfigured = Boolean(options.db || (env.DATABASE_URL || '').trim() || (env.ORACLE_USER || '').trim());
  const knexDb = options.db ?? (pgConfigured ? getDb() : null);

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      if (!knexDb) {
        throw new Error('PostgreSQL / Oracle database connection not configured.');
      }
      await knexDb.raw('SELECT 1 AS ok');
      res.status(200).json({
        ok: true,
        status: 'healthy',
        service: 'ook-mart-api',
        env: currentEnv,
        db: 'knex',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      errorReporter.captureException(err, { route: '/api/health', method: 'GET', statusCode: 503 });
      res.status(503).json({
        ok: false,
        status: 'unhealthy',
        service: 'ook-mart-api',
        error: currentEnv === 'production' ? 'Database check failed.' : (err instanceof Error ? err.message : 'Database check failed'),
      });
    }
  });

  app.get('/api/public/ping', (_req: Request, res: Response) => {
    res.status(200).json({ success: true, data: { pong: true } });
  });

  if (knexDb) {
    const otpProvider = options.otpProvider ?? resolveOtpProvider(env);
    const authService = new AuthService(knexDb, otpProvider, rateLimiter, rlConfig, env);
    const authMw = createAuthMiddleware(knexDb, env);
    const shopService = new ShopService(knexDb, env);
    const sseHub = options.sseHub ?? new SseHub();
    const suggestionProvider = options.suggestionProvider ?? new HeuristicSuggestionProvider();
    const catalogMatcher = options.catalogMatcher ?? new DbCatalogMatcher(knexDb);
    const catalogEnricher = options.catalogEnricher ?? resolveCatalogEnricher(env);
    const enrichWorker = new CatalogEnrichWorker(knexDb, catalogEnricher, sseHub, env.GEMINI_API_KEY);
    if (options.enableEnrichPolling) {
      enrichWorker.start(Number(env.ENRICH_POLL_MS) || 1500);
    }

    const billService = new BillService(knexDb, rateLimiter, sseHub);
    const paymentService = new BillPaymentService(knexDb, sseHub, env);
    const addressService = new AddressService(knexDb);
    const fileStorage = options.fileStorage ?? new LocalPrivateStorage(env.PRIVATE_UPLOAD_DIR);
    const onboardingService = new OnboardingService(knexDb, sseHub, env);
    const onboardingDocService = new OnboardingDocService(knexDb, fileStorage);
    const driverStatusService = new DriverStatusService(knexDb, sseHub);
    const adminService = new AdminService(knexDb, sseHub);
    const adminActionService = new AdminActionService(knexDb, sseHub);
    const dispatchService = new DispatchService(knexDb, sseHub, env);
    const deliveryLifecycleService = new DeliveryLifecycleService(knexDb, sseHub, env);
    const deliveryQueryService = new DeliveryQueryService(knexDb, env);
    const locationTrackingService = new LocationTrackingService(knexDb, sseHub, rateLimiter, env);
    const wholesaleBuyerService = new WholesaleBuyerService(knexDb, sseHub);
    const wholesaleOwnerService = new WholesaleOwnerService(knexDb, sseHub);
    const wholesaleAnalyticsService = new WholesaleAnalyticsService(knexDb);
    const smartCartService = new SmartCartService(knexDb, billService, env);
    const forecastService = new ForecastService(knexDb, env);
    const householdListService = new HouseholdListService(knexDb);
    const roleMapService = new RoleMapService(knexDb, env);
    if (options.enableReservationSweeper ?? isEntrypoint) {
      startBannerSweeper(knexDb, sseHub, env);
      startReservationSweeper(knexDb, sseHub, Number(env.RESV_SWEEP_MS) || 30_000);
    }
    if (options.enableDriverExpirySweeper ?? isEntrypoint) {
      startDriverExpirySweeper(knexDb, sseHub, Number(env.DRIVER_SWEEP_MS) || 60_000);
      startDispatchSweeper(knexDb, dispatchService, sseHub, Number(env.DISPATCH_SWEEP_MS) || 30_000, env);
    }

    app.use('/api', createPublicShopsRouter(shopService, env, knexDb));
    app.use('/api', createCatalogRouter(knexDb, catalogMatcher, enrichWorker, authMw));
    app.use('/api', createAuthRouter(authService, authMw, env));
    app.use('/api', createOnboardingRouter(onboardingService, onboardingDocService, authMw));
    app.use('/api', createDriverStatusRouter(driverStatusService, authMw));
    app.use('/api', createDeliveryRouter(dispatchService, deliveryLifecycleService, deliveryQueryService, locationTrackingService, authMw));
    app.use('/api', createWholesaleRouter(knexDb, wholesaleBuyerService, wholesaleOwnerService, authMw, wholesaleAnalyticsService));
    app.use('/api', createIntelligenceRouter(smartCartService, forecastService, householdListService, roleMapService, authMw));
    app.use('/api', createAdminRouter(adminService, adminActionService, authMw));
    app.use('/api', createAdminConsoleRouter(knexDb, authMw, env, sseHub));
    app.use('/api', createRoleScopeRouter(knexDb, authMw));
    const shopAnalyticsService = new ShopAnalyticsService(knexDb);
    const shopServicesService = new ShopServicesService(knexDb, sseHub);
    const profileService = new ProfileService(knexDb, sseHub);
    const productMediaService = new ProductMediaService(knexDb);
    app.use('/api', createMediaRouter(productMediaService, authMw, sseHub));
    app.use(createServiceCitiesRouter(knexDb, authMw));
    app.use(createHomeBannersRouter(knexDb, authMw, env, sseHub, rateLimiter));
    app.use('/api', createShopOwnerRouter(shopService, authMw, sseHub, suggestionProvider, shopAnalyticsService));
    app.use('/api', createServicesRouter(shopServicesService, authMw));
    app.use('/api', createProfilesRouter(profileService, authMw, knexDb));
    app.use('/api', createCustomerTiersRouter(shopService, authMw));
    app.use('/api', createBillsRouter(billService, paymentService, authMw));
    app.use('/api', createAddressesRouter(addressService, authMw));
    app.use('/api', createSupportRouter(knexDb, authMw));
    app.use('/api', createEventsRouter(knexDb, authMw, sseHub));
  }

  app.use('/api', (_req: Request, res: Response) => {
    sendApiError(res, 404, 'NOT_FOUND', 'Endpoint not found.');
  });

  if (currentEnv === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    const mainHtml = path.join(distDir, 'index.html');
    const adminHtml = path.join(distDir, 'admin', 'index.html');
    if (fs.existsSync(mainHtml)) {
      app.use(express.static(distDir));
      app.get('/admin', (_req: Request, res: Response) => {
        if (fs.existsSync(adminHtml)) {
          res.sendFile(adminHtml);
          return;
        }
        res.status(404).send('Admin dashboard disabled in this build.');
      });
      app.get('/admin/*splat', (_req: Request, res: Response) => {
        if (fs.existsSync(adminHtml)) {
          res.sendFile(adminHtml);
          return;
        }
        res.status(404).send('Admin dashboard disabled in this build.');
      });
      app.get('/*splat', (_req: Request, res: Response) => {
        res.sendFile(mainHtml);
      });
    }
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Error && err.message.startsWith('Origin not allowed by CORS')) {
      sendApiError(res, 403, 'CORS_FORBIDDEN', err.message);
      return;
    }
    const statusErr = err as { type?: string; status?: number; message?: string };
    if (statusErr?.type === 'entity.too.large' || statusErr?.status === 413) {
      sendApiError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds allowed size limit.');
      return;
    }
    if (err instanceof SyntaxError && statusErr?.status === 400) {
      sendApiError(res, 400, 'INVALID_JSON', 'Malformed JSON request body.');
      return;
    }
    errorReporter.captureException(err, { route: req.path, method: req.method, statusCode: 500 });
    const msg =
      currentEnv === 'production'
        ? 'Internal server error.'
        : (err instanceof Error ? err.message : 'Internal server error.');
    sendApiError(res, 500, 'INTERNAL_ERROR', msg);
  });

  return app;
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

async function main() {
  await assertProdSafeStartup(process.env);
  const app = createApp();
  app.listen(API_PORT, '0.0.0.0', () => {
    logStructured('info', 'server_started', { port: API_PORT, env: NODE_ENV });
  });
}

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
