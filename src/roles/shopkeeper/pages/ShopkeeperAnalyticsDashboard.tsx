import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { fetchShopAnalyticsApi, type ShopAnalyticsDto } from '../../../data/billingApi';
import { fetchShopMeApi } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { ShopkeeperLiveControls } from '../components/ShopkeeperLiveControls';

export function ShopkeeperAnalyticsDashboard() {
  const { realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatPaise } = useI18n();
  const navigate = useNavigate();
  const [range, setRange] = useState<'today' | '7d' | '30d'>('7d');
  const [storeName, setStoreName] = useState('');
  const [billCat, setBillCat] = useState<'local' | 'gst'>('local');
  const [isSusp, setIsSusp] = useState(false);
  const [analytics, setAnalytics] = useState<ShopAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchShopMeApi(), fetchShopAnalyticsApi(range)])
      .then(([me, an]) => {
        if (cancelled) return;
        if (me.shop) {
          setStoreName(me.shop.storeName);
          setBillCat(me.shop.billCat);
          setIsSusp(Boolean(me.shop.isSusp));
        }
        setAnalytics(an);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, realtimeTick, range]);

  const maxSales = Math.max(1, ...(analytics?.dailySeries.map((d) => d.salesPaise) || [1]));

  return (
    <div data-testid="shopkeeper-analytics-dashboard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('shopkeeper.eyebrow')}</div>
          <h1>{t('shopkeeper.dashTitle')}</h1>
          <p>{t('shopkeeper.dashWelcome', { store: storeName || t('shopkeeper.storeDefaultName') })}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="primary" onClick={() => navigate('/shopkeeper/create-bill')}>
            {t('nav.createBill')} <Icon name="plus" size={16} />
          </button>
          <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders')}>
            {t('nav.orders')} {analytics && analytics.pendingCount > 0 ? `(${analytics.pendingCount})` : ''}
          </button>
        </div>
      </div>

      {isSusp && (
        <div role="alert" data-testid="shop-suspended-banner" style={{ background: '#fdecec', border: '1.5px solid #e5a3a3', borderRadius: '12px', padding: '12px 14px', marginBottom: '14px', color: '#8a1f1f', fontSize: '13px', fontWeight: 600 }}>
          Your shop is suspended. Customer orders, payments, and public listings are paused until an admin unsuspends your store.
        </div>
      )}

      {/* Range filter */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['today', '7d', '30d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={range === r ? 'primary' : 'outline'}
              onClick={() => setRange(r)}
              data-testid={`analytics-range-${r}`}
            >
              {t(`shopDash.range_${r}`)}
            </button>
          ))}
        </div>
        <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders/history')}>
          {t('shopDash.billHistoryBtn')}
        </button>
      </div>

      {analytics && analytics.pendingCount > 0 && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate('/shopkeeper/orders')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') navigate('/shopkeeper/orders');
          }}
          style={{
            background: '#fff8e8',
            border: '1.5px solid #e7c97a',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <strong style={{ color: '#6b4d08', fontSize: '13px' }}>
            {t('shopDash.pendingBanner', { count: analytics.pendingCount })}
          </strong>
          <span style={{ color: '#1a492c', fontWeight: 700, fontSize: '12.5px' }}>{t('shopDash.reviewOrders')}</span>
        </div>
      )}

      <div className="metric-grid">
        <div className="metric">
          <Icon name="chart" />
          <p>{t('shopDash.kpiPaidSales')}</p>
          <h2>{analytics ? formatPaise(analytics.paidSalesPaise) : '—'}</h2>
          <small>{t('pos.metricPaidBills', { count: analytics?.billCount ?? 0 })}</small>
        </div>
        <div className="metric">
          <Icon name="bag" />
          <p>{t('shopDash.kpiAvgBill')}</p>
          <h2>{analytics ? formatPaise(analytics.avgBillPaise) : '—'}</h2>
          <small>{billCat === 'gst' ? t('pos.modeGst') : t('pos.modeLocal')}</small>
        </div>
        <div className="metric">
          <Icon name="spark" />
          <p>{t('pos.metricPendingCarts')}</p>
          <h2>{analytics ? String(analytics.pendingCount) : '—'}</h2>
          <small>{t('pos.metricPendingSub')}</small>
        </div>
        <div className="metric">
          <Icon name="shop" />
          <p>{t('pos.metricLowStock')}</p>
          <h2>{analytics ? String(analytics.lowStockCount) : '—'}</h2>
          <small>{t('pos.metricTotalSkus', { count: analytics?.totalSkus ?? 0 })}</small>
        </div>
      </div>

      {/* Revenue trend bar chart */}
      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginTop: '14px' }}>
        <strong style={{ display: 'block', fontSize: '14px', color: '#1a492c', marginBottom: '10px' }}>
          {t('shopDash.salesTrendTitle')}
        </strong>
        {loading && !analytics ? (
          <p style={{ fontSize: '12.5px', color: '#617257' }}>{t('common.loading')}</p>
        ) : !analytics || analytics.dailySeries.length === 0 ? (
          <p style={{ fontSize: '12.5px', color: '#617257' }}>{t('shopDash.noSalesInRange')}</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <svg
              viewBox={`0 0 ${Math.max(280, analytics.dailySeries.length * 24)} 110`}
              style={{ width: '100%', maxHeight: '140px', display: 'block' }}
              role="img"
              aria-label={t('shopDash.salesTrendTitle')}
            >
              {analytics.dailySeries.map((pt, idx) => {
                const barW = 14;
                const x = idx * 24 + 8;
                const h = Math.max(4, Math.round((pt.salesPaise / maxSales) * 72));
                const y = 84 - h;
                return (
                  <g key={pt.date}>
                    <rect x={x} y={y} width={barW} height={h} rx={3} fill={pt.salesPaise > 0 ? '#2f6d3f' : '#dce5cf'} />
                    <text x={x + barW / 2} y={100} textAnchor="middle" fontSize="7" fill="#5e6f56">
                      {pt.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Top items */}
      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginTop: '14px' }}>
        <strong style={{ display: 'block', fontSize: '14px', color: '#1a492c', marginBottom: '10px' }}>
          {t('shopDash.topItemsTitle')}
        </strong>
        {!analytics || analytics.topItems.length === 0 ? (
          <p style={{ fontSize: '12.5px', color: '#617257', margin: 0 }}>{t('shopDash.noTopItems')}</p>
        ) : (
          <div style={{ display: 'grid', gap: '8px' }}>
            {analytics.topItems.map((it) => (
              <div
                key={it.nameSnapshot}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px', borderBottom: '1px solid #eef3e8', paddingBottom: '6px' }}
              >
                <span style={{ color: '#213522', fontWeight: 600 }}>{it.nameSnapshot}</span>
                <span style={{ color: '#53654e' }}>
                  {it.qty}x · <strong>{formatPaise(it.revenuePaise)}</strong>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <ShopkeeperLiveControls />
    </div>
  );
}
