import { apiJson, getAccessToken } from '../app/authClient';
import type { CanonicalRole } from '../app/authClient';

export interface PrivateDocDto {
  id: string;
  scope: 'shop' | 'driver';
  targetId: string;
  docKind: string;
  maskedRef: string | null;
  mimeType: string;
  byteSize: number;
  expiresUtc: string | null;
  revState: string;
  rejectReason: string | null;
  uploadedUtc: string;
  downloadUrl: string;
}

export interface ShopApplicationDto {
  id: string;
  ownerUserId: string;
  storeName: string;
  storeKind: 'retail' | 'wholesale';
  billCat: 'local' | 'gst';
  gstinCode: string | null;
  stateCode: string | null;
  fssaiCode: string | null;
  verifyState: string;
  appState: 'draft' | 'submitted' | 'approved' | 'rejected' | 'suspended';
  isSusp: boolean;
  categoryCode: string | null;
  ownerName: string | null;
  panMasked: string | null;
  bankIfsc: string | null;
  bankAcctMask: string | null;
  upiVpa: string | null;
  adminNote: string | null;
  addrLine: string | null;
  pincode: string | null;
  docs: PrivateDocDto[];
}

export interface DriverApplicationDto {
  id: string;
  userId: string;
  vehKind: 'two_wheeler' | 'three_wheeler' | 'mini_van';
  vehRegNo: string | null;
  dlNum: string | null;
  panMasked: string | null;
  bankIfsc: string | null;
  bankAcctMask: string | null;
  upiVpa: string | null;
  cityCode: string | null;
  appState: 'draft' | 'submitted' | 'approved' | 'rejected' | 'suspended';
  kycState: string;
  isApproved: boolean;
  isSusp: boolean;
  isOnline: boolean;
  reviewNote: string | null;
  docs: PrivateDocDto[];
}

export interface MyApplicationsDto {
  roles: CanonicalRole[];
  pendingRoles: CanonicalRole[];
  shopApps: ShopApplicationDto[];
  driverApp: DriverApplicationDto | null;
}

export function fetchMyApplications(): Promise<MyApplicationsDto> {
  return apiJson('/api/onboarding/me');
}

export function saveShopApplication(input: Record<string, unknown>): Promise<ShopApplicationDto> {
  return apiJson('/api/onboarding/shop', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function saveDriverApplication(input: Record<string, unknown>): Promise<MyApplicationsDto> {
  return apiJson('/api/onboarding/driver', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function uploadPrivateDoc(input: {
  scope: 'shop' | 'driver';
  targetId: string;
  docKind: string;
  maskedRef?: string;
  expiresUtc?: string;
  fileBase64: string;
}): Promise<PrivateDocDto> {
  return apiJson('/api/onboarding/docs/upload', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchAuthorizedDocBlobUrl(downloadUrl: string): Promise<{ url: string; mimeType: string }> {
  const token = getAccessToken();
  const res = await fetch(downloadUrl, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch document (${res.status})`);
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), mimeType: blob.type || 'application/octet-stream' };
}

export interface AdminOverviewDto {
  pendingShops: number;
  pendingWholesalers: number;
  pendingDrivers: number;
  approvedShops: number;
  suspendedShops: number;
  approvedDrivers: number;
  suspendedDrivers: number;
  totalUsers: number;
  openCatalogReports: number;
}

export interface AdminShopSummaryDto {
  kind: 'shop';
  id: string;
  ownerUserId: string;
  storeName: string;
  storeKind: 'retail' | 'wholesale';
  billCat: 'local' | 'gst';
  gstinCode: string | null;
  categoryCode: string | null;
  ownerName: string;
  userPhone: string;
  appState: string;
  isSusp: boolean;
  adminNote: string | null;
  addrLine: string | null;
  pincode: string | null;
  createdUtc: string;
}

export interface AdminDriverSummaryDto {
  kind: 'driver';
  id: string;
  userId: string;
  fullName: string;
  userPhone: string;
  vehKind: string;
  vehRegNo: string | null;
  dlNum: string | null;
  appState: string;
  isApproved: boolean;
  isSusp: boolean;
  isOnline: boolean;
  reviewNote: string | null;
  createdUtc: string;
}

export function fetchAdminOverview(): Promise<AdminOverviewDto> {
  return apiJson('/api/admin/overview');
}

export function fetchAdminApplications(state = 'all'): Promise<{
  shops: AdminShopSummaryDto[];
  drivers: AdminDriverSummaryDto[];
}> {
  return apiJson(`/api/admin/applications?state=${encodeURIComponent(state)}`);
}

export function fetchAdminApplicationDetail(kind: 'shop' | 'driver', id: string): Promise<{
  kind: 'shop' | 'driver';
  shop?: ShopApplicationDto;
  driver?: DriverApplicationDto;
  owner?: { id: string; fullName: string; phoneE164: string; emailAddr: string | null };
  docs: PrivateDocDto[];
}> {
  return apiJson(`/api/admin/applications/${kind}/${encodeURIComponent(id)}`);
}

export function decideAdminShop(shopId: string, body: { decision: string; billCat?: 'local' | 'gst'; note?: string }) {
  return apiJson(`/api/admin/shops/${encodeURIComponent(shopId)}/decision`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function decideAdminDriver(driverId: string, body: { decision: string; note?: string }) {
  return apiJson(`/api/admin/drivers/${encodeURIComponent(driverId)}/decision`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function decideAdminDoc(scope: 'shop' | 'driver', docId: string, body: { decision: 'approved' | 'rejected'; reason?: string }) {
  return apiJson(`/api/admin/docs/${scope}/${encodeURIComponent(docId)}/decision`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export interface AdminCatalogReportDto {
  reportId: string;
  catItemId: string;
  itemName: string;
  brandName: string;
  verifyState: string;
  hsnCode: string | null;
  payloadJson: string | null;
  createdUtc: string;
}

export function fetchAdminCatalogReports(): Promise<AdminCatalogReportDto[]> {
  return apiJson('/api/admin/catalog/reports');
}

export function moderateAdminCatalog(catItemId: string, action: 'admin_verify' | 'dismiss_report') {
  return apiJson(`/api/admin/catalog/${encodeURIComponent(catItemId)}/moderate`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export interface AuditEventDto {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorPhone: string | null;
  entityKind: string;
  entityId: string;
  actionCode: string;
  payloadJson: string | null;
  createdUtc: string;
}

export function fetchAdminAuditLogs(actionCode = ''): Promise<AuditEventDto[]> {
  const qs = actionCode.trim() ? `?actionCode=${encodeURIComponent(actionCode.trim())}` : '';
  return apiJson(`/api/admin/audit-logs${qs}`);
}
