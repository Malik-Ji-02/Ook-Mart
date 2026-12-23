import { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  fetchWholesalerDashboardApi,
  markWholesalerOrderPaidApi,
  transitionWholesalerOrderApi,
  updateWholesalerSettingsApi,
  type WholesalerDashboardDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { RoleMapView } from '../../../shared/RoleMapView';
import { SectionHeading } from '../../../shared/SectionHeading';

export function WholesalerDashboardPage() {
  const { authName, setModal, notify, realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [data, setData] = useState<WholesalerDashboardDto | null>(null);
  const [priceInclTax, setPriceInclTax] = useState(false);
  const [minOrderRupees, setMinOrderRupees] = useState('0');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await fetchWholesalerDashboardApi();
      setData(res);
      setPriceInclTax(res.shop.wsPriceInclTax);
      setMinOrderRupees(String(Math.round(res.shop.minOrderPaise / 100)));
    } catch {
      // keep existing view
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void load();
  }, [load, realtimeTick]);

  async function runAction(id: string, fn: () => Promise<unknown>, okMsg: string) {
    setBusyId(id);
    try {
      await fn();
      notify(okMsg);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  const metrics: Array<[string, string, string]> = [
    [t('ws.metricRevenue'), formatPaise(data?.metrics.revenuePaise ?? 0), `${data?.metrics.totalOrders ?? 0} total orders`],
    [t('ws.metricOpenOrders'), String(data?.metrics.pendingCount ?? 0), data?.shop.wsPriceInclTax ? 'Prices incl. GST' : 'Prices excl. GST'],
    [t('ws.metricLowStock'), String(data?.metrics.lowStockCount ?? 0), `Min order ${formatPaise(data?.shop.minOrderPaise ?? 0)}`],
    [t('ws.metricSkus'), String(data?.metrics.totalSkus ?? 0), data?.shop.gstinCode || 'GSTIN on file'],
  ];

  return (
    <div data-testid="wholesaler-dashboard-root">
      <div className="page-heading">
        <div>
          <div className="eyebrow">OOK MART B2B WHOLESALE</div>
          <h1>{t('ws.dashTitle')}</h1>
          <p>
            Welcome back, {authName || 'Wholesale Partner'} · {data?.shop.storeName || 'Wholesale Hub'} ({data?.shop.addrLine || 'Panipat'})
          </p>
        </div>
        <button className="primary" onClick={() => setModal('Add product')}>
          Add bulk SKU <Icon name="plus" size={17} />
        </button>
      </div>

      <div className="metric-grid">
        {metrics.map(([a, b, c]) => (
          <div className="metric" key={a}>
            <Icon name="chart" />
            <p>{a}</p>
            <h2>{b}</h2>
            <small>{c}</small>
          </div>
        ))}
      </div>

      <div
        style={{
          background: '#f7faf3',
          border: '1px solid #d5e2c8',
          borderRadius: '12px',
          padding: '14px',
          marginBottom: '18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 600, color: '#1b472d' }}>
            <input
              type="checkbox"
              checked={priceInclTax}
              onChange={(e) => setPriceInclTax(e.target.checked)}
            />
            <span>{t('ws.priceInclLabel')}</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#475c43' }}>
              Min Order (₹):
              <input
                type="number"
                min={0}
                value={minOrderRupees}
                onChange={(e) => setMinOrderRupees(e.target.value)}
                style={{ width: '80px', marginLeft: '6px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #c5d1ba' }}
              />
            </label>
            <button
              type="button"
              className="primary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              disabled={busyId === 'settings'}
              onClick={() => {
                void runAction(
                  'settings',
                  () => updateWholesalerSettingsApi({
                    wsPriceInclTax: priceInclTax,
                    minOrderPaise: Math.max(0, Math.round((Number(minOrderRupees) || 0) * 100)),
                  }),
                  'Wholesale tax & order settings saved.',
                );
              }}
            >
              Save Settings
            </button>
          </div>
        </div>
        <small style={{ color: '#64755d', fontSize: '11px' }}>{t('ws.caReviewNotice')}</small>
      </div>

      <SectionHeading title="Incoming B2B Wholesale Orders" sub="Stock decrements conditionally on acceptance; delivery & settlement happen outside app in v1" />
      {(data?.orders.length ?? 0) === 0 ? (
        <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '16px', fontSize: '13px', color: '#607358' }}>
          No B2B wholesale orders received yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
          {data!.orders.map((ord) => (
            <div
              key={ord.id}
              data-testid={`ws-incoming-order-${ord.id}`}
              style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '12px', padding: '14px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                <div>
                  <strong style={{ fontSize: '14px', color: '#174026' }}>
                    {ord.orderNo} {ord.invNo ? `· Inv ${ord.invNo}` : ''} · {ord.buyerName || 'Retail Store'}
                  </strong>
                  <div style={{ fontSize: '11.5px', color: '#5c6f58' }}>
                    Buyer GSTIN: <strong>{ord.buyerGstin || 'None'}</strong> · Taxable {formatPaise(ord.taxablePaise)} + GST {formatPaise(ord.gstPaise)} = <strong>{formatPaise(ord.totalPaise)}</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <span style={{ background: '#edf5e8', color: '#1c4a2e', padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
                    {ord.wsState}
                  </span>
                  <span style={{ background: ord.payState === 'paid' ? '#e1f2e0' : '#fff3dc', color: ord.payState === 'paid' ? '#1d5e31' : '#8f5d11', padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
                    {ord.payState}
                  </span>
                </div>
              </div>

              <div style={{ fontSize: '11.5px', color: '#455941', marginBottom: '8px' }}>
                {ord.lines.map((l) => `${l.itemTitle} × ${l.qty} (${l.priceInclTax ? 'incl' : 'excl'} ${l.gstBps / 100}% GST)`).join(' · ')}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {ord.wsState === 'submitted' && (
                  <>
                    <button type="button" className="primary" disabled={busyId === ord.id} onClick={() => { void runAction(ord.id, () => transitionWholesalerOrderApi(ord.id, 'accept'), 'Order accepted & B2B invoice assigned.'); }}>
                      {t('ws.acceptBtn')}
                    </button>
                    <button type="button" className="outline" disabled={busyId === ord.id} onClick={() => {
                      const reason = window.prompt('Enter rejection reason:', 'Bulk pack currently unavailable');
                      if (reason && reason.trim().length >= 3) {
                        void runAction(ord.id, () => transitionWholesalerOrderApi(ord.id, 'reject', reason.trim()), 'Wholesale order rejected.');
                      }
                    }}>
                      {t('ws.rejectBtn')}
                    </button>
                  </>
                )}
                {ord.wsState === 'accepted' && (
                  <button type="button" className="primary" disabled={busyId === ord.id} onClick={() => { void runAction(ord.id, () => transitionWholesalerOrderApi(ord.id, 'dispatch'), 'Order marked dispatched.'); }}>
                    {t('ws.dispatchBtn')}
                  </button>
                )}
                {ord.wsState === 'dispatched' && (
                  <button type="button" className="primary" disabled={busyId === ord.id} onClick={() => { void runAction(ord.id, () => transitionWholesalerOrderApi(ord.id, 'deliver'), 'Order marked delivered.'); }}>
                    {t('ws.deliverBtn')}
                  </button>
                )}
                {['accepted', 'dispatched', 'delivered'].includes(ord.wsState) && ord.payState === 'unpaid' && (
                  <button type="button" className="outline" disabled={busyId === ord.id} onClick={() => { void runAction(ord.id, () => markWholesalerOrderPaidApi(ord.id), 'Marked offline B2B payment received.'); }}>
                    {t('ws.markPaidBtn')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionHeading title="Wholesale Bulk Catalogue" sub="Live bulk SKUs stocked for approved retail shopkeepers" />
      <div className="data-table">
        <div className="table-row table-head">
          <span>Bulk SKU</span>
          <span>Pack / HSN / GST</span>
          <span>Stock</span>
          <span>Wholesale Rate</span>
        </div>
        {(data?.inventory ?? []).map((item) => (
          <div className="table-row" key={item.id}>
            <span>
              <strong>{item.itemName}</strong>
              <small>{item.brandName}</small>
            </span>
            <span>{item.packLabel} · HSN {item.hsnCode || '—'} · {item.gstBps / 100}%</span>
            <span style={{ color: item.isLowStock ? '#a63428' : '#1b472d', fontWeight: 700 }}>
              {item.availableQty} {item.isLowStock ? '(Low)' : ''}
            </span>
            <span><strong>{formatPaise(item.unitPaise)}</strong></span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: '20px' }}>
        <RoleMapView height={260} />
      </div>
    </div>
  );
}
