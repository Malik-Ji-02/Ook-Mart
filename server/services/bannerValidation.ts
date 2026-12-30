import { isIP } from 'node:net';
import type { Knex } from 'knex';
import { requireCity } from './serviceCity.js';
import { AuthError } from './otpService.js';
import type { BannerInput, ClickKind } from './bannerTypes.js';

function invalid(message = 'Invalid banner details.'): never {
  throw new AuthError(400, 'INVALID_BANNER', message);
}
function stringField(value: unknown, max: number, required = false): string | null {
  if (value == null || value === '') return required ? invalid() : null;
  if (typeof value !== 'string') return invalid();
  const s = value.trim();
  if ((!s && required) || s.length > max || /[\x00-\x1f\x7f]/.test(s)) return invalid();
  return s || null;
}
function publicHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (h === 'localhost' || h.endsWith('.localhost') || ['.local', '.localdomain', '.internal', '.lan', '.home'].some(suffix => h.endsWith(suffix)) || !h.includes('.')) return false;
  if (isIP(h)) {
    const [a, b] = h.split('.').map(Number);
    return isIP(h) === 4 && a !== 0 && a !== 10 && a !== 127 && a < 224 &&
      !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && b === 168) && !(a === 100 && b >= 64 && b <= 127) &&
      !(a === 198 && (b === 18 || b === 19));
  }
  return true;
}
function timestamp(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{3})?)?Z$/.test(value)) return invalid();
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : invalid();
}
export async function validateBanner(db: Knex, input: Partial<BannerInput>) {
  const cityCode = input.cityCode ? (await requireCity(db, input.cityCode)).code : null;
  const title = stringField(input.titleInternal, 120, true)!;
  const alt = stringField(input.altText, 200, true)!;
  const advertiser = stringField(input.advertiserName, 120);
  const notes = stringField(input.notes, 500);
  const kind = input.clickKind as ClickKind;
  if (!['none', 'shop', 'service_category', 'search', 'external'].includes(kind)) return invalid();
  let target = stringField(input.clickTarget, 500);
  if (kind === 'none') target = null;
  else if (!target) return invalid('A click target is required.');
  else if (kind === 'search' && target.length > 80) return invalid('Search is too long.');
  else if (kind === 'external') {
    try {
      const url = new URL(target);
      if (url.protocol !== 'https:' || url.username || url.password || !publicHost(url.hostname) || url.href.length > 500) return invalid('Use a public HTTPS URL.');
      target = url.href;
    } catch { return invalid('Use a public HTTPS URL.'); }
  } else if (kind === 'shop') {
    if (!(await db('shop_store').where({ id: target, store_kind: 'retail', verify_state: 'verified', app_state: 'approved', is_susp: 0 }).andWhere(function () { this.where('sells_products', 1).orWhere('offers_services', 1); }).first())) return invalid('Choose a visible retail shop.');
  } else if (kind === 'service_category') {
    if (!(await db('service_category').where({ id: target, is_active: 1 }).first())) return invalid('Choose an active service category.');
  }
  const start = timestamp(input.startUtc);
  const end = timestamp(input.endUtc);
  if (start && end && end <= start) return invalid('End must be after start.');
  if (typeof input.isActive !== 'boolean' || !Number.isSafeInteger(input.sortOrder) || input.sortOrder! < 0 || input.sortOrder! > 100000) return invalid();
  return { city_code: cityCode, title_internal: title, advertiser_name: advertiser, notes, alt_text: alt, click_kind: kind,
    click_target: target, start_utc: start, end_utc: end, is_active: input.isActive ? 1 : 0, sort_order: input.sortOrder };
}
