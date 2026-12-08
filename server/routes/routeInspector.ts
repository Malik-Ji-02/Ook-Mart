import type { Express } from 'express';
import { REQUIRE_AUTH_TAG } from '../middleware/auth.js';

export interface InspectedRoute {
  method: string;
  path: string;
  hasRequireAuth: boolean;
}

interface ExpressLayer {
  route?: {
    path?: string | string[];
    methods?: Record<string, boolean>;
    stack?: Array<{ handle?: unknown }>;
  };
  name?: string;
  rawPath?: string;
  regexp?: RegExp & { fast_slash?: boolean };
  path?: string;
  handle?: {
    stack?: ExpressLayer[];
  };
}

function joinPaths(prefix: string, suffix: string): string {
  const cleanPrefix = prefix === '/' ? '' : prefix.replace(/\/+$/, '');
  const cleanSuffix = suffix === '/' ? '' : suffix.startsWith('/') ? suffix : `/${suffix}`;
  const combined = `${cleanPrefix}${cleanSuffix}`;
  return combined || '/';
}

function extractMountPrefix(layer: ExpressLayer): string {
  if (typeof layer.rawPath === 'string') return layer.rawPath;
  if (typeof layer.path === 'string') return layer.path;
  if (!layer.regexp || layer.regexp.fast_slash) return '';
  const src = layer.regexp.source;
  const cleaned = src
    .replace('^\\/', '/')
    .replace('\\/?(?=\\/|$)', '')
    .replace('\\/?$', '')
    .replace(/\\\//g, '/');
  return cleaned.startsWith('/') ? cleaned : '';
}

function walkStack(layers: ExpressLayer[], prefix: string, out: InspectedRoute[]): void {
  for (const layer of layers) {
    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path || '/'];
      const methods = Object.keys(layer.route.methods || {}).filter((m) => layer.route?.methods?.[m]);
      const hasRequireAuth = Boolean(
        layer.route.stack?.some((s) => Boolean((s.handle as Record<symbol, boolean> | undefined)?.[REQUIRE_AUTH_TAG])),
      );
      for (const rp of routePaths) {
        const fullPath = joinPaths(prefix, String(rp));
        for (const m of methods) {
          out.push({ method: m.toUpperCase(), path: fullPath, hasRequireAuth });
        }
      }
      continue;
    }

    if (layer.name === 'router' && layer.handle?.stack) {
      const subPrefix = joinPaths(prefix, extractMountPrefix(layer));
      walkStack(layer.handle.stack, subPrefix, out);
    }
  }
}

/** Enumerates every registered Express route on `app` along with whether `requireAuth` is attached. */
export function inspectExpressRoutes(app: Express): InspectedRoute[] {
  const out: InspectedRoute[] = [];
  const rootRouter = (app as unknown as { router?: { stack?: ExpressLayer[] }; _router?: { stack?: ExpressLayer[] } }).router
    ?? (app as unknown as { _router?: { stack?: ExpressLayer[] } })._router;
  if (rootRouter?.stack) {
    walkStack(rootRouter.stack, '', out);
  }
  return out;
}
