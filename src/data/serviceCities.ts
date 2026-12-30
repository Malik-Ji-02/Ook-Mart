import { apiJson } from '../app/authClient';
export interface ServiceCity {
  id: string; code: string; name: string; state: string;
  lat: number; lng: number; radiusKm: number; active: boolean;
}
export const getCities = () => apiJson<ServiceCity[]>('/api/cities');
export const resolveCity = (lat: number, lng: number) => apiJson<ServiceCity>('/api/cities/resolve', {
  method: 'POST', body: JSON.stringify({ lat, lng }),
});
export const saveLocation = (code: string, source: 'manual' | 'gps', coords?: { lat: number; lng: number }) =>
  apiJson<ServiceCity>('/api/location', { method: 'PUT', body: JSON.stringify({ code, source, ...coords }) });
