import { apiJson } from '../app/authClient';
import {
  Product,
  Shop,
  PanipatPreset,
  defaultPanipatLocation,
  shops,
  allProducts,
  panipatPresets,
} from './panipatSeedData';

export type { Product, Shop, PanipatPreset };
export { defaultPanipatLocation, shops, allProducts, panipatPresets };

export interface ServiceAreaConfig {
  cityCode: string;
  cityName: string;
  stateName: string;
  centerLat: number;
  centerLng: number;
  maxRadiusKm: number;
}

export interface ShopInventoryItemDto {
  id: string;
  shopId: string;
  catItemId: string;
  name: string;
  brand: string;
  size: string;
  category: string;
  mrpPaise: number;
  sellPaise: number;
  price: number;
  original_price: number;
  stockQty: number;
  resvQty: number;
  availableQty: number;
  inStock: boolean;
  lowThresh: number;
  hsnConf: boolean;
  hsnCode: string | null;
  effectiveGstBps: number;
  isActive: boolean;
  catVerifyState: string;
  imageUrl?: string | null;
  thumbUrl?: string | null;
  photoSource?: 'shop' | 'catalog' | 'none';
  ownImgStatus?: string;
  ownImgRejectReason?: string | null;
  ownPreviewUrl?: string | null;
  barcodeEan: string | null;
  img: string;
  updatedUtc: string;
}

export interface ShopTierConfigDto {
  tierCode: 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';
  tierRank: number;
  minSpendPaise: number;
  discBps: number;
}

export interface ShopCustomerTierDto {
  custUserId: string;
  fullName: string;
  phoneMasked: string;
  tierCode: 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';
  totalSpendPaise: number;
  pointsBal: number;
  isManualOvrd: boolean;
  ovrdReason: string | null;
  updatedUtc: string;
}

export interface CustomerShopTierEntry {
  shopId: string;
  shopName: string;
  tierCode: 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';
  discBps: number;
  totalSpendPaise: number;
  pointsBal: number;
  isManualOvrd: boolean;
  ovrdReason: string | null;
  nextTier: ShopTierConfigDto | null;
  roadmap: ShopTierConfigDto[];
}

export interface TierSuggestionDto {
  kind: 'customer_tier_upgrade' | 'tier_config_tune';
  custUserId?: string;
  customerName?: string;
  currentTier?: 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';
  suggestedTier?: 'bronze' | 'silver' | 'gold' | 'diamond' | 'platinum';
  suggestedDiscBps?: number;
  reason: string;
}

export interface RouteEstimate {
  straightDistanceKm: number;
  roadDistanceKm: number;
  walkingMins: number;
  twoWheelerMins: number;
  drivingMins: number;
  deliveryTimeEstimateMins: number;
  deliveryFee: number;
  isFreeDeliveryEligible: boolean;
  freeDeliveryThreshold: number;
  deliveryZone: 'Express 15-min (<2 km)' | 'Standard Delivery (2-5 km)' | 'Extended City (5-8 km)' | 'Suburban Zone (>8 km)';
}

export function haversineDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const toRadians = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRadians(to.lat - from.lat);
  const dLon = toRadians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(6371 * c * 10) / 10;
}

export function calculateRouteEstimate(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  cartTotal: number = 0,
): RouteEstimate {
  const straightDistanceKm = haversineDistanceKm(from, to);
  const roadDistanceKm = Math.round(straightDistanceKm * 1.25 * 10) / 10;
  const walkingMins = Math.max(1, Math.round((roadDistanceKm / 4.5) * 60));
  const twoWheelerMins = Math.max(2, Math.round((roadDistanceKm / 18) * 60));
  const drivingMins = Math.max(3, Math.round((roadDistanceKm / 26) * 60));
  const deliveryTimeEstimateMins = 10 + twoWheelerMins;

  let deliveryFee = 15;
  let freeDeliveryThreshold = 199;
  let deliveryZone: RouteEstimate['deliveryZone'] = 'Express 15-min (<2 km)';
  if (roadDistanceKm <= 2.2) {
    deliveryFee = 15; freeDeliveryThreshold = 199; deliveryZone = 'Express 15-min (<2 km)';
  } else if (roadDistanceKm <= 5.0) {
    deliveryFee = 25; freeDeliveryThreshold = 299; deliveryZone = 'Standard Delivery (2-5 km)';
  } else if (roadDistanceKm <= 8.5) {
    deliveryFee = 40; freeDeliveryThreshold = 499; deliveryZone = 'Extended City (5-8 km)';
  } else {
    deliveryFee = 60; freeDeliveryThreshold = 799; deliveryZone = 'Suburban Zone (>8 km)';
  }
  const isFreeDeliveryEligible = cartTotal >= freeDeliveryThreshold;
  if (isFreeDeliveryEligible) deliveryFee = 0;

  return {
    straightDistanceKm,
    roadDistanceKm,
    walkingMins,
    twoWheelerMins,
    drivingMins,
    deliveryTimeEstimateMins,
    deliveryFee,
    isFreeDeliveryEligible,
    freeDeliveryThreshold,
    deliveryZone,
  };
}

