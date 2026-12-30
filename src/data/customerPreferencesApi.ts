import { apiJson } from '../app/authClient';
import type { SmartCartMode } from './intelligenceApi';
export interface ShoppingPreferences {
  mode: SmartCartMode;
  fulfillment: 'delivery' | 'pickup';
  verifiedQuality: boolean;
}
export const getShoppingPreferences = () => apiJson<ShoppingPreferences>('/api/me/preferences');
export const saveShoppingPreferences = (prefs: ShoppingPreferences) =>
  apiJson<ShoppingPreferences>('/api/me/preferences', { method: 'PUT', body: JSON.stringify(prefs) });
