import { apiJson, getAccessToken } from '../app/authClient';

export type BillState =
  | 'draft'
  | 'submitted'
  | 'verified'
  | 'payment_pending'
  | 'paid'
  | 'closed'
  | 'cancelled';

export interface BillLineDto {
  id: string;
  invItemId: string;
  itemTitle: string;
  packLabel: string | null;
  hsnCode: string | null;
  qty: number;
  unitMrpPaise: number;
  unitSellPaise: number;
  lineDiscPaise: number;
  gstBps: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotPaise: number;
}

export interface BillPaymentDto {
  id: string;
  providerCode: string;
  payMethod: string;
  payState: string;
  amountPaise: number;
  qrPayload: string | null;
  txnRef: string | null;
  utrRef: string | null;
  expiresUtc: string | null;
  capturedUtc: string | null;
}

export interface BillDocDto {
  id: string;
  billNo: string | null;
  shopId: string;
  shopName: string;
  shopAddr: string | null;
  custUserId: string | null;
  custPhone: string | null;
  billCat: 'local' | 'gst';
  billState: BillState;
  fulfillMode: 'pickup' | 'delivery';
  originKind: 'customer_cart' | 'walk_in';
  shopGstin: string | null;
  posStateCode: string | null;
  dropAddr: string | null;
  dropLat: number | null;
  dropLng: number | null;
  cancelReason: string | null;
  needsCustAck: boolean;
  custSnapJson: string | null;
  subtotalPaise: number;
  discPaise: number;
  tierDiscPaise: number;
  delivFeePaise: number;
  delivGstBps: number;
  delivTaxPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  isImmutable: boolean;
  createdUtc: string;
  paidUtc: string | null;
  closedUtc: string | null;
  lines: BillLineDto[];
  activePayment: BillPaymentDto | null;
}

export interface PreviewBillResult {
  billCat: 'local' | 'gst';
  shopGstin: string | null;
  tierCode: string;
  tierDiscBps: number;
  subtotalPaise: number;
  tierDiscPaise: number;
  discPaise: number;
  delivFeePaise: number;
  delivGstBps: number;
  delivTaxPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  lines: Array<{
    invItemId: string;
    itemTitle: string;
    packLabel: string | null;
    hsnCode: string | null;
    qty: number;
    unitSellPaise: number;
    lineDiscPaise: number;
    gstBps: number;
    taxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    lineTotPaise: number;
  }>;
}

export interface CustomerLookupDto {
  customerId: string | null;
  firstName: string | null;
  registered: boolean;
  tierCode: string;
  discBps: number;
}

export interface CustomerAddressDto {
  id: string;
  userId: string;
  label: string;
  addrLine: string;
  pincode: string;
  latDec: number | null;
  lngDec: number | null;
  isDefault: boolean;
}

export async function previewBillApi(payload: {
  shopId: string;
  custUserId?: string | null;
  fulfillMode?: 'pickup' | 'delivery';
  manualDiscount?: { mode: 'amount' | 'pct'; value: number } | null;
  items: Array<{ invItemId: string; qty: number }>;
}): Promise<PreviewBillResult> {
  const res = await apiJson<{ preview: PreviewBillResult }>('/api/bills/preview', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.preview;
}

export async function shopCustomerLookupApi(payload: { qrToken?: string; phone?: string }): Promise<CustomerLookupDto> {
  return apiJson<CustomerLookupDto>('/api/shop/customer-lookup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createShopWalkInBillApi(payload: {
  custUserId?: string | null;
  custPhone?: string | null;
  qrToken?: string | null;
  fulfillMode?: 'pickup' | 'delivery';
  manualDiscount?: { mode: 'amount' | 'pct'; value: number } | null;
  items: Array<{ invItemId: string; qty: number }>;
  verifyNow?: boolean;
}): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>('/api/shop/bills', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.bill;
}

export async function listShopBillsApi(params?: { state?: string; cat?: string; fromUtc?: string; toUtc?: string }): Promise<BillDocDto[]> {
  const qs = new URLSearchParams();
  if (params?.state) qs.set('state', params.state);
  if (params?.cat) qs.set('cat', params.cat);
  if (params?.fromUtc) qs.set('fromUtc', params.fromUtc);
  if (params?.toUtc) qs.set('toUtc', params.toUtc);
  const res = await apiJson<{ bills: BillDocDto[] }>(`/api/shop/bills${qs.toString() ? `?${qs}` : ''}`);
  return res.bills || [];
}

export async function getShopBillApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}`);
  return res.bill;
}

export async function patchShopBillApi(
  billId: string,
  payload: { items?: Array<{ invItemId: string; qty: number }>; fulfillMode?: 'pickup' | 'delivery'; manualDiscount?: { mode: 'amount' | 'pct'; value: number } | null },
): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.bill;
}

export async function verifyShopBillApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}/verify`, { method: 'POST' });
  return res.bill;
}