export function getNearbyShops(currentLocation?: { lat: number; lng: number }): Shop[] {
  const loc = currentLocation ?? defaultPanipatLocation;
  return [...shops]
    .map((shop) => ({
      ...shop,
      distance: String(haversineDistanceKm(loc, { lat: shop.lat, lng: shop.lng })),
    }))
    .sort((a, b) => Number(a.distance) - Number(b.distance));
}

export async function fetchPublicConfigApi(): Promise<ServiceAreaConfig | null> {
  try {
    const res = await fetch('/api/public/config', { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.data?.serviceArea ?? null;
  } catch {
    return null;
  }
}

export async function fetchShopsFromApi(userLat?: number, userLng?: number): Promise<Shop[]> {
  const params = new URLSearchParams();
  if (Number.isFinite(userLat)) params.set('lat', String(userLat));
  if (Number.isFinite(userLng)) params.set('lng', String(userLng));
  try {
    const res = await fetch(`/api/public/shops?${params.toString()}`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.shops) && data.shops.length > 0) {
        return data.shops.map((s: any) => ({
          ...s,
          id: String(s.id),
          min: s.min ?? 199,
          products: Array.isArray(s.products) ? s.products : [],
        }));
      }
    }
  } catch {
    // Graceful offline fallback
  }
  return getNearbyShops({
    lat: userLat ?? defaultPanipatLocation.lat,
    lng: userLng ?? defaultPanipatLocation.lng,
  });
}

export async function fetchPublicShopDetailApi(shopId: string, lat?: number, lng?: number): Promise<{ shop: Shop; inventory: ShopInventoryItemDto[] } | null> {
  const params = new URLSearchParams();
  if (Number.isFinite(lat)) params.set('lat', String(lat));
  if (Number.isFinite(lng)) params.set('lng', String(lng));
  const res = await fetch(`/api/public/shops/${encodeURIComponent(shopId)}?${params.toString()}`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const body = await res.json();
  return body?.data ?? null;
}

export async function fetchProductsFromApi(category?: string, search?: string): Promise<Product[]> {
  try {
    const params = new URLSearchParams();
    if (category && category !== 'All essentials') params.set('category', category);
    if (search) params.set('q', search);

    const res = await fetch(`/api/public/search?${params.toString()}`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.products) && data.products.length > 0) {
        const byKey = new Map<string, Product>();
        for (const item of data.products as Product[]) {
          const dedupKey = item.catItemId || item.name;
          const prev = byKey.get(dedupKey);
          if (!prev || item.price < prev.price) {
            byKey.set(dedupKey, item);
          }
        }
        return Array.from(byKey.values());
      }
    }
  } catch {
    // Graceful offline fallback
  }
  return allProducts.filter((p) => {
    const matchesCat = !category || category === 'All essentials' || p.category === category;
    const matchesSearch = !search || p.name.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });
}

export async function fetchShopMeApi(): Promise<{ shop: any }> {
  return apiJson('/api/shop/me');
}

