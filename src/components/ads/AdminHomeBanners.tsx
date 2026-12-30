import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, ButtonRow, Card, Checkbox, Modal, NumberField, TextField } from '../../ui';
import type { AdminBanner, BannerSettings } from '../../data/homeBannersApi';
import { AdminBannerForm } from './AdminBannerForm';
import { HomeBannerCarousel } from './HomeBannerCarousel';
import './homeBanners.css';

type RequestFn = <T>(url: string, init?: RequestInit) => Promise<T>;
type List = { items: AdminBanner[]; settings: BannerSettings; liveCount: number; total: number; page: number; limit: number; orderedIds: string[] };
export function AdminHomeBanners({ request, notify }: { request: RequestFn; notify: (message: string) => void }) {
  const [list, setList] = useState<List | null>(null);
  const [editing, setEditing] = useState<AdminBanner | 'new' | null>(null);
  const [preview, setPreview] = useState<AdminBanner | null>(null);
  const [removing, setRemoving] = useState<AdminBanner | null>(null);
  const [permanent, setPermanent] = useState(false);
  const [password, setPassword] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [settings, setSettings] = useState<BannerSettings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const result = await request<List>('/api/admin/banners?status=' + filter + '&page=' + page); setList(result); setSettings(result.settings); setError(''); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to load banners.'); }
  }, [request, filter, page]);
  useEffect(() => { void load(); }, [load]);
  async function action(fn: () => Promise<void>) {
    setBusy(true); setError('');
    try { await fn(); await load(); } catch (err) { setError(err instanceof Error ? err.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  function details(b: AdminBanner) {
    return { cityCode: b.cityCode, titleInternal: b.titleInternal, advertiserName: b.advertiserName, notes: b.notes, altText: b.altText,
      clickKind: b.clickKind, clickTarget: b.clickTarget, startUtc: b.startUtc, endUtc: b.endUtc, isActive: b.isActive, sortOrder: b.sortOrder };
  }
  function move(b: AdminBanner, delta: number) {
    const ids = [...(list?.orderedIds || [])];
    const from = ids.indexOf(b.id), to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void action(async () => { await request('/api/admin/banners/reorder', { method: 'PUT', body: JSON.stringify({ ids }) }); });
  }
  function remove(e: FormEvent) {
    e.preventDefault(); if (!removing) return;
    void action(async () => {
      await request('/api/auth/reauth', { method: 'POST', body: JSON.stringify({ password }) });
      await request('/api/admin/banners/' + removing.id + (permanent ? '?permanent=true' : ''), { method: 'DELETE' });
      setRemoving(null); setPassword(''); notify('Banner removed.');
    });
  }
  const items = (list?.items || []).filter(b => filter === 'all' || b.status === filter);
  return <div className="ui-stack ui-stack--md">
    <div className="banner-admin-header"><h2>Banners</h2><Button onClick={() => setEditing('new')}>Add banner</Button></div>
    {error && <p role="alert">{error}</p>}
    {list && list.liveCount > list.settings.maxActive && <p role="status">More banners are live than the display limit. The first banners in order are shown.</p>}
    {settings && <Card><form className="ui-stack ui-stack--sm" onSubmit={e => {
      e.preventDefault(); void action(async () => { await request('/api/admin/banners/settings', { method: 'PUT', body: JSON.stringify(settings) }); notify('Banner settings saved.'); });
    }}>
      <h3>Banner settings</h3>
      <NumberField label="Rotation interval (seconds)" min={3} max={15} value={settings.intervalSeconds} onChange={e => setSettings({ ...settings, intervalSeconds: Number(e.target.value) })} />
      <NumberField label="Maximum live banners" min={1} max={30} value={settings.maxActive} onChange={e => setSettings({ ...settings, maxActive: Number(e.target.value) })} />
      <NumberField label="Video play cap (seconds)" min={1} max={30} value={settings.videoMaxSeconds} onChange={e => setSettings({ ...settings, videoMaxSeconds: Number(e.target.value) })} />
      <Button type="submit" loading={busy}>Save settings</Button>
    </form></Card>}
    <ButtonRow>{['all', 'live', 'scheduled', 'expired', 'inactive', 'deleted'].map(f =>
      <Button key={f} variant={filter === f ? 'primary' : 'secondary'} onClick={() => { setFilter(f); setPage(1); }}>{f[0].toUpperCase() + f.slice(1)}</Button>)}</ButtonRow>
    {list && list.items.length === 0 && <p>No banners yet. Customers see the default Ook Mart banner.</p>}
    {list && items.length === 0 && list.items.length > 0 && <p>No banners in this state.</p>}
    {items.map(b => <Card key={b.id}><div className="ui-stack ui-stack--sm">
      <img className="banner-admin-preview" src={b.posterUrl || b.smallUrl || b.mediaUrl} alt={b.altText} />
      <strong>{b.titleInternal} · {b.kind === 'video' ? 'Video' : 'Image'}</strong>
      <span>City · {b.cityCode || 'All cities'}</span>
      <span>{b.advertiserName || '—'} · {b.status}</span>
      <span>IST · {b.startUtc ? new Date(b.startUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'No start'} – {b.endUtc ? new Date(b.endUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'No end'}</span>
      <span>{b.clickKind} · {b.clickTarget || '—'}</span>
      <span>{b.views} views · {b.clicks} clicks · {b.ctr.toFixed(1)}% CTR</span>
      <details><summary>Last 30 days</summary>{b.days.map(d => <p key={d.day}>{d.day} · {d.views} views · {d.clicks} clicks</p>)}</details>
      <ButtonRow>
        {b.status !== 'deleted' && <>
          <Button variant="secondary" disabled={busy} onClick={() => move(b, -1)}>Move up</Button>
          <Button variant="secondary" disabled={busy} onClick={() => move(b, 1)}>Move down</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { void action(async () => {
            await request('/api/admin/banners/' + b.id, { method: 'PATCH', body: JSON.stringify({ ...details(b), isActive: !b.isActive }) });
          }); }}>{b.isActive ? 'Deactivate' : 'Activate'}</Button>
          <Button variant="secondary" onClick={() => setEditing(b)}>Edit</Button>
          <Button variant="secondary" onClick={() => setPreview(b)}>Preview as customer</Button>
        </>}
        <Button variant="danger" onClick={() => { setRemoving(b); setPermanent(b.status === 'deleted'); setPassword(''); }}>Delete</Button>
      </ButtonRow>
    </div></Card>)}
    {list && list.total > list.limit && <ButtonRow>
      <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
      <span>Page {page} of {Math.ceil(list.total / list.limit)}</span>
      <Button variant="secondary" disabled={page * list.limit >= list.total} onClick={() => setPage(p => p + 1)}>Next</Button>
    </ButtonRow>}
    {editing && <AdminBannerForm banner={editing === 'new' ? undefined : editing} request={request} close={saved => {
      setEditing(null); if (saved) { notify('Banner saved.'); void load(); }
    }} />}
    {preview && list && <Modal title="Preview as customer" onClose={() => setPreview(null)}>
      <div className="banner-phone-preview"><HomeBannerCarousel preview={{ ...list.settings, items: [preview] }} /></div>
    </Modal>}
    {removing && <Modal title="Confirm banner deletion" onClose={() => { setRemoving(null); setPassword(''); }}>
      <form className="ui-stack ui-stack--md" onSubmit={remove}>
        <p>{removing.titleInternal}</p>
        <Checkbox label="Permanently delete now" checked={permanent} onChange={setPermanent} />
        <TextField label="Admin password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        {error && <p role="alert">{error}</p>}
        <ButtonRow><Button variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy}>Delete</Button></ButtonRow>
      </form>
    </Modal>}
  </div>;
}
