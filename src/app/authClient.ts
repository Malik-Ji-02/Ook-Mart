import { Capacitor } from '@capacitor/core';

export type CanonicalRole = 'customer' | 'shopkeeper' | 'driver' | 'wholesaler' | 'admin';

export interface AuthUser {
  id: string;
  fullName: string;
  phoneE164: string;
  emailAddr: string | null;
  cityCode: string | null;
  isActive: boolean;
}

export interface AuthSessionPayload {
  accessToken: string;
  expiresInSec: number;
  activeRole: CanonicalRole;
  roles: CanonicalRole[];
  needsName: boolean;
  user: AuthUser;
  refreshToken?: string;
}

const NATIVE_REFRESH_KEY = 'ook_native_refresh_token';
const SESSION_HINT_KEY = 'ook_has_session';

// Access token lives STRICTLY in JS memory (never localStorage/sessionStorage).
let inMemoryAccessToken: string | null = null;
let inflightRefresh: Promise<AuthSessionPayload | null> | null = null;

function setSessionHint(hasSession: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (hasSession) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function hasSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function getNativeRefreshToken(): string | null {
  if (!isNative()) return null;
  try {
    return window.localStorage.getItem(NATIVE_REFRESH_KEY);
  } catch {
    return null;
  }
}

function setNativeRefreshToken(token: string | undefined | null): void {
  if (!isNative()) return;
  try {
    if (token) {
      window.localStorage.setItem(NATIVE_REFRESH_KEY, token);
    } else {
      window.localStorage.removeItem(NATIVE_REFRESH_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
  setNativeRefreshToken(null);
}

export async function apiJson<T>(url: string, init: RequestInit = {}, allowRetry = true): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  if (isNative()) {
    headers.set('X-Ook-Client', 'native');
  }

  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  if (res.status === 401 && allowRetry && !url.includes('/api/auth/') && !url.includes('/api/dev/login')) {
    const refreshed = await refreshSessionApi();
    if (refreshed?.accessToken) {
      return apiJson<T>(url, init, false);
    }
  }

  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    const msg = body?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = body?.error?.code;
    throw err;
  }
  return body.data as T;
}

export async function requestOtpApi(phone: string): Promise<{ challengeId: string; expiresInSec: number }> {
  return apiJson('/api/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  }, false);
}

export async function verifyOtpApi(params: {
  phone: string;
  code: string;
  challengeId?: string;
  fullName?: string;
}): Promise<AuthSessionPayload> {
  const data = await apiJson<AuthSessionPayload>('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify(params),
  }, false);
  inMemoryAccessToken = data.accessToken;
  setSessionHint(true);
  setNativeRefreshToken(data.refreshToken);
  return data;
}

export async function updateMeApi(patch: { fullName?: string; emailAddr?: string | null; cityCode?: string | null }): Promise<{ user: AuthUser }> {
  return apiJson('/api/me', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function refreshSessionApi(preferredRole?: CanonicalRole): Promise<AuthSessionPayload | null> {
  if (!isNative() && !hasSessionHint()) {
    return null;
  }
  if (inflightRefresh) return inflightRefresh;
  inflightRefresh = (async () => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const bodyObj: Record<string, unknown> = {};
      if (preferredRole) bodyObj.activeRole = preferredRole;
      if (isNative()) {
        headers['X-Ook-Client'] = 'native';
        const rt = getNativeRefreshToken();
        if (!rt) return null;
        bodyObj.refreshToken = rt;
      }
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(bodyObj),
      });
      if (!res.ok) {
        clearAccessToken();
        setSessionHint(false);
        return null;
      }
      const json = await res.json();
      if (!json?.success || !json.data?.accessToken) {
        clearAccessToken();
        setSessionHint(false);
        return null;
      }
      const data = json.data as AuthSessionPayload;
      inMemoryAccessToken = data.accessToken;
      setSessionHint(true);
      setNativeRefreshToken(data.refreshToken);
      return data;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();
  return inflightRefresh;
}

export async function switchRoleApi(role: CanonicalRole): Promise<{
  accessToken: string;
  expiresInSec: number;
  activeRole: CanonicalRole;
  roles: CanonicalRole[];
}> {
  const data = await apiJson<{
    accessToken: string;
    expiresInSec: number;
    activeRole: CanonicalRole;
    roles: CanonicalRole[];
  }>('/api/auth/switch-role', {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
  inMemoryAccessToken = data.accessToken;
  return data;
}

export async function devLoginApi(role: CanonicalRole, phone?: string): Promise<AuthSessionPayload> {
  const data = await apiJson<AuthSessionPayload>('/api/dev/login', {
    method: 'POST',
    body: JSON.stringify({ role, phone }),
  }, false);
  inMemoryAccessToken = data.accessToken;
  setSessionHint(true);
  setNativeRefreshToken(data.refreshToken);
  return data;
}

export async function logoutApi(): Promise<void> {
  const nativeRt = getNativeRefreshToken();
  clearAccessToken();
  setSessionHint(false);
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(nativeRt ? { refreshToken: nativeRt } : {}),
    });
  } catch {
    // ignore network failure during local logout cleanup
  }
}

export async function fetchQrTokenApi(): Promise<{ tokenCode: string; rotatedUtc: string }> {
  return apiJson('/api/me/qr-token');
}

export async function rotateQrTokenApi(): Promise<{ tokenCode: string; rotatedUtc: string }> {
  return apiJson('/api/me/qr-token/rotate', { method: 'POST' });
}
