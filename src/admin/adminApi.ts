let adminToken: string | null = null;

export function setAdminToken(token: string | null) {
  adminToken = token;
}

export function getAdminToken(): string | null {
  return adminToken;
}

export async function adminReq<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (adminToken) headers.set('Authorization', `Bearer ${adminToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const err = new Error(json?.error?.message || `HTTP ${res.status}`) as Error & { code?: string; status?: number };
    err.code = json?.error?.code;
    err.status = res.status;
    throw err;
  }
  return json.data as T;
}

export async function adminLogin(phone: string, password: string) {
  const data = await adminReq<{
    accessToken: string;
    activeRole: string;
    roles: string[];
    user: { id: string; fullName: string; phoneE164: string };
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ phone, password }),
  });
  if (!data.roles.includes('admin')) {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    throw new Error('This account does not hold the active admin role.');
  }
  adminToken = data.accessToken;
  if (data.activeRole !== 'admin') {
    const sw = await adminReq<{ accessToken: string; activeRole: string }>('/api/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ role: 'admin' }),
    });
    adminToken = sw.accessToken;
  }
  return data.user;
}

export async function adminReauth(password: string) {
  return adminReq<{ reauthUntilUtc: string }>('/api/auth/reauth', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function adminDownloadCsv(resource: string) {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/admin/export/${resource}`, { headers, credentials: 'include' });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ookmart-${resource}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatInr(paise: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100);
}
