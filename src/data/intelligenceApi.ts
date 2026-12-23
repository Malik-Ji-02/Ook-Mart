import { apiJson } from '../app/authClient';

export type SmartCartMode = 'cheapest' | 'nearest' | 'balanced';

export interface SmartCartOptimizationDto {
  mode: SmartCartMode;
  preferVerifiedQuality: boolean;
  fulfillMode: 'delivery' | 'pickup';
  qualityCaveat: string;
  matchedCount: number;
  unmatchedQueries: string[];
  recommended: {
    shops: Array<{
      shopId: string;
      storeName: string;
      distKm: number;
      itemsSubtotalPaise: number;
      deliveryFeePaise: number;
      totalPaise: number;
      minOrderPaise: number;
      meetsMinOrder: boolean;
      items: Array<{
        invItemId: string;
        catItemId: string;
        itemName: string;
        packLabel: string;
        qty: number;
        unitSellPaise: number;
        lineTotalPaise: number;
        verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
      }>;
    }>;
    itemsSubtotalPaise: number;
    deliveryFeesPaise: number;
    totalPaise: number;
    maxDistKm: number;
    verifiedSharePct: number;
    savingsVsSingleBestPaise: number;
    explanation: string;
  } | null;
  singleBestShop: {
    shopId: string;
    storeName: string;
    totalPaise: number;
    distKm: number;
  } | null;
}

export interface ShopRestockItemDto {
  invItemId: string;
  catItemId: string;
  itemName: string;
  brandName: string;
  availableQty: number;
  lowThresh: number;
  status: 'ok' | 'reorder' | 'not_enough_data';
  dailySalesRate: number | null;
  daysOfStockLeft: number | null;
  suggestedReorderQty: number | null;
  paidBillCount28d: number;
  wholesaleOffers: Array<{
    wsShopId: string;
    wsName: string;
    invItemId: string;
    unitPaise: number;
    availableQty: number;
    priceInclTax: boolean;
  }>;
}

export interface CustomerPantryForecastDto {
  monthlySpentPaise: number;
  hasEnoughData: boolean;
  items: Array<{
    catItemId: string;
    itemName: string;
    packLabel: string;
    status: 'reorder_soon' | 'stocked' | 'not_enough_data';
    avgCycleDays: number | null;
    daysRemaining: number | null;
    purchaseCount: number;
    bestShopId: string | null;
    bestShopName: string | null;
    bestInvItemId: string | null;
    bestSellPaise: number | null;
  }>;
}

export interface HouseholdListDto {
  id: string;
  title: string;
  budgetPaise: number;
  updatedUtc: string;
  items: Array<{
    id: string;
    listId: string;
    catItemId: string | null;
    itemLabel: string;
    sizeLabel: string | null;
    qty: number;
    isChecked: boolean;
  }>;
}

export interface RoleMapDataDto {
  role: 'customer' | 'shopkeeper' | 'driver' | 'wholesaler' | 'admin';
  center: { lat: number; lng: number };
  markers: Array<{
    id: string;
    kind: 'retail_shop' | 'wholesale_shop' | 'drop_point' | 'live_driver' | 'driver_summary';
    title: string;
    subtitle: string;
    lat: number | null;
    lng: number | null;
    stateLabel?: string;
  }>;
  polylines: Array<{
    id: string;
    label: string;
    points: Array<{ lat: number; lng: number }>;
  }>;
  privacyNote: string;
}

export function optimizeSmartCartApi(payload: {
  lat?: number;
  lng?: number;
  mode: SmartCartMode;
  preferVerifiedQuality: boolean;
  fulfillMode: 'delivery' | 'pickup';
  lines: Array<{ rawText?: string; catItemId?: string; qty?: number }>;
}): Promise<SmartCartOptimizationDto> {
  return apiJson('/api/smart-cart/optimize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createSmartCartDraftsApi(payload: {
  fulfillMode: 'delivery' | 'pickup';
  addressId?: string | null;
  carts: Array<{ shopId: string; items: Array<{ invItemId: string; qty: number }> }>;
}) {
  return apiJson('/api/smart-cart/create-carts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchShopRestockSuggestionsApi(): Promise<{
  targetDays: number;
  windowDays: number;
  items: ShopRestockItemDto[];
}> {
  return apiJson('/api/shop/restock-suggestions');
}

export function fetchCustomerPantryForecastApi(): Promise<CustomerPantryForecastDto> {
  return apiJson('/api/me/pantry-forecast');
}

export function fetchHouseholdListsApi(): Promise<{ lists: HouseholdListDto[] }> {
  return apiJson('/api/me/lists');
}

export function createHouseholdListApi(title: string, budgetPaise = 800000) {
  return apiJson<{ list: HouseholdListDto }>('/api/me/lists', {
    method: 'POST',
    body: JSON.stringify({ title, budgetPaise }),
  });
}

export function updateHouseholdListApi(listId: string, patch: { title?: string; budgetPaise?: number }) {
  return apiJson(`/api/me/lists/${encodeURIComponent(listId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function addHouseholdListItemApi(listId: string, input: { itemLabel: string; sizeLabel?: string | null; qty?: number }) {
  return apiJson(`/api/me/lists/${encodeURIComponent(listId)}/items`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function toggleHouseholdListItemApi(itemId: string, isChecked: boolean) {
  return apiJson(`/api/me/list-items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ isChecked }),
  });
}

export function deleteHouseholdListItemApi(itemId: string) {
  return apiJson(`/api/me/list-items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
  });
}

export function fetchRoleMapDataApi(lat?: number, lng?: number): Promise<RoleMapDataDto> {
  const qs = lat !== undefined && lng !== undefined ? `?lat=${lat}&lng=${lng}` : '';
  return apiJson(`/api/map/data${qs}`);
}
