export type AdConsentStatus = 'unset' | 'granted' | 'non_personalized' | 'denied';

const STORAGE_KEY = 'ook_ad_consent_v1';
const listeners = new Set<() => void>();

export function getAdConsentStatus(): AdConsentStatus {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'unset';
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === 'granted' || raw === 'non_personalized' || raw === 'denied') {
    return raw;
  }
  return 'unset';
}

export function setAdConsentStatus(next: AdConsentStatus): void {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    if (next === 'unset') {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  }
  listeners.forEach((fn) => fn());
}

export function subscribeAdConsent(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function hasAdRenderConsent(status: AdConsentStatus): boolean {
  return status === 'granted' || status === 'non_personalized';
}
