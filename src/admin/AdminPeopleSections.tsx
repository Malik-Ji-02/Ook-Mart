import { useCallback, useEffect, useState } from 'react';
import { adminDownloadCsv, adminReq, formatInr } from './adminApi';
import { AdminShopInventoryCards } from './AdminShopInventoryCards';

interface ActionHelper {
  runDestructive: (label: string, fn: (reason: string) => Promise<void>) => void;
  notify: (msg: string) => void;
}

export function AdminUsersSection({ runDestructive, notify }: ActionHelper) {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: any[]; total: number }>({ items: [], total: 0 });
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams({ page: String(page), limit: '25' });
    if (q) p.set('q', q);
    if (role) p.set('role', role);
    if (status) p.set('status', status);
    adminReq<{ items: any[]; total: number }>(`/api/admin/users?${p}`).then(setData).catch((e) => notify(e.message));
  }, [q, role, status, page, notify]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (id: string) => {
    setDetail(await adminReq(`/api/admin/users/${id}`));
  };

  return (
    <div>
      <div className="adm-toolbar">
        <input className="adm-input" placeholder="Search name, phone, id…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select aria-label="Filter users by role" className="adm-select" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="customer">Customer</option>
          <option value="shopkeeper">Shopkeeper</option>
          <option value="driver">Driver</option>
          <option value="wholesaler">Wholesaler</option>
          <option value="admin">Admin</option>
        </select>
        <select aria-label="Filter users by status" className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deactivated">Deactivated</option>
        </select>
        <button className="adm-btn outline" onClick={() => void adminDownloadCsv('users')}>Export CSV</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Name</th><th>Phone</th><th>Roles</th><th>Status</th><th>Last Login</th><th>Actions</th></tr></thead>
          <tbody>
            {data.items.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.fullName}</strong></td>
                <td>{u.phoneE164}</td>
                <td>{u.roles.filter((r: any) => r.isActive).map((r: any) => r.roleCode).join(', ') || '—'}</td>
                <td><span className={`adm-badge ${u.isActive ? '' : 'bad'}`}>{u.deactUtc ? 'Deactivated' : u.isActive ? 'Active' : 'Suspended'}</span></td>
                <td>{u.lastLoginUtc ? new Date(u.lastLoginUtc).toLocaleDateString() : 'Never'}</td>
                <td><button className="adm-btn outline" onClick={() => void openDetail(u.id)}>Inspect</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adm-toolbar" style={{ marginTop: '10px' }}>
        <button className="adm-btn outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
        <span>Page {page} · {data.total} total</span>
        <button className="adm-btn outline" disabled={page * 25 >= data.total} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
      {detail && (
        <div className="adm-drawer-bg" onClick={() => setDetail(null)}>
          <div className="adm-drawer" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.user.fullName}</h2>
            <p>
              {detail.user.phoneE164} · {detail.user.emailAddr || 'Not provided'}
              {(detail.user.mustSetPw || detail.user.forceResetUtc) && (
                <> · <span className="adm-badge warn" data-testid="admin-user-reset-pending">Reset pending</span></>
              )}
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
              {detail.user.isActive ? (
                <button className="adm-btn danger" onClick={() => runDestructive('Suspend user', async (reason) => {
                  await adminReq(`/api/admin/users/${detail.user.id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) });
                  setDetail(null); load();
                })}>Suspend</button>
              ) : (
                <button className="adm-btn" onClick={() => runDestructive('Unsuspend user', async (reason) => {
                  await adminReq(`/api/admin/users/${detail.user.id}/unsuspend`, { method: 'POST', body: JSON.stringify({ reason }) });
                  setDetail(null); load();
                })}>Unsuspend</button>
              )}
              {(detail.user.mustSetPw || detail.user.forceResetUtc) ? (
                <button className="adm-btn outline" data-testid="admin-cancel-force-reset-btn" onClick={() => runDestructive('Cancel forced reset', async (reason) => {
                  await adminReq(`/api/admin/users/${detail.user.id}/cancel-force-reset`, { method: 'POST', body: JSON.stringify({ reason }) });
                  await openDetail(detail.user.id); load();
                })}>Cancel forced reset</button>
              ) : (
                <button className="adm-btn outline" data-testid="admin-force-reset-btn" onClick={() => runDestructive('Force password reset', async (reason) => {
                  await adminReq(`/api/admin/users/${detail.user.id}/force-reset`, { method: 'POST', body: JSON.stringify({ reason }) });
                  await openDetail(detail.user.id); load();
                  notify('Password reset forced & sessions revoked.');
                })}>Force Password Reset</button>
              )}
              <button className="adm-btn danger" onClick={() => runDestructive('Deactivate user', async (reason) => {
                await adminReq(`/api/admin/users/${detail.user.id}/deactivate`, { method: 'POST', body: JSON.stringify({ reason }) });
                setDetail(null); load();
              })}>Deactivate</button>
            </div>
            <h3>Recent Bills (Read-Only)</h3>
            <ul>{detail.bills.map((b: any) => <li key={b.id}>{b.billNo || b.id.slice(0, 8)} · {b.billState} · {formatInr(b.totalPaise)}</li>)}</ul>
            <button className="adm-btn outline" onClick={() => setDetail(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminShopsSection({ runDestructive, notify }: ActionHelper) {
  const [q, setQ] = useState('');
  const [storeKind, setStoreKind] = useState('');
  const [appState, setAppState] = useState('');
  const [data, setData] = useState<{ items: any[]; total: number }>({ items: [], total: 0 });
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams({ limit: '50' });
    if (q) p.set('q', q);
    if (storeKind) p.set('storeKind', storeKind);
    if (appState) p.set('appState', appState);
    adminReq<{ items: any[]; total: number }>(`/api/admin/shops?${p}`).then(setData).catch((e) => notify(e.message));
  }, [q, storeKind, appState, notify]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="adm-toolbar">
        <input className="adm-input" placeholder="Search shop, GSTIN, owner…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Filter shops by store kind" className="adm-select" value={storeKind} onChange={(e) => setStoreKind(e.target.value)}>
          <option value="">Retail & Wholesale</option>
          <option value="retail">Retail</option>
          <option value="wholesale">Wholesale</option>
        </select>
        <select aria-label="Filter shops by approval state" className="adm-select" value={appState} onChange={(e) => setAppState(e.target.value)}>
          <option value="">All states</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
        <button className="adm-btn outline" onClick={() => void adminDownloadCsv('shops')}>Export CSV</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Shop</th><th>Kind</th><th>Cat</th><th>State</th><th>Open</th><th>Radius</th><th>Actions</th></tr></thead>
          <tbody>
            {data.items.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.shopName}</strong><br /><small>{s.ownerName} ({s.ownerPhone})</small></td>
                <td>{s.storeKind}</td>
                <td>{s.billCat}</td>
                <td><span className={`adm-badge ${s.isSusp ? 'bad' : s.appState === 'approved' ? '' : 'warn'}`}>{s.isSusp ? 'suspended' : s.appState}</span></td>
                <td>{s.isOpen ? 'Open' : 'Closed'}</td>
                <td>{s.delivRadKm} km</td>
                <td><button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/shops/${s.id}/detail`).then(setDetail)}>Inspect</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detail && (
        <div className="adm-drawer-bg" onClick={() => setDetail(null)}>
          <div className="adm-drawer" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.shop.store_name}</h2>
            <p>Category: {detail.shop.bill_cat} · GSTIN: {detail.shop.gstin_code || 'Not provided'} · Radius: {detail.shop.deliv_rad_km ?? 5} km</p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <button className="adm-btn" onClick={() => void adminReq(`/api/admin/shops/${detail.shop.id}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'approve', billCat: detail.shop.gstin_code ? 'gst' : 'local' }) }).then(() => { setDetail(null); load(); })}>Approve</button>
              <button className="adm-btn danger" onClick={() => runDestructive('Suspend shop', async (note) => {
                await adminReq(`/api/admin/shops/${detail.shop.id}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'suspend', note }) });
                setDetail(null); load();
              })}>Suspend</button>
              <button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/shops/${detail.shop.id}/compliance`, { method: 'PATCH', body: JSON.stringify({ isOpen: !detail.shop.is_open, reason: 'Admin open status toggle' }) }).then(() => { setDetail(null); load(); notify('Updated shop open status.'); })}>Toggle Open</button>
            </div>
            <AdminShopInventoryCards items={detail.inventory || []} summary={detail.inventorySummary} />
            <button className="adm-btn outline" onClick={() => setDetail(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminDriversSection({ runDestructive, notify }: ActionHelper) {
  const [data, setData] = useState<{ items: any[]; total: number }>({ items: [], total: 0 });
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(() => {
    adminReq<{ items: any[]; total: number }>('/api/admin/drivers?limit=50').then(setData).catch((e) => notify(e.message));
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="adm-toolbar">
        <button className="adm-btn outline" onClick={() => void adminDownloadCsv('drivers')}>Export CSV</button>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Driver</th><th>Phone</th><th>Vehicle</th><th>State</th><th>Online</th><th>Actions</th></tr></thead>
          <tbody>
            {data.items.map((d) => (
              <tr key={d.id}>
                <td><strong>{d.fullName}</strong></td>
                <td>{d.phoneE164}</td>
                <td>{d.vehKind} · {d.vehRegNo || '—'}</td>
                <td><span className={`adm-badge ${d.isSusp ? 'bad' : d.isApproved ? '' : 'warn'}`}>{d.isSusp ? 'suspended' : d.appState}</span></td>
                <td>{d.isOnline ? 'Online' : 'Offline'}</td>
                <td><button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/drivers/${d.id}/detail`).then(setDetail)}>Inspect</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {detail && (
        <div className="adm-drawer-bg" onClick={() => setDetail(null)}>
          <div className="adm-drawer" onClick={(e) => e.stopPropagation()}>
            <h2>{detail.driver.full_name}</h2>
            <p>{detail.driver.phone_e164} · {detail.driver.veh_kind} ({detail.driver.veh_reg_no})</p>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
              <button className="adm-btn" onClick={() => void adminReq(`/api/admin/drivers/${detail.driver.id}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'approve' }) }).then(() => { setDetail(null); load(); })}>Approve</button>
              <button className="adm-btn danger" onClick={() => runDestructive('Suspend driver', async (note) => {
                await adminReq(`/api/admin/drivers/${detail.driver.id}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'suspend', note }) });
                setDetail(null); load();
              })}>Suspend (Force Offline)</button>
            </div>
            <h3>Documents ({detail.docs.length})</h3>
            <ul>{detail.docs.map((doc: any) => <li key={doc.id}>{doc.doc_kind} · {doc.verify_state} · Exp {doc.expires_utc ? new Date(doc.expires_utc).toLocaleDateString() : '—'}</li>)}</ul>
            <button className="adm-btn outline" onClick={() => setDetail(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
