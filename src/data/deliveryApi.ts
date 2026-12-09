import { apiJson } from '../app/authClient';

export interface DriverOfferDto {
  jobId: string;
  billNo: string | null;
  storeName: string;
  shopAddr: string;
  dropAddr: string;
  distKm: number;
  payoutPaise: number;
  expiresUtc: string;
}

export interface DriverJobDto {
  id: string;
  billId: string;
  billNo: string | null;
  delivState: string;
  storeName: string;
  shopAddr: string;
  shopLat: number;
  shopLng: number;
  dropAddr: string;
  dropLat: number;
  dropLng: number;
  feePaise: number;
  totalPaise: number;
  codeLocked: boolean;
  etaUtc: string | null;
}

export interface DriverLedgerRowDto {
  id: string;
  jobId: string;
  storeName: string;
  amountPaise: number;
  ledgerState: 'owed' | 'settled';
  settledUtc: string | null;
  createdUtc: string;
  note: string | null;
}

export interface DriverFeedDto {
  profile: {
    id: string;
    fullName: string;
    vehKind: string;
    vehRegNo: string | null;
    upiVpa: string | null;
    bankIfsc: string | null;
    bankAcctMask: string | null;
    isOnline: boolean;
    isApproved: boolean;
    isSusp: boolean;
    eligible: boolean;
    blockers: string[];
    docs: Array<{
      kind: string;
      present: boolean;
      verifyState: string | null;
      expiresUtc: string | null;
      expired: boolean;
    }>;
  };
  offers: DriverOfferDto[];
  activeJobs: DriverJobDto[];
  ledger: {
    owedPaise: number;
    settledPaise: number;
    totalEarnedPaise: number;
    rows: DriverLedgerRowDto[];
  };
}

export interface TrackingPointDto {
  lat: number;
  lng: number;
  pingUtc: string;
}

export interface LiveTrackingDto {
  latestLat: number;
  latestLng: number;
  lastPingUtc: string;
  trail: TrackingPointDto[];
}

export interface ShopDeliveryJobDto {
  id: string;
  billId: string;
  billNo: string | null;
  totalPaise: number;
  delivMode: 'own' | 'platform';
  delivState: string;
  feePaise: number;
  dropAddr: string;
  dropLat?: number;
  dropLng?: number;
  driverName: string | null;
  driverVehReg: string | null;
  codeLocked: boolean;
  etaUtc: string | null;
  maxDueUtc: string | null;
  liveLocation?: LiveTrackingDto | null;
}

export interface ShopDriverLedgerDto {
  id: string;
  jobId: string;
  driverName: string | null;
  vehRegNo: string | null;
  amountPaise: number;
  ledgerState: 'owed' | 'settled';
  settledUtc: string | null;
  note: string | null;
}

export interface CustomerDeliveryTrackingDto {
  jobId: string;
  billId: string;
  delivMode: 'own' | 'platform';
  delivState: string;
  etaLabel: string;
  etaUtc: string | null;
  shopName: string;
  shopLat: number;
  shopLng: number;
  dropLat: number;
  dropLng: number;
  driverName: string | null;
  vehKind: string | null;
  vehRegNo: string | null;
  deliveryPin: string | null;
  codeLocked: boolean;
  dropAddr: string;
  liveLocation: LiveTrackingDto | null;
}

export function fetchDriverDispatchApi(): Promise<DriverFeedDto> {
  return apiJson('/api/driver/dispatch');
}

export function setDriverOnlineApi(isOnline: boolean) {
  return apiJson('/api/driver/status', { method: 'POST', body: JSON.stringify({ isOnline }) });
}

export function acceptDriverOfferApi(jobId: string) {
  return apiJson(`/api/driver/offers/${encodeURIComponent(jobId)}/accept`, { method: 'POST' });
}

export function declineDriverOfferApi(jobId: string) {
  return apiJson(`/api/driver/offers/${encodeURIComponent(jobId)}/decline`, { method: 'POST' });
}

export function pickupDriverJobApi(jobId: string) {
  return apiJson(`/api/driver/jobs/${encodeURIComponent(jobId)}/pickup`, { method: 'POST' });
}

export function deliverDriverJobApi(jobId: string, code: string) {
  return apiJson(`/api/driver/jobs/${encodeURIComponent(jobId)}/deliver`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function fetchShopDeliveriesApi(): Promise<{
  jobs: ShopDeliveryJobDto[];
  ledger: ShopDriverLedgerDto[];
}> {
  return apiJson('/api/shop/deliveries');
}

export function broadcastShopDeliveryApi(jobId: string, ringIdx = 0) {
  return apiJson(`/api/shop/deliveries/${encodeURIComponent(jobId)}/broadcast`, {
    method: 'POST',
    body: JSON.stringify({ ringIdx }),
  });
}

export function startOwnShopDeliveryApi(jobId: string, etaMins: number) {
  return apiJson(`/api/shop/deliveries/${encodeURIComponent(jobId)}/own-delivery`, {
    method: 'POST',
    body: JSON.stringify({ etaMins }),
  });
}

export function completeShopDeliveryApi(jobId: string) {
  return apiJson(`/api/shop/deliveries/${encodeURIComponent(jobId)}/complete`, { method: 'POST' });
}

export function cancelShopDeliveryApi(jobId: string, reason: string, refundNote: string) {
  return apiJson(`/api/shop/deliveries/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason, refundNote }),
  });
}

export function settleShopDriverLedgerApi(ledgerId: string, note?: string) {
  return apiJson(`/api/shop/driver-ledger/${encodeURIComponent(ledgerId)}/settle`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export function fetchCustomerDeliveryTrackingApi(billId: string): Promise<CustomerDeliveryTrackingDto | null> {
  return apiJson(`/api/me/deliveries/${encodeURIComponent(billId)}`);
}

export function sendDriverLocationPingApi(jobId: string, lat: number, lng: number, timestampUtc?: string): Promise<{
  jobId: string;
  pingUtc: string;
  plausible: boolean;
  speedKmph: number | null;
  trail: TrackingPointDto[];
}> {
  return apiJson('/api/driver/location/ping', {
    method: 'POST',
    body: JSON.stringify({ jobId, lat, lng, timestampUtc }),
  });
}