export async function rejectShopBillApi(billId: string, reason: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return res.bill;
}

export async function createShopPaymentQrApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}/payment-qr`, { method: 'POST' });
  return res.bill;
}

export async function confirmShopPaymentApi(
  billId: string,
  payload: { amountPaise?: number; method?: 'upi_qr' | 'cash' | 'online'; utrRef?: string | null },
): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}/confirm-payment`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.bill;
}

export async function closeShopBillApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/shop/bills/${encodeURIComponent(billId)}/close`, { method: 'POST' });
  return res.bill;
}

export async function createCustomerBillApi(payload: {
  shopId: string;
  fulfillMode?: 'pickup' | 'delivery';
  addressId?: string | null;
  items: Array<{ invItemId: string; qty: number }>;
}): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>('/api/me/bills', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.bill;
}

export async function listCustomerBillsApi(): Promise<BillDocDto[]> {
  const res = await apiJson<{ bills: BillDocDto[] }>('/api/me/bills');
  return res.bills || [];
}

export async function getCustomerBillApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/me/bills/${encodeURIComponent(billId)}`);
  return res.bill;
}

export async function patchCustomerBillApi(
  billId: string,
  payload: { items?: Array<{ invItemId: string; qty: number }>; fulfillMode?: 'pickup' | 'delivery'; addressId?: string | null; ackShopEdits?: boolean },
): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/me/bills/${encodeURIComponent(billId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.bill;
}

export async function submitCustomerBillApi(billId: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/me/bills/${encodeURIComponent(billId)}/submit`, { method: 'POST' });
  return res.bill;
}

export async function cancelCustomerBillApi(billId: string, reason?: string): Promise<BillDocDto> {
  const res = await apiJson<{ bill: BillDocDto }>(`/api/me/bills/${encodeURIComponent(billId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  return res.bill;
}

export async function listAddressesApi(): Promise<CustomerAddressDto[]> {
  const res = await apiJson<{ addresses: CustomerAddressDto[] }>('/api/me/addresses');
  return res.addresses || [];
}

export async function createAddressApi(payload: { label?: string; addrLine: string; pincode: string; latDec?: number | null; lngDec?: number | null; isDefault?: boolean }): Promise<CustomerAddressDto> {
  const res = await apiJson<{ address: CustomerAddressDto }>('/api/me/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.address;
}

export async function deleteAddressApi(addressId: string): Promise<void> {
  await apiJson(`/api/me/addresses/${encodeURIComponent(addressId)}`, { method: 'DELETE' });
}

export interface ShopAnalyticsDto {
  range: 'today' | '7d' | '30d';
  paidSalesPaise: number;
  billCount: number;
  avgBillPaise: number;
  pendingCount: number;
  lowStockCount: number;
  totalSkus: number;
  dailySeries: Array<{ date: string; salesPaise: number; billsCount: number }>;
  topItems: Array<{ nameSnapshot: string; qty: number; revenuePaise: number }>;
}

export async function fetchShopAnalyticsApi(range: 'today' | '7d' | '30d' = '7d'): Promise<ShopAnalyticsDto> {
  const res = await apiJson<{ analytics: ShopAnalyticsDto }>(`/api/shop/analytics?range=${encodeURIComponent(range)}`);
  return res.analytics;
}

export async function exportShopBillsCsvApi(params?: {
  state?: string;
  cat?: string;
  fromUtc?: string;
  toUtc?: string;
}): Promise<string> {
  const qs = new URLSearchParams();
  if (params?.state) qs.set('state', params.state);
  if (params?.cat) qs.set('cat', params.cat);
  if (params?.fromUtc) qs.set('fromUtc', params.fromUtc);
  if (params?.toUtc) qs.set('toUtc', params.toUtc);
  const token = getAccessToken();
  const res = await fetch(`/api/shop/bills/export${qs.toString() ? `?${qs}` : ''}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Failed to export bills CSV');
  }
  return res.text();
}
