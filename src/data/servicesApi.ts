import { apiJson } from '../app/authClient';

export interface ServiceCategoryDto {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  iconName: string;
  sortOrder: number;
}

export interface ShopServiceDto {
  id: string;
  shopId: string;
  shopName?: string;
  cityCode?: string;
  catId: string;
  catNameEn?: string;
  catNameHi?: string;
  title: string;
  descrText: string | null;
  pricePaise: number | null;
  priceUnit: string | null;
  isActive: boolean;
}

export interface ServiceRequestDto {
  id: string;
  shopId: string;
  shopName?: string;
  custUserId: string;
  serviceId: string | null;
  serviceTitle?: string | null;
  catId: string;
  catNameEn?: string;
  catNameHi?: string;
  reqState: 'requested' | 'accepted' | 'completed' | 'cancelled';
  noteText: string | null;
  prefSlot: string | null;
  addrLine: string | null;
  custPhone: string | null;
  shopNote: string | null;
  createdUtc: string;
  updatedUtc: string;
}

export async function listPublicServiceCategoriesApi(): Promise<ServiceCategoryDto[]> {
  const res = await apiJson<{ categories: ServiceCategoryDto[] }>('/api/public/service-categories');
  return res.categories || [];
}

export async function listPublicServicesApi(params?: { catId?: string; q?: string }): Promise<ShopServiceDto[]> {
  const qs = new URLSearchParams();
  if (params?.catId) qs.set('catId', params.catId);
  if (params?.q) qs.set('q', params.q);
  const res = await apiJson<{ services: ShopServiceDto[] }>(`/api/public/services${qs.toString() ? `?${qs}` : ''}`);
  return res.services || [];
}

export async function listCustomerServiceRequestsApi(): Promise<ServiceRequestDto[]> {
  const res = await apiJson<{ requests: ServiceRequestDto[] }>('/api/me/service-requests');
  return res.requests || [];
}

export async function createCustomerServiceRequestApi(payload: {
  shopId: string;
  catId: string;
  serviceId?: string | null;
  noteText?: string | null;
  prefSlot?: string | null;
  addrLine?: string | null;
}): Promise<ServiceRequestDto> {
  const res = await apiJson<{ request: ServiceRequestDto }>('/api/me/service-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.request;
}

export async function cancelCustomerServiceRequestApi(id: string): Promise<ServiceRequestDto> {
  const res = await apiJson<{ request: ServiceRequestDto }>(`/api/me/service-requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
  });
  return res.request;
}

export async function getShopServicesProfileApi(): Promise<{
  sellsProducts: boolean;
  offersServices: boolean;
  professionCatIds: string[];
  services: ShopServiceDto[];
}> {
  return apiJson('/api/shop/services');
}

export async function updateShopServiceSettingsApi(payload: {
  sellsProducts?: boolean;
  offersServices?: boolean;
  professionCatIds?: string[];
}) {
  return apiJson<{
    sellsProducts: boolean;
    offersServices: boolean;
    professionCatIds: string[];
    services: ShopServiceDto[];
  }>('/api/shop/service-settings', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createShopServiceApi(payload: {
  catId: string;
  title: string;
  descrText?: string | null;
  pricePaise?: number | null;
  priceUnit?: string | null;
}): Promise<ShopServiceDto> {
  const res = await apiJson<{ service: ShopServiceDto }>('/api/shop/services', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.service;
}

export async function updateShopServiceApi(
  id: string,
  payload: { title?: string; descrText?: string | null; pricePaise?: number | null; priceUnit?: string | null; isActive?: boolean },
): Promise<ShopServiceDto> {
  const res = await apiJson<{ service: ShopServiceDto }>(`/api/shop/services/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.service;
}

export async function listShopServiceRequestsApi(): Promise<ServiceRequestDto[]> {
  const res = await apiJson<{ requests: ServiceRequestDto[] }>('/api/shop/service-requests');
  return res.requests || [];
}

export async function transitionShopServiceRequestApi(
  id: string,
  toState: 'accepted' | 'completed' | 'cancelled',
  shopNote?: string,
): Promise<ServiceRequestDto> {
  const res = await apiJson<{ request: ServiceRequestDto }>(`/api/shop/service-requests/${encodeURIComponent(id)}/transition`, {
    method: 'POST',
    body: JSON.stringify({ toState, shopNote }),
  });
  return res.request;
}