export async function patchShopMeApi(patch: {
  isOpen?: boolean;
  isDelivNow?: boolean;
  ownDelivOnly?: boolean;
  minDelivFeePaise?: number;
  minOrderPaise?: number;
}): Promise<{ shop: any }> {
  return apiJson('/api/shop/me', { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function fetchShopInventoryApi(): Promise<{ items: ShopInventoryItemDto[] }> {
  return apiJson('/api/shop/inventory');
}

export async function patchShopInventoryItemApi(
  invItemId: string,
  patch: { sellPaise?: number; mrpPaise?: number; stockQty?: number; lowThresh?: number; isActive?: boolean },
): Promise<{ item: ShopInventoryItemDto }> {
  return apiJson(`/api/shop/inventory/${encodeURIComponent(invItemId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function fetchShopTiersApi(): Promise<{ tiers: ShopTierConfigDto[] }> {
  return apiJson('/api/shop/tiers');
}

export async function putShopTiersApi(tiers: ShopTierConfigDto[]): Promise<{ tiers: ShopTierConfigDto[] }> {
  return apiJson('/api/shop/tiers', { method: 'PUT', body: JSON.stringify({ tiers }) });
}

export async function fetchShopCustomersApi(): Promise<{ customers: ShopCustomerTierDto[] }> {
  return apiJson('/api/shop/customers');
}

export async function putCustomerTierOverrideApi(
  customerId: string,
  body: { tierCode: string; reason?: string; isManualOvrd?: boolean },
): Promise<{ customerTier: any }> {
  return apiJson(`/api/shop/customers/${encodeURIComponent(customerId)}/tier`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function postTierSuggestionsApi(): Promise<{ suggestions: TierSuggestionDto[]; advisoryOnly: boolean }> {
  return apiJson('/api/shop/tier-suggestions', { method: 'POST', body: '{}' });
}

export async function fetchMyCustomerTiersApi(): Promise<{ tiers: CustomerShopTierEntry[] }> {
  return apiJson('/api/me/tiers');
}

export interface CatalogItemDto {
  catItemId: string;
  barcodeEan: string | null;
  itemName: string;
  brandName: string;
  packQty: string;
  packUnit: string;
  categoryCode: string | null;
  hsnCode: string | null;
  gstBps: number;
  verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
  fssaiCode: string | null;
  mfgName: string | null;
  certJson: string | null;
  ingredJson: string | null;
  qualEvidence: string | null;
  sourceRef: string | null;
  enrichSrc: string | null;
  similarityScore?: number;
}

export interface CatalogMatchResponse {
  matchType: 'barcode_exact' | 'norm_exact' | 'fuzzy' | 'none';
  autoLink: boolean;
  exactMatch: CatalogItemDto | null;
  candidates: CatalogItemDto[];
}

export async function matchCatalogProductApi(params: {
  barcodeEan?: string | null;
  brand: string;
  itemName: string;
  packQty: string;
  packUnit: string;
}): Promise<CatalogMatchResponse> {
  return apiJson('/api/catalog/match', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function attachFromCatalogApi(params: {
  catItemId: string;
  mrpPaise: number;
  sellPaise: number;
  stockQty: number;
}): Promise<{ inventoryItemId: string; shopId: string; catalogItem: CatalogItemDto }> {
  return apiJson('/api/shop/inventory/from-catalog', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function createNewCatalogProductApi(params: {
  barcodeEan?: string | null;
  brand: string;
  itemName: string;
  packQty: string;
  packUnit: string;
  categoryCode?: string;
  mrpPaise: number;
  sellPaise: number;
  stockQty: number;
}): Promise<{ catalogItem: CatalogItemDto; inventoryItemId: string; job: { id: string } | null }> {
  return apiJson('/api/shop/inventory/new-product', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchEnrichJobStatusApi(jobId: string): Promise<{
  job: { id: string; jobState: string; catalogItem: CatalogItemDto | null; lastError: string | null };
}> {
  return apiJson(`/api/catalog/enrich-jobs/${encodeURIComponent(jobId)}`);
}

export async function confirmInventoryTaxApi(
  invItemId: string,
  params: { hsnCode?: string; gstBpsOvrd?: number },
): Promise<{ invItemId: string; hsnConf: boolean; effectiveGstBps: number; catalogItem: CatalogItemDto | null }> {
  return apiJson(`/api/shop/inventory/${encodeURIComponent(invItemId)}/confirm-tax`, {
    method: 'PATCH',
    body: JSON.stringify(params),
  });
}

export async function reportCatalogItemApi(catItemId: string, reason: string): Promise<{ reported: boolean }> {
  return apiJson(`/api/catalog/${encodeURIComponent(catItemId)}/report`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function uploadInventoryPhotoApi(
  invItemId: string,
  fileBase64: string,
): Promise<{
  invItemId: string;
  imgStatus: string;
  imgKey: string;
  imgThumb: string;
  previewUrl: string;
  thumbUrl: string;
}> {
  return apiJson(`/api/shop/inventory/${encodeURIComponent(invItemId)}/photo`, {
    method: 'POST',
    body: JSON.stringify({ fileBase64 }),
  });
}

export async function lookupPublicCatalogApi(name: string): Promise<CatalogItemDto | null> {
  try {
    const res = await fetch(`/api/public/catalog/lookup?name=${encodeURIComponent(name)}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return body?.data?.catalogItem ?? null;
  } catch {
    return null;
  }
}

export async function saveOrderToDatabase(orderData: {
  customer_name: string;
  shop_name: string;
  address: string;
  total: number;
  items: any[];
  lat?: number;
  lng?: number;
}) {
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}
  return { success: true, orderNumber: `AM-${Math.floor(1000 + Math.random() * 9000)}` };
}
