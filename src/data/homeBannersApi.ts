import { getAccessToken } from '../app/authClient';

export interface HomeBanner {
  id: string;
  kind: 'image' | 'video';
  mediaUrl: string;
  smallUrl: string | null;
  posterUrl: string | null;
  altText: string;
  clickKind: 'none' | 'shop' | 'service_category' | 'search' | 'external';
  clickTarget: string | null;
  durationMs: number | null;
}
export interface BannerSettings { intervalSeconds: number; maxActive: number; videoMaxSeconds: number }
export interface AdminBanner extends HomeBanner {
  cityCode: string | null;
  titleInternal: string;
  advertiserName: string | null;
  notes: string | null;
  startUtc: string | null;
  endUtc: string | null;
  isActive: boolean;
  sortOrder: number;
  status: 'live' | 'scheduled' | 'expired' | 'inactive' | 'deleted';
  views: number;
  clicks: number;
  ctr: number;
  days: Array<{ day: string; views: number; clicks: number }>;
}
export interface BannerList extends BannerSettings { items: HomeBanner[] }
export async function fetchHomeBanners(): Promise<BannerList> {
  const token = getAccessToken();
  const response = await fetch('/api/public/banners', { cache: 'no-store', headers: token ? { Authorization: 'Bearer ' + token } : {} });
  if (!response.ok) throw new Error('Banners unavailable');
  const body = await response.json();
  if (!body.success) throw new Error('Banners unavailable');
  return body.data as BannerList;
}
export function recordBannerEvent(id: string, event: 'view' | 'click') {
  const token = getAccessToken();
  if (!token) return;
  void fetch('/api/public/banners/' + encodeURIComponent(id) + '/' + event, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, keepalive: true,
  }).catch(() => {});
}
