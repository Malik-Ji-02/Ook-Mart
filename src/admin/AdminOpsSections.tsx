import { useCallback, useEffect, useState } from 'react';
import { adminDownloadCsv, adminReq, formatInr } from './adminApi';
import { AdminPhotoModerationPanel } from './AdminPhotoModerationPanel';

interface Props {
  section: string;
  runDestructive: (label: string, fn: (reason: string) => Promise<void>) => void;
  notify: (msg: string) => void;
}

export function AdminOpsSections({ section, runDestructive, notify }: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    setRows([]);
    if (section === 'bills') {
      const p = filter ? `?billState=${filter}` : '';
      adminReq<{ items: any[] }>(`/api/admin/bills${p}`).then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'deliveries') {
      adminReq<{ items: any[] }>('/api/admin/deliveries').then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'catalog') {
      adminReq<{ items: any[] }>('/api/admin/catalog/items').then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'enrichment') {
      adminReq<{ items: any[] }>('/api/admin/enrichment-jobs').then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'wholesale') {
      adminReq<{ items: any[] }>('/api/admin/wholesale-orders').then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'tickets') {
      adminReq<{ items: any[] }>('/api/admin/tickets').then((d) => { if (!cancelled) setRows(d.items); }).catch((e) => notify(e.message));
    } else if (section === 'audit') {
      adminReq<{ logs: any[] }>('/api/admin/audit-logs?limit=100').then((d) => { if (!cancelled) setRows(d.logs || []); }).catch((e) => notify(e.message));
    } else if (section === 'settings') {
      adminReq('/api/admin/settings').then((s) => { if (!cancelled) setSettings(s); }).catch((e) => notify(e.message));
    }
    return () => { cancelled = true; };
  }, [section, filter, notify]);

  const load = useCallback(() => {
    setFilter((f) => f);
  }, []);

  if (section === 'bills') {
    return (
      <div>
        <div className="adm-toolbar">
          <select aria-label="Filter bills by state" className="adm-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All states</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="verified">Verified</option>
            <option value="payment_pending">Payment Pending</option>
            <option value="paid">Paid</option>
            <option value="closed">Closed</option>
          </select>
          <button className="adm-btn outline" onClick={() => void adminDownloadCsv('bills')}>Export CSV</button>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Bill No</th><th>Shop</th><th>Customer</th><th>State</th><th>Total</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>{b.billNo || b.id.slice(0, 8)}</td>
                  <td>{b.shopName}</td>
                  <td>{b.custName}</td>
                  <td><span className="adm-badge">{b.billState}</span></td>
                  <td>{formatInr(b.totalPaise)}</td>
                  <td>
                    {b.billState !== 'paid' && b.billState !== 'closed' && b.billState !== 'cancelled' ? (
                      <button className="adm-btn danger" onClick={() => runDestructive('Cancel unpaid bill', async (reason) => {
                        await adminReq(`/api/admin/bills/${b.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });
                        load();
                      })}>Cancel</button>
                    ) : <small>Immutable</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'deliveries') {
    return (
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Bill</th><th>Shop</th><th>Mode</th><th>State</th><th>Actions</th></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id}>
                <td>{d.billNo || String(d.billId || d.id || '').slice(0, 8)}</td>
                <td>{d.shopName}</td>
                <td>{d.delivMode}</td>
                <td><span className="adm-badge">{d.delivState}</span></td>
                <td>
                  {d.delivState !== 'delivered' && d.delivState !== 'cancelled' && (
                    <button className="adm-btn danger" onClick={() => runDestructive('Fail delivery job', async (reason) => {
                      await adminReq(`/api/admin/deliveries/${d.id}/state`, { method: 'POST', body: JSON.stringify({ state: 'failed', reason }) });
                      load();
                    })}>Mark Failed</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'catalog') {
    return (
      <div>
        <AdminPhotoModerationPanel notify={notify} />
        <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Brand / Item</th><th>Pack</th><th>HSN</th><th>GST %</th><th>Verify</th><th>Action</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.brand}</strong> {c.itemName}</td>
                <td>{c.packQty} {c.packUnit}</td>
                <td>{c.hsnCode || '—'}</td>
                <td>{c.gstBps != null ? `${c.gstBps / 100}%` : '—'}</td>
                <td><span className="adm-badge">{c.verifyState}</span></td>
                <td>
                  {c.verifyState !== 'admin_verified' && (
                    <button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/catalog/items/${c.id}`, { method: 'PATCH', body: JSON.stringify({ verifyState: 'admin_verified' }) }).then(load)}>Verify</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    );
  }

  if (section === 'enrichment') {
    return (
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Item</th><th>State</th><th>Attempts</th><th>Error</th><th>Action</th></tr></thead>
          <tbody>
            {rows.map((j) => (
              <tr key={j.id}>
                <td>{j.brand} {j.itemName}</td>
                <td><span className={`adm-badge ${j.jobState === 'failed' ? 'bad' : ''}`}>{j.jobState}</span></td>
                <td>{j.attempts}</td>
                <td>{j.errMsg || '—'}</td>
                <td>{j.jobState === 'failed' && <button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/enrichment-jobs/${j.id}/retry`, { method: 'POST' }).then(load)}>Retry</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'wholesale') {
    return (
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Order</th><th>Wholesaler</th><th>Buyer</th><th>State</th><th>Total</th></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>{o.orderNo || o.id.slice(0, 8)}</td><td>{o.wsName}</td><td>{o.retailName}</td>
                <td><span className="adm-badge">{o.orderState}</span></td><td>{formatInr(o.totalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'tickets') {
    return (
      <div>
        <div className="adm-toolbar">
          <button className="adm-btn outline" onClick={() => void adminDownloadCsv('tickets')}>Export CSV</button>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>User</th><th>Role</th><th>Subject</th><th>State</th><th>Action</th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={5}>No complaints / support tickets yet.</td></tr> : rows.map((t) => (
                <tr key={t.id}>
                  <td>{t.userName} ({t.userPhone})</td><td>{t.roleCode}</td><td>{t.subject}</td>
                  <td><span className="adm-badge">{t.ticketState}</span></td>
                  <td>
                    {t.ticketState !== 'resolved' && (
                      <button className="adm-btn outline" onClick={() => void adminReq(`/api/admin/tickets/${t.id}`, { method: 'PATCH', body: JSON.stringify({ ticketState: 'resolved' }) }).then(load)}>Resolve</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'audit') {
    return (
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>When</th><th>Action</th><th>Entity</th><th>Actor</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>{new Date(a.createdUtc).toLocaleString()}</td>
                <td><code>{a.actionCode}</code></td>
                <td>{a.entityKind} · {String(a.entityId).slice(0, 8)}</td>
                <td>{String(a.actorUserId || '').slice(0, 8)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'settings' && settings) {
    return (
      <div className="adm-card" style={{ maxWidth: '520px' }}>
        <h2>Platform Settings</h2>
        <p>City: <strong>{settings.cityCode}</strong> · Center: {settings.centerLat}, {settings.centerLng}</p>
        <p>Service Radius: <strong>{settings.serviceRadiusKm} km</strong> · Default Delivery Radius: <strong>{settings.defaultDelivRadiusKm} km</strong></p>
        <button className="adm-btn" onClick={() => runDestructive('Update platform settings', async (reason) => {
          const updated = await adminReq('/api/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({ ...settings, reason }),
          });
          setSettings(updated);
          notify('Platform settings saved.');
        })}>Save Settings</button>
      </div>
    );
  }

  return <div className="adm-card">Loading…</div>;
}
