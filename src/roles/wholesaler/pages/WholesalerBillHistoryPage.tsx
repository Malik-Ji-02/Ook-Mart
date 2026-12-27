import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { fetchWholesalerDashboardApi, getWholesalerOrdersCsvUrl, type WholesaleOrderDto } from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';

export function WholesalerBillHistoryPage() {
  const { t, formatRupees, formatIstDate } = useI18n();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Array<WholesaleOrderDto & { orderKind?: string }>>([]);
  const [stateFilter, setStateFilter] = useState('');
  const [kindFilter, setKindFilter] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetchWholesalerDashboardApi();
      setOrders(res.orders || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = orders.filter((o) => {
    if (stateFilter && o.wsState !== stateFilter) return false;
    if (kindFilter && (o.orderKind || 'online') !== kindFilter) return false;
    return true;
  });

  const handleExportCsv = async () => {
    const token = getAccessToken();
    const res = await fetch(getWholesalerOrdersCsvUrl({ state: stateFilter || undefined, kind: kindFilter || undefined }), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wholesale-orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-testid="wholesaler-history-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE LEDGER</div>
          <h1>{t('wsOrders.historyBtn')}</h1>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders')}>← {t('wsOrders.heading')}</button>
          <button type="button" className="primary" onClick={() => void handleExportCsv()} data-testid="ws-export-csv-btn">
            Export CSV
          </button>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
          <option value="">All States</option>
          <option value="submitted">Submitted</option>
          <option value="accepted">Accepted</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="rejected">Rejected</option>
        </select>
        <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="">All Kinds</option>
          <option value="online">Online</option>
          <option value="counter">Counter</option>
          <option value="raw">Raw</option>
        </select>
      </div>

      <div className="card">
        <table className="adm-table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Bill / Order</th>
              <th>Buyer</th>
              <th>Kind</th>
              <th>State</th>
              <th>Payment</th>
              <th>Total</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr key={o.id}>
                <td>
                  <button type="button" className="text-button" onClick={() => navigate(`/wholesaler/orders/${encodeURIComponent(o.id)}`)}>
                    {o.invNo || o.orderNo}
                  </button>
                </td>
                <td>{o.buyerName || o.buyerShopId.slice(0, 8)}</td>
                <td>{o.orderKind || 'online'}</td>
                <td><span className="pill">{o.wsState}</span></td>
                <td><span className="pill">{o.payState}</span></td>
                <td><strong>{formatRupees(o.totalPaise / 100)}</strong></td>
                <td>{formatIstDate(o.createdUtc)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
