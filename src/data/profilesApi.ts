import { apiJson } from '../app/authClient';

export interface CustomerProfileDto {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  cityCode: string | null;
}

export interface StoreProfileDto {
  id: string;
  storeName: string;
  storeKind: 'retail' | 'wholesale';
  addrLine: string;
  cityCode: string | null;
  stateCode: string | null;
  latDec: number;
  lngDec: number;
  delivRadM: number;
  minDelivFeePaise: number;
  minOrderPaise: number;
  upiVpa: string | null;
  billCat: 'local' | 'gst';
  gstinCode: string | null;
  fssaiCode: string | null;
  verifyState: string;
  locChangesToday: number;
}

export interface DriverProfileDto {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  vehicleKind: string;
  vehicleReg: string | null;
  dlNo: string | null;
  verifyState: string;
  isOnline: boolean;
  isSusp: boolean;
}

export async function getCustomerProfileApi(): Promise<CustomerProfileDto> {
  const res = await apiJson<{ profile: CustomerProfileDto }>('/api/me/profile');
  return res.profile;
}

export async function updateCustomerProfileApi(payload: {
  fullName?: string;
  email?: string | null;
  cityCode?: string | null;
}): Promise<CustomerProfileDto> {
  const res = await apiJson<{ profile: CustomerProfileDto }>('/api/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.profile;
}

export async function getStoreProfileApi(): Promise<StoreProfileDto> {
  const res = await apiJson<{ profile: StoreProfileDto }>('/api/shop/profile');
  return res.profile;
}

export async function updateStoreProfileApi(payload: {
  storeName?: string;
  addrLine?: string;
  cityCode?: string | null;
  delivRadM?: number;
  minDelivFeePaise?: number;
  minOrderPaise?: number;
  upiVpa?: string | null;
}): Promise<StoreProfileDto> {
  const res = await apiJson<{ profile: StoreProfileDto }>('/api/shop/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.profile;
}

export async function updateStoreLocationApi(payload: {
  latDec: number;
  lngDec: number;
  addrLine?: string;
}): Promise<StoreProfileDto> {
  const res = await apiJson<{ profile: StoreProfileDto }>('/api/shop/location', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.profile;
}

export async function getDriverProfileApi(): Promise<DriverProfileDto> {
  const res = await apiJson<{ profile: DriverProfileDto }>('/api/driver/profile');
  return res.profile;
}

export async function updateDriverProfileApi(payload: {
  vehicleKind?: string;
  vehicleReg?: string | null;
}): Promise<DriverProfileDto> {
  const res = await apiJson<{ profile: DriverProfileDto }>('/api/driver/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.profile;
}
