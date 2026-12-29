import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import {
  fetchWholesalerAnalyticsApi,
  fetchWholesalerDashboardApi,
  type WholesaleAnalyticsDto,
  type WholesalerDashboardDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';
import {
  Badge,
  Button,
  ButtonRow,
  Card,
  Chip,
  ErrorState,
  KpiCard,
  PageHeader,
  SkeletonCard,
  StatGrid,
} from '../../../ui';

type RangeKey = 'today' | '7d' | '30d' | '90d';

export function WholesalerDashboardPage() {
  const { realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>('7d');
  const [analytics, setAnalytics] = useState<WholesaleAnalyticsDto | null>(null);
  const [dash, setDash] = useState<WholesalerDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const loadData = useCallback(async () => {
    setErr('');
    try {
      const [a, d] = await Promise.all([
        fetchWholesalerAnalyticsApi(range),
        fetchWholesalerDashboardApi(),
      ]);
      setAnalytics(a);
      setDash(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load wholesale analytics');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void loadData();
  }, [loadData, realtimeTick]);

  useLiveResource(loadData, [realtimeTick, range, isAuthenticated]);

  const a = analytics;
  const acceptedWaiting = useMemo(
    () => (dash?.orders || []).filter((o) => o.wsState === 'accepted').length,
    [dash],
  );
  const dispatchedCount = useMemo(
    () => (dash?.orders || []).filter((o) => o.wsState === 'dispatched').length,
    [dash],
  );
  const lowOutStockCount = useMemo(
    () => (dash?.inventory || []).filter((i) => i.availableQty <= 5).length,
    [dash],
  );

  const topBuyers = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalPaise: number }>();
    for (const o of dash?.orders || []) {
      const name = o.buyerName || 'Walk-in Buyer';
      const cur = map.get(name) || { name, count: 0, totalPaise: 0 };
      cur.count += 1;
      cur.totalPaise += o.totalPaise;
      map.set(name, cur);
    }
    return Array.from(map.values())
      .sort((x, y) => y.totalPaise - x.totalPaise)
      .slice(0, 5);
  }, [dash]);

  const paidPlusUnpaid = (a?.paidPaise ?? 0) + (a?.unpaidPaise ?? 0);
  const paidPct = paidPlusUnpaid > 0 ? Math.round(((a?.paidPaise ?? 0) / paidPlusUnpaid) * 100) : 0;
  const maxDailyRev = Math.max(1, ...(a?.dailySeries || []).map((d) => d.revenuePaise));

  return (
    <div className="ui-stack ui-stack--md" data-testid="wholesaler-dashboard-page">
      <PageHeader
        title={dash?.shop.storeName || t('wsDash.analyticsHeading')}
        subtitle={dash?.shop.gstinCode ? `GSTIN ${dash.shop.gstinCode}` : 'Local B2B Distributor'}
        actions={
          <ButtonRow>
            <Button variant="secondary" onClick={() => navigate('/wholesaler/orders')}>
              {t('wsOrders.heading')} ({a?.pendingCount ?? 0})
            </Button>
            <Button variant="secondary" onClick={() => navigate('/wholesaler/orders/history')}>
              {t('wsOrders.historyBtn')}
            </Button>
          </ButtonRow>
        }
      />

      <div className="ui-row-wrap" data-testid="ws-analytics-ranges">
        {(['today', '7d', '30d', '90d'] as RangeKey[]).map((r) => (
          <Chip
            key={r}
            active={range === r}
            testId={`ws-range-${r}`}
            onClick={() => setRange(r)}
          >
            {r.toUpperCase()}
          </Chip>
        ))}
      </div>

      {loading && !a ? (
        <div className="ui-stack ui-stack--sm">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : err && !a ? (
        <ErrorState message={err} onRetry={() => void loadData()} />
      ) : (
        <>
          <StatGrid>
            <KpiCard label={t('wsDash.revenue')} value={formatRupees((a?.revenuePaise ?? 0) / 100)} />
            <KpiCard label={t('wsDash.ordersCount')} value={a?.ordersCount ?? 0} />
            <KpiCard label={t('wsDash.aov')} value={formatRupees((a?.aovPaise ?? 0) / 100)} />
            <KpiCard label={t('wsDash.activeBuyers')} value={a?.activeBuyersCount ?? 0} />
            <KpiCard label={t('wsDash.acceptedWaiting')} value={acceptedWaiting} />
            <KpiCard label={t('wsDash.dispatched')} value={dispatchedCount} />
            <KpiCard label={t('wsDash.lowOutStock')} value={lowOutStockCount} />
          </StatGrid>

          <Card>
            <div className="ui-stack ui-stack--sm">
              <div className="ui-row-between">
                <strong>{t('wsDash.paidVsUnpaid')}</strong>
                <span className="ui-text-muted">{paidPct}% collected</span>
              </div>
              <div className="ui-bar-track" role="img" aria-label={t('wsDash.paidVsUnpaid')}>
                <div className="ui-bar-fill-primary" style={{ width: `${paidPct}%` }} />
                <div className="ui-bar-fill-warn" style={{ width: `${Math.max(0, 100 - paidPct)}%` }} />
              </div>
              <div className="ui-row-between">
                <span>Paid: <strong>{formatRupees((a?.paidPaise ?? 0) / 100)}</strong></span>
                <span>Unpaid: <strong>{formatRupees((a?.unpaidPaise ?? 0) / 100)}</strong></span>
              </div>
            </div>
          </Card>

          <Card>
            <div className="ui-stack ui-stack--sm">
              <strong>{t('wsDash.dailyOrdersChart')}</strong>
              {!a || a.dailySeries.length === 0 ? (
                <p className="ui-text-muted">{t('wsDash.noOrdersYet')}</p>
              ) : (
                <svg
                  viewBox="0 0 320 110"
                  role="img"
                  aria-label={t('wsDash.dailyOrdersChart')}
                  style={{ width: '100%', height: '110px', display: 'block' }}
                >
                  {a.dailySeries.slice(-7).map((pt, idx, arr) => {
                    const colW = Math.floor(300 / Math.max(1, arr.length));
                    const barW = Math.max(14, colW - 10);
                    const h = Math.max(6, Math.round((pt.revenuePaise / maxDailyRev) * 70));
                    const x = 10 + idx * colW;
                    const y = 82 - h;
                    return (
                      <g key={pt.date}>
                        <rect x={x} y={y} width={barW} height={h} rx={4} fill="#1f5c3a" />
                        <text x={x + barW / 2} y={102} textAnchor="middle" fontSize="9" fill="#4f6255">
                          {pt.date.slice(5)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </Card>

          <Card>
            <div className="ui-stack ui-stack--sm">
              <strong>{t('wsDash.fulfillmentSplit')}</strong>
              <div className="ui-row-wrap">
                <Badge tone="neutral">Delivery: {a?.fulfillmentSplit.delivery ?? 0}</Badge>
                <Badge tone="neutral">Pickup: {a?.fulfillmentSplit.pickup ?? 0}</Badge>
                <Badge tone="info">Counter: {a?.fulfillmentSplit.counter ?? 0}</Badge>
                <Badge tone="warning">Memo: {a?.fulfillmentSplit.raw ?? 0}</Badge>
              </div>
            </div>
          </Card>

          <Card>
            <div className="ui-stack ui-stack--sm">
              <strong>{t('wsDash.topProducts')}</strong>
              {!a || a.topProducts.length === 0 ? (
                <p className="ui-text-muted">{t('wsDash.noOrdersYet')}</p>
              ) : (
                <div className="ui-stack ui-stack--xs">
                  {a.topProducts.map((p) => (
                    <div key={p.title} className="ui-row-between">
                      <span><strong>{p.title}</strong> · {p.qty} units</span>
                      <strong>{formatRupees(p.revenuePaise / 100)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="ui-stack ui-stack--sm">
              <strong>{t('wsDash.topBuyers')}</strong>
              {topBuyers.length === 0 ? (
                <p className="ui-text-muted">{t('wsDash.noOrdersYet')}</p>
              ) : (
                <div className="ui-stack ui-stack--xs">
                  {topBuyers.map((b) => (
                    <div key={b.name} className="ui-row-between">
                      <div className="ui-row-wrap">
                        <strong>{b.name}</strong>
                        <Badge tone={b.count > 1 ? 'success' : 'neutral'}>
                          {b.count > 1 ? t('wsDash.repeatBuyer') : t('wsDash.newBuyer')} ({b.count})
                        </Badge>
                      </div>
                      <strong>{formatRupees(b.totalPaise / 100)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
