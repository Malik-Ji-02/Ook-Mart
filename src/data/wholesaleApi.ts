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
    isActive?: boolean;
    hsnCode: string | null;
    gstBps: number;
    sellingUnit?: string;
    retailUnitsPerUnit?: number;
    minOrderQty?: number;
    ownImgStatus?: string;
    ownPreviewUrl?: string | null;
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

export interface WholesaleAnalyticsDto {
  range: 'today' | '7d' | '30d' | '90d';
  ordersCount: number;
  pendingCount: number;
  revenuePaise: number;
  paidPaise: number;
  unpaidPaise: number;
  aovPaise: number;
  activeBuyersCount: number;
  fulfillmentSplit: { delivery: number; pickup: number; counter: number; raw: number };
  topProducts: Array<{ title: string; qty: number; revenuePaise: number }>;
  dailySeries: Array<{ date: string; orders: number; revenuePaise: number }>;
}

export function fetchWholesalerAnalyticsApi(range: 'today' | '7d' | '30d' | '90d'): Promise<WholesaleAnalyticsDto> {
  return apiJson(`/api/wholesale/analytics?range=${encodeURIComponent(range)}`);
}

export function fetchWholesalerOrderDetailApi(orderId: string): Promise<{
  order: WholesaleOrderDto & { fulfillMode: 'delivery' | 'pickup'; orderKind: 'online' | 'counter' | 'raw' };
  buyerHistory: { buyerShopId: string; buyerName: string; totalOrders: number; deliveredOrders: number; totalSpendPaise: number; unpaidPaise: number };
}> {
  return apiJson(`/api/wholesale/me/orders/${encodeURIComponent(orderId)}`);
}

export function adjustWholesalerOrderLinesApi(
  orderId: string,
  lines: Array<{ lineId: string; qty: number }>,
): Promise<{ orderId: string; totalPaise: number }> {
  return apiJson(`/api/wholesale/me/orders/${encodeURIComponent(orderId)}/lines`, {
    method: 'PATCH',
    body: JSON.stringify({ lines }),
  });
}

export function getWholesalerOrdersCsvUrl(filters: { state?: string; kind?: string; from?: string; to?: string }): string {
  const qs = new URLSearchParams();
  if (filters.state) qs.set('state', filters.state);
  if (filters.kind) qs.set('kind', filters.kind);
  if (filters.from) qs.set('from', filters.from);
  if (filters.to) qs.set('to', filters.to);
  const s = qs.toString();
  return `/api/wholesale/orders/export${s ? `?${s}` : ''}`;
}

export interface WholesaleBuyerLookupDto {
  buyerShopId: string;
  storeName: string;
  ownerName: string;
  phone: string;
  gstinCode: string | null;
  stateCode: string | null;
  addrLine: string;
  totalOrders: number;
  unpaidPaise: number;
}

export function lookupWholesaleBuyerApi(params: { qrToken?: string; phone?: string }): Promise<WholesaleBuyerLookupDto> {
  return apiJson('/api/wholesale/buyer-lookup', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function createWholesaleCounterBillApi(body: {
  buyerShopId?: string | null;
  rawBuyerName?: string | null;
  rawBuyerPhone?: string | null;
  orderKind: 'counter' | 'raw';
  paymentMethod: 'cash' | 'upi' | 'pay_later';
  items: Array<{ invItemId: string; qty: number }>;
}): Promise<{ orderId: string; orderNo: string; invNo: string | null; orderKind: string; payState: string; totalPaise: number }> {
  return apiJson('/api/wholesale/me/counter-bills', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateWholesalerCatalogueItemApi(
  invItemId: string,
  patch: {
    unitPaise?: number;
    mrpPaise?: number;
    stockQty?: number;
    lowThresh?: number;
    isActive?: boolean;
    sellingUnit?: string;
    retailUnitsPerUnit?: number;
    minOrderQty?: number;
    gstBpsOvrd?: number | null;
  },
) {
  return apiJson(`/api/wholesale/me/catalogue/${encodeURIComponent(invItemId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function fetchCatalogEnrichmentStatusApi(): Promise<{
  pendingCount: number;
  completedCount: number;
  failedCount: number;
}> {
  return apiJson('/api/catalog/enrichment-status');
}
