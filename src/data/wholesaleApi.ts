import { apiJson } from '../app/authClient';

export interface ApprovedWholesalerDto {
  id: string;
  storeName: string;
  addrLine: string;
  gstinCode: string | null;
  stateCode: string | null;
  isOpen: boolean;
  minOrderPaise: number;
  wsPriceInclTax: boolean;
  distKm: number;
  activeSkuCount: number;
}

export interface WholesaleCatalogueItemDto {
  invItemId: string;
  catItemId: string;
  itemName: string;
  brandName: string;
  packLabel: string;
  category: string;
  hsnCode: string | null;
  barcodeEan: string | null;
  mrpPaise: number;
  unitPaise: number;
  availableQty: number;
  gstBps: number;
  priceInclTax: boolean;
}

export interface WholesaleOrderLineDto {
  id: string;
  invItemId: string;
  itemTitle: string;
  qty: number;
  unitPaise: number;
  priceInclTax: boolean;
  gstBps: number;
  taxPaise: number;
  lineTotPaise: number;
}

export interface WholesaleOrderDto {
  id: string;
  orderNo: string;
  invNo: string | null;
  buyerShopId: string;
  wsShopId: string;
  wsName?: string;
  wsGstin?: string;
  buyerName?: string;
  buyerGstin: string | null;
  wsState: 'submitted' | 'accepted' | 'rejected' | 'dispatched' | 'delivered' | 'cancelled';
  payState: 'unpaid' | 'paid';
  payTerms: string | null;
  paidUtc: string | null;
  rejectReason: string | null;
  stockAdded: boolean;
  subtotalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstPaise: number;
  totalPaise: number;
  createdUtc: string;
  lines: WholesaleOrderLineDto[];
}

export interface WholesalerDashboardDto {
  shop: {
    id: string;
    storeName: string;
    addrLine: string;
    gstinCode: string | null;
    stateCode: string | null;
    isOpen: boolean;
    minOrderPaise: number;
    wsPriceInclTax: boolean;
  };
  metrics: {
    revenuePaise: number;
    pendingCount: number;
    lowStockCount: number;
    totalSkus: number;
    totalOrders: number;
  };
  orders: WholesaleOrderDto[];
  inventory: Array<{
    id: string;
    catItemId: string;
    itemName: string;
    brandName: string;
    packLabel: string;
    mrpPaise: number;
    unitPaise: number;
    stockQty: number;
    availableQty: number;
    lowThresh: number;
    isLowStock: boolean;
    hsnCode: string | null;
    gstBps: number;
  }>;
}

export function fetchApprovedWholesalersApi(): Promise<{ wholesalers: ApprovedWholesalerDto[] }> {
  return apiJson('/api/wholesale/shops');
}

export function fetchWholesalerCatalogueApi(
  wsId: string,
  q?: string,
): Promise<{
  wholesaler: { id: string; storeName: string; gstinCode: string | null; stateCode: string | null; minOrderPaise: number; wsPriceInclTax: boolean };
  items: WholesaleCatalogueItemDto[];
}> {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiJson(`/api/wholesale/shops/${encodeURIComponent(wsId)}/catalogue${qs}`);
}

export function fetchBuyerWholesaleOrdersApi(): Promise<{ orders: WholesaleOrderDto[] }> {
  return apiJson('/api/shop/wholesale-orders');
}

export function createWholesaleOrderApi(payload: {
  wsShopId: string;
  buyerGstin?: string | null;
  payTerms?: string | null;
  items: Array<{ invItemId: string; qty: number }>;
}) {
  return apiJson('/api/shop/wholesale-orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function cancelBuyerWholesaleOrderApi(orderId: string, reason?: string) {
  return apiJson(`/api/shop/wholesale-orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function addWholesaleOrderToStockApi(orderId: string): Promise<{ orderId: string; alreadyAdded: boolean; itemsUpdated: number }> {
  return apiJson(`/api/shop/wholesale-orders/${encodeURIComponent(orderId)}/add-to-stock`, {
    method: 'POST',
  });
}

export function fetchWholesalerDashboardApi(): Promise<WholesalerDashboardDto> {
  return apiJson('/api/wholesale/me/dashboard');
}

export function updateWholesalerSettingsApi(patch: { wsPriceInclTax?: boolean; minOrderPaise?: number; isOpen?: boolean }) {
  return apiJson('/api/wholesale/me/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function transitionWholesalerOrderApi(
  orderId: string,
  action: 'accept' | 'reject' | 'dispatch' | 'deliver' | 'cancel',
  reason?: string,
) {
  return apiJson(`/api/wholesale/me/orders/${encodeURIComponent(orderId)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function markWholesalerOrderPaidApi(orderId: string, payTerms?: string) {
  return apiJson(`/api/wholesale/me/orders/${encodeURIComponent(orderId)}/mark-paid`, {
    method: 'POST',
    body: JSON.stringify({ payTerms }),
  });
}
