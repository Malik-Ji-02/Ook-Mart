import { useCallback, useEffect, useState } from 'react';
import {
  addWholesaleOrderToStockApi,
  cancelBuyerWholesaleOrderApi,
  createWholesaleOrderApi,
  fetchApprovedWholesalersApi,
  fetchBuyerWholesaleOrdersApi,
  fetchWholesalerCatalogueApi,
  type ApprovedWholesalerDto,
  type WholesaleCatalogueItemDto,
  type WholesaleOrderDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  shopGstin?: string | null;
  realtimeTick: number;
  notify: (msg: string) => void;
  onInventoryUpdated: () => void;
  prefill?: { wsShopId: string; invItemId: string; qty: number } | null;
}

export function ShopkeeperWholesalePanel({ shopGstin, realtimeTick, notify, onInventoryUpdated, prefill }: Props) {
  const { t, formatPaise } = useI18n();
  const [wholesalers, setWholesalers] = useState<ApprovedWholesalerDto[]>([]);
  const [selectedWsId, setSelectedWsId] = useState<string>('');
  const [searchQ, setSearchQ] = useState('');
  const [catalogue, setCatalogue] = useState<WholesaleCatalogueItemDto[]>([]);
  const [cartQty, setCartQty] = useState<Record<string, number>>({});
  const [buyerGstin, setBuyerGstin] = useState(shopGstin || '');
  const [orders, setOrders] = useState<WholesaleOrderDto[]>([]);
  const [busy, setBusy] = useState(false);

  const loadBase = useCallback(async () => {
    try {
      const [wsRes, ordRes] = await Promise.all([
        fetchApprovedWholesalersApi(),
        fetchBuyerWholesaleOrdersApi(),
      ]);
      setWholesalers(wsRes.wholesalers || []);
      setOrders(ordRes.orders || []);
      if (!selectedWsId && wsRes.wholesalers?.length > 0) {
        setSelectedWsId(wsRes.wholesalers[0].id);
      }
    } catch {
      // pending or unapproved retail shop cannot browse wholesale
    }
  }, [selectedWsId]);

  useEffect(() => {
    void loadBase();
  }, [loadBase, realtimeTick]);

  useEffect(() => {
    if (!prefill) return;
    setSelectedWsId(prefill.wsShopId);
    setCartQty((prev) => ({
      ...prev,
      [prefill.invItemId]: Math.max(prev[prefill.invItemId] ?? 0, prefill.qty),
    }));
  }, [prefill]);

  useEffect(() => {
    if (!selectedWsId) return;
    fetchWholesalerCatalogueApi(selectedWsId, searchQ)
      .then((res) => setCatalogue(res.items || []))
      .catch(() => setCatalogue([]));
  }, [selectedWsId, searchQ, realtimeTick]);

  const activeWs = wholesalers.find((w) => w.id === selectedWsId) || null;
  const cartEntries = catalogue.filter((it) => (cartQty[it.invItemId] ?? 0) > 0);
  const estCartTotal = cartEntries.reduce((acc, it) => {
    const base = it.unitPaise * (cartQty[it.invItemId] ?? 0);
    if (it.priceInclTax || it.gstBps <= 0) return acc + base;
    return acc + base + Math.round((base * it.gstBps) / 10000);
  }, 0);

  async function submitOrder() {
    if (!activeWs || cartEntries.length === 0) return;
    setBusy(true);
    try {
      await createWholesaleOrderApi({
        wsShopId: activeWs.id,
        buyerGstin: buyerGstin.trim() || null,
        items: cartEntries.map((c) => ({ invItemId: c.invItemId, qty: cartQty[c.invItemId] })),
      });
      setCartQty({});
      notify('Wholesale B2B order submitted cleanly!');
      await loadBase();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to submit wholesale order.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} data-testid="shopkeeper-wholesale-panel">
      <div>
        <h3 style={{ margin: 0, fontSize: '16px', color: '#174026' }}>{t('ws.buyerTitle')}</h3>
        <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#61745c' }}>{t('ws.buyerSub')}</p>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {wholesalers.map((ws) => (
          <button
            key={ws.id}
            type="button"
            className={ws.id === selectedWsId ? 'primary' : 'outline'}
            style={{ padding: '7px 12px', fontSize: '12px' }}
            onClick={() => {
              setSelectedWsId(ws.id);
              setCartQty({});
            }}
          >
            {ws.storeName} · {ws.distKm}km ({ws.activeSkuCount} SKUs)
          </button>
        ))}
      </div>

      {activeWs && (
        <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '12px', padding: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <input
              type="text"
              placeholder="Search wholesaler bulk catalogue..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              style={{ flex: '1 1 220px', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5c0', fontSize: '12px' }}
            />
            <span style={{ fontSize: '11.5px', color: '#4d6249', alignSelf: 'center' }}>
              {activeWs.wsPriceInclTax ? 'Rates include GST' : 'Rates exclude GST (added on invoice)'} · Min {formatPaise(activeWs.minOrderPaise)}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
            {catalogue.map((item) => {
              const q = cartQty[item.invItemId] ?? 0;
              return (
                <div
                  key={item.invItemId}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #eef2e8', paddingBottom: '6px', gap: '8px' }}
                >
                  <div>
                    <strong style={{ fontSize: '12.5px', color: '#1b472d' }}>{item.itemName}</strong>
                    <div style={{ fontSize: '11px', color: '#6b7e65' }}>
                      {item.brandName} ({item.packLabel}) · {formatPaise(item.unitPaise)} {item.priceInclTax ? 'incl' : '+'} {item.gstBps / 100}% GST · Stock {item.availableQty}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="outline"
                      style={{ padding: '2px 8px' }}
                      onClick={() => setCartQty((prev) => ({ ...prev, [item.invItemId]: Math.max(0, (prev[item.invItemId] ?? 0) - 1) }))}
                    >
                      −
                    </button>
                    <strong style={{ minWidth: '20px', textAlign: 'center', fontSize: '12px' }}>{q}</strong>
                    <button
                      type="button"
                      className="outline"
                      style={{ padding: '2px 8px' }}
                      disabled={q >= item.availableQty}
                      onClick={() => setCartQty((prev) => ({ ...prev, [item.invItemId]: (prev[item.invItemId] ?? 0) + 1 }))}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="outline"
                      style={{ padding: '2px 7px', fontSize: '11px' }}
                      disabled={q + 10 > item.availableQty}
                      onClick={() => setCartQty((prev) => ({ ...prev, [item.invItemId]: Math.min(item.availableQty, (prev[item.invItemId] ?? 0) + 10) }))}
                    >
                      +10
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {cartEntries.length > 0 && (
            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #d5e0ca', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
              <input
                type="text"
                placeholder={t('ws.buyerGstinLabel')}
                value={buyerGstin}
                onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
                style={{ flex: '1 1 210px', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5c0', fontSize: '12px' }}
              />
              <strong style={{ fontSize: '13px', color: '#174026' }}>Est. Total: {formatPaise(estCartTotal)}</strong>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => { void submitOrder(); }}
              >
                {t('ws.submitOrderBtn')}
              </button>
            </div>
          )}
        </div>
      )}

      <div>
        <h4 style={{ margin: '4px 0 8px', fontSize: '14px', color: '#174026' }}>{t('ws.buyerOrdersTitle')}</h4>
        {orders.length === 0 ? (
          <div style={{ fontSize: '12.5px', color: '#68775e' }}>No wholesale orders placed yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {orders.map((o) => (
              <div
                key={o.id}
                data-testid={`buyer-ws-order-${o.id}`}
                style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '10px', padding: '12px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <strong style={{ fontSize: '13px', color: '#174026' }}>
                    {o.orderNo} {o.invNo ? `· Inv ${o.invNo}` : ''} · {o.wsName || 'Wholesaler'}
                  </strong>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: '#edf5e8', color: '#1c4a2e' }}>
                    {o.wsState}
                  </span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#5b6f58', marginTop: '3px' }}>
                  {o.lines.map((l) => `${l.itemTitle} × ${l.qty}`).join(', ')} · Total {formatPaise(o.totalPaise)} (GST {formatPaise(o.gstPaise)})
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                  {o.wsState === 'submitted' && (
                    <button
                      type="button"
                      className="outline"
                      style={{ fontSize: '11px', padding: '4px 10px' }}
                      onClick={() => {
                        void cancelBuyerWholesaleOrderApi(o.id).then(() => {
                          notify('Wholesale order cancelled.');
                          void loadBase();
                        });
                      }}
                    >
                      Cancel Order
                    </button>
                  )}
                  {o.wsState === 'delivered' && !o.stockAdded && (
                    <button
                      type="button"
                      className="primary"
                      style={{ fontSize: '11.5px', padding: '5px 12px' }}
                      onClick={() => {
                        void addWholesaleOrderToStockApi(o.id).then((res) => {
                          notify(res.alreadyAdded ? 'Already added to stock.' : `Added ${res.itemsUpdated} restocked SKU(s) to retail inventory!`);
                          onInventoryUpdated();
                          void loadBase();
                        });
                      }}
                    >
                      {t('ws.addToStockBtn')}
                    </button>
                  )}
                  {o.stockAdded && (
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#1f6a3b' }}>✓ {t('ws.addedBadge')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
