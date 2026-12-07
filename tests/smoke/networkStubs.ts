import fs from 'fs';
import path from 'path';
import type { BrowserContext, Page } from '@playwright/test';

const FIXTURES_DIR = path.resolve(process.cwd(), 'tests/smoke/fixtures');
const PLACEHOLDER_PHOTO = fs.readFileSync(path.join(FIXTURES_DIR, 'placeholder-photo.png'));
const MAP_TILE = fs.readFileSync(path.join(FIXTURES_DIR, 'map-tile.png'));
const QR_PLACEHOLDER = fs.readFileSync(path.join(FIXTURES_DIR, 'qr-placeholder.png'));

const MAP_EMBED_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#eef2e6;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center}
  .pin{background:#285c3c;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.15)}
</style></head>
<body><div class="pin">Panipat Demo Map (Offline Stub)</div></body>
</html>`;

export function isLocalRequest(rawUrl: string): boolean {
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('about:')) {
    return true;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return true;
  }
}

export async function installDeterministicHarness(
  page: Page,
  context: BrowserContext,
): Promise<Set<string>> {
  const interceptedUrls = new Set<string>();

  await context.setGeolocation({ latitude: 29.3885, longitude: 76.9652 });

  // Fixed clock while keeping timers running naturally for 3s toasts
  await page.clock.install({ time: new Date('2026-12-07T03:30:00Z') });

  // Fixed deterministic customer QR token
  await page.addInitScript(() => {
    if (!window.localStorage.getItem('ook_customer_qr_token')) {
      window.localStorage.setItem('ook_customer_qr_token', JSON.stringify('OOK-CUST-DEMO-2026'));
    }
  });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (isLocalRequest(url)) {
      return route.continue();
    }

    interceptedUrls.add(url);
    const parsed = new URL(url);
    const host = parsed.hostname;
    const resourceType = req.resourceType();

    if (host === 'api.qrserver.com') {
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: QR_PLACEHOLDER,
      });
    }

    if (host.includes('basemaps.cartocdn.com') || host === 'tile.openstreetmap.org') {
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: MAP_TILE,
      });
    }

    if (host.includes('openstreetmap.org') && parsed.pathname.includes('embed')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: MAP_EMBED_HTML,
      });
    }

    if (
      resourceType === 'image' ||
      host.includes('unsplash.com') ||
      /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(parsed.pathname)
    ) {
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: PLACEHOLDER_PHOTO,
      });
    }

    if (resourceType === 'stylesheet' || host === 'fonts.googleapis.com') {
      return route.fulfill({
        status: 200,
        contentType: 'text/css; charset=utf-8',
        body: '/* stubbed external stylesheet */',
      });
    }

    if (resourceType === 'font' || host === 'fonts.gstatic.com') {
      return route.abort('blockedbyclient');
    }

    return route.abort('blockedbyclient');
  });

  return interceptedUrls;
}

export function printInterceptedUrls(testTitle: string, urls: Set<string>): void {
  const sorted = Array.from(urls).sort();
  console.log(`\n[network-stubs] ${testTitle} — intercepted ${sorted.length} external URL(s):`);
  for (const u of sorted) {
    console.log(`  - ${u}`);
  }
}
