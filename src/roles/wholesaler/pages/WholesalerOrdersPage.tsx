import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import { fetchWholesalerDashboardApi, type WholesaleOrderDto } from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';

type OrderTab = 'incoming' | 'accepted' | 'dispatched' | 'delivered' | 'closed';

export function WholesalerOrdersPage() {
  const { realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState<OrderTab>('incoming');
  const [orders, setOrders] = useState<Array<WholesaleOrderDto & { fulfillMode?: string; orderKind?: string }>>([]);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetchWholesalerDashboardApi();
      setOrders(res.orders || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, realtimeTick]);

  useLiveResource(loadOrders, [realtimeTick, isAuthenticated]);

  const counts = {
    incoming: orders.filter((o) => o.wsState === 'submitted').length,
    accepted: orders.filter((o) => o.wsState === 'accepted').length,
    dispatched: orders.filter((o) => o.wsState === 'dispatched').length,
    delivered: orders.filter((o) => o.wsState === 'delivered').length,
    closed: orders.filter((o) => o.wsState === 'cancelled' || o.wsState === 'rejected').length,
  };

  const filtered = orders.filter((o) => {
    if (tab === 'incoming') return o.wsState === 'submitted';
    if (tab === 'accepted') return o.wsState === 'accepted';
    if (tab === 'dispatched') return o.wsState === 'dispatched';
    if (tab === 'delivered') return o.wsState === 'delivered';
    return o.wsState === 'cancelled' || o.wsState === 'rejected';
  });

  const buyerStatsMap = new Map<string, { orders: number; unpaidPaise: number }>();
  for (const o of orders) {
    if (o.wsState === 'cancelled' || o.wsState === 'rejected') continue;
    const prev = buyerStatsMap.get(o.buyerShopId) || { orders: 0, unpaidPaise: 0 };
    prev.orders += 1;
    if (o.payState !== 'paid') prev.unpaidPaise += o.totalPaise;
    buyerStatsMap.set(o.buyerShopId, prev);
  }

  return (
    <div data-testid="wholesaler-orders-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE ORDERS</div>
          <h1>{t('wsOrders.heading')}</h1>
        </div>
        <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders/history')} data-testid="ws-history-nav-btn">
          {t('wsOrders.historyBtn')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        {(
          [
            ['incoming', `${t('wsOrders.incoming')} (${counts.incoming})`],
            ['accepted', `${t('wsOrders.accepted')} (${counts.accepted})`],
            ['dispatched', `${t('wsOrders.dispatched')} (${counts.dispatched})`],
            ['delivered', `${t('wsOrders.delivered')} (${counts.delivered})`],
            ['closed', `${t('wsOrders.closed')} (${counts.closed})`],
          ] as Array<[OrderTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'primary' : 'outline'}
            data-testid={`ws-orders-tab-${key}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ color: '#64748b' }}>{t('wsDash.noOrdersYet')}</div>
      ) : (
        <div className="stack" style={{ gap: '10px' }}>
          {filtered.map((o) => {
            const bStats = buyerStatsMap.get(o.buyerShopId) || { orders: 1, unpaidPaise: 0 };
            return (
              <div
                key={o.id}
                className="card"
                data-testid={`ws-order-card-${o.id}`}
                style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
                onClick={() => navigate(`/wholesaler/orders/${encodeURIComponent(o.id)}`)}
              >
                <div>
                  <strong>{o.invNo || o.orderNo}</strong> · {o.buyerName || o.buyerShopId.slice(0, 8)}
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                    {t('wsOrders.buyerStats', {
                      orders: bStats.orders,
                      unpaid: formatRupees(bStats.unpaidPaise / 100),
                    })}
                    {' · '}
                    {o.orderKind || 'online'} / {o.fulfillMode || 'delivery'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatRupees(o.totalPaise / 100)}</strong>
                  <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
                    <span className="pill">{o.wsState}</span>
                    <span className="pill">{o.payState}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
