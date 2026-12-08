import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { databaseMiddleware } from './apiMiddleware.js';
import { assertProdSafeStartup, validateEnvFlags } from './config/envGuard.js';
import { db, initDb } from './db.js';

const NODE_ENV = process.env.NODE_ENV || 'development';
const API_PORT = Number(process.env.API_PORT || 8444);

/**
 * Parse allowed CORS origins from CORS_ALLOWED_ORIGINS.
 * In development, falls back to localhost Vite origins if unset.
 * In production, CORS_ALLOWED_ORIGINS is mandatory; startup refuses if missing/empty.
 */
export function getAllowedOrigins(): string[] {
  const raw = (process.env.CORS_ALLOWED_ORIGINS || '').trim();
  if (raw) {
    return raw
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  if (NODE_ENV === 'production') {
    throw new Error(
      '[ook-mart-api] FATAL: CORS_ALLOWED_ORIGINS must be configured when NODE_ENV=production.',
    );
  }
  return ['http://localhost:8443', 'http://127.0.0.1:8443'];
}

/** Build the standalone Express API application with allowlisted CORS and /api/health. */
export function createApp() {
  validateEnvFlags(process.env);
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.disable('x-powered-by');

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    }),
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    try {
      initDb();
      db.prepare('SELECT 1 AS ok').get();
      res.status(200).json({
        ok: true,
        status: 'healthy',
        service: 'ook-mart-api',
        env: NODE_ENV,
        db: 'sqlite',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        status: 'unhealthy',
        service: 'ook-mart-api',
        error: err instanceof Error ? err.message : 'Database check failed',
      });
    }
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    databaseMiddleware(req, res, next);
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof Error && err.message.startsWith('Origin not allowed by CORS')) {
      res.status(403).json({ success: false, error: err.message });
      return;
    }
    next(err);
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
    console.log(`[ook-mart-api] listening on http://127.0.0.1:${API_PORT} (${NODE_ENV})`);
  });
}

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
