import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import { fetchWholesalerAnalyticsApi, fetchWholesalerDashboardApi, type WholesaleAnalyticsDto } from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';

type RangeKey = 'today' | '7d' | '30d' | '90d';

export function WholesalerDashboardPage() {
  const { realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>('7d');
  const [analytics, setAnalytics] = useState<WholesaleAnalyticsDto | null>(null);
  const [shopInfo, setShopInfo] = useState<{ storeName: string; isOpen: boolean; gstinCode: string | null } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [a, d] = await Promise.all([
        fetchWholesalerAnalyticsApi(range),
        fetchWholesalerDashboardApi(),
      ]);
      setAnalytics(a);
      setShopInfo(d.shop);
    } catch {
      // handled gracefully
    }
  }, [range]);

  useEffect(() => {
    void loadData();
  }, [loadData, realtimeTick]);

  useLiveResource(loadData, [realtimeTick, range, isAuthenticated]);

  const a = analytics;

  return (
    <div data-testid="wholesaler-dashboard-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE B2B ANALYTICS</div>
          <h1>{shopInfo?.storeName || t('wsDash.analyticsHeading')}</h1>
          <p>{shopInfo?.gstinCode ? `GSTIN ${shopInfo.gstinCode}` : 'Local B2B Distributor'}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders')}>
            {t('wsOrders.heading')} ({a?.pendingCount ?? 0})
          </button>
          <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders/history')}>
            {t('wsOrders.historyBtn')}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }} data-testid="ws-analytics-ranges">
        {(['today', '7d', '30d', '90d'] as RangeKey[]).map((r) => (
          <button
            key={r}
            type="button"
            className={range === r ? 'primary' : 'outline'}
            data-testid={`ws-range-${r}`}
            onClick={() => setRange(r)}
          >
            {r.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="kpi-grid" style={{ marginBottom: '16px' }}>
        <div className="card">
          <small>{t('wsDash.revenue')}</small>
          <h3>{formatRupees((a?.revenuePaise ?? 0) / 100)}</h3>
        </div>
        <div className="card">
          <small>{t('wsDash.ordersCount')}</small>
          <h3>{a?.ordersCount ?? 0}</h3>
        </div>
        <div className="card">
          <small>{t('wsDash.aov')}</small>
          <h3>{formatRupees((a?.aovPaise ?? 0) / 100)}</h3>
        </div>
        <div className="card">
          <small>{t('wsDash.activeBuyers')}</small>
          <h3>{a?.activeBuyersCount ?? 0}</h3>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
        <div className="card">
          <h3>{t('wsDash.paidVsUnpaid')}</h3>
          <p style={{ marginTop: '8px' }}>
            Paid: <strong>{formatRupees((a?.paidPaise ?? 0) / 100)}</strong>
          </p>
          <p>
            Unpaid: <strong>{formatRupees((a?.unpaidPaise ?? 0) / 100)}</strong>
          </p>
        </div>

        <div className="card">
          <h3>{t('wsDash.fulfillmentSplit')}</h3>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
            <span className="pill">Delivery: {a?.fulfillmentSplit.delivery ?? 0}</span>
            <span className="pill">Pickup: {a?.fulfillmentSplit.pickup ?? 0}</span>
            <span className="pill">Counter: {a?.fulfillmentSplit.counter ?? 0}</span>
            <span className="pill">Raw: {a?.fulfillmentSplit.raw ?? 0}</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: '14px' }}>
        <h3>{t('wsDash.topProducts')}</h3>
        {!a || a.topProducts.length === 0 ? (
          <p style={{ color: '#64748b', marginTop: '8px' }}>{t('wsDash.noOrdersYet')}</p>
        ) : (
          <ul style={{ margin: '10px 0 0', paddingLeft: '18px' }}>
            {a.topProducts.map((p) => (
              <li key={p.title} style={{ marginBottom: '6px' }}>
                <strong>{p.title}</strong> — {p.qty} units ({formatRupees(p.revenuePaise / 100)})
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
