import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import { fetchShopMeApi } from '../../../data/shopDatabase';
import {
  cancelBuyerWholesaleOrderApi,
  createWholesaleOrderApi,
  fetchApprovedWholesalersApi,
  fetchBuyerWholesaleOrdersApi,
  fetchWholesalerCatalogueApi,
  type ApprovedWholesalerDto,
  type WholesaleOrderDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';

type BuyTab = 'browse' | 'cart' | 'purchases';

interface CatRow {
  invItemId: string;
  itemName: string;
  brandName: string;
  packLabel: string;
  unitPaise: number;
  availableQty: number;
  gstBps: number;
  sellingUnit?: string;
  retailUnitsPerUnit?: number;
  minOrderQty?: number;
}

export function ShopkeeperBuyGoodsPage() {
  const { notify, realtimeTick, isAuthenticated } = useAppContext();
  const { t, formatPaise } = useI18n();
  const navigate = useNavigate();

  const [tab, setTab] = useState<BuyTab>('browse');
  const [wholesalers, setWholesalers] = useState<ApprovedWholesalerDto[]>([]);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [catalogue, setCatalogue] = useState<CatRow[]>([]);
  const [cartsByWs, setCartsByWs] = useState<Record<string, Record<string, number>>>({});
  const [purchases, setPurchases] = useState<Array<WholesaleOrderDto & { orderKind?: string }>>([]);
  const [shopGstin, setShopGstin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const [me, wsRes, ordRes] = await Promise.all([
        fetchShopMeApi(),
        fetchApprovedWholesalersApi(),
        fetchBuyerWholesaleOrdersApi(),
      ]);
      setShopGstin(me.shop?.gstinCode ?? null);
      const list = [...(wsRes.wholesalers || [])].sort((a, b) => a.distKm - b.distKm);
      setWholesalers(list);
      if (list.length > 0 && !selectedWsId) setSelectedWsId(list[0].id);
      setPurchases(ordRes.orders || []);
    } catch {
      // ignore
    }
  }, [selectedWsId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, realtimeTick]);

  useLiveResource(loadOverview, [realtimeTick, isAuthenticated]);

  useEffect(() => {
    if (!selectedWsId) return;
    fetchWholesalerCatalogueApi(selectedWsId)
      .then((res) => setCatalogue(res.items || []))
      .catch(() => setCatalogue([]));
  }, [selectedWsId, realtimeTick]);

  const setCartQty = (wsId: string, invItemId: string, qty: number) => {
    setCartsByWs((prev) => ({
      ...prev,
      [wsId]: { ...(prev[wsId] || {}), [invItemId]: Math.max(0, qty) },
    }));
  };

  const activeCartIds = Object.keys(cartsByWs).filter((wsId) =>
    Object.values(cartsByWs[wsId] || {}).some((q) => q > 0),
  );

  const submitWsCart = async (wsId: string) => {
    const items = Object.entries(cartsByWs[wsId] || {})
      .filter(([, q]) => q > 0)
      .map(([invItemId, qty]) => ({ invItemId, qty }));
    if (items.length === 0) return;
    setBusy(true);
    try {
      await createWholesaleOrderApi({ wsShopId: wsId, buyerGstin: shopGstin, items });
      notify('Wholesale order placed.');
      setCartsByWs((prev) => ({ ...prev, [wsId]: {} }));
      setTab('purchases');
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to place wholesale order');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="shopkeeper-buy-goods-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('buyGoods.eyebrow')}</div>
          <h1>{t('buyGoods.heading')}</h1>
        </div>
        <button type="button" className="outline" onClick={() => navigate('/shopkeeper/catalogue')}>
          ← {t('nav.catalogue')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <button type="button" className={tab === 'browse' ? 'primary' : 'outline'} onClick={() => setTab('browse')} data-testid="buy-goods-tab-browse">
          {t('buyGoods.browseTab')} ({wholesalers.length})
        </button>
        <button type="button" className={tab === 'cart' ? 'primary' : 'outline'} onClick={() => setTab('cart')} data-testid="buy-goods-tab-cart">
          {t('buyGoods.cartTab')} ({activeCartIds.length})
        </button>
        <button type="button" className={tab === 'purchases' ? 'primary' : 'outline'} onClick={() => setTab('purchases')} data-testid="buy-goods-tab-purchases">
          {t('buyGoods.purchasesTab')} ({purchases.length})
        </button>
      </div>

      {tab === 'browse' && (
        <div className="stack" style={{ gap: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {wholesalers.map((w) => (
              <button
                key={w.id}
                type="button"
                className={selectedWsId === w.id ? 'primary' : 'outline'}
                onClick={() => setSelectedWsId(w.id)}
              >
                {w.storeName} ({w.distKm.toFixed(1)} km)
              </button>
            ))}
          </div>
          <div className="products">
            {catalogue.map((item) => {
              const curQty = cartsByWs[selectedWsId]?.[item.invItemId] ?? 0;
              return (
                <article className="product" key={item.invItemId}>
                  <small>{item.brandName}</small>
                  <h3>{item.itemName}</h3>
                  <p>{item.packLabel} · {item.sellingUnit || 'pack'} ({item.retailUnitsPerUnit ?? 1} units)</p>
                  <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>
                    Min qty: {item.minOrderQty ?? 1} · Stock: {item.availableQty}
                  </div>
                  <div className="product-bottom">
                    <strong>{formatPaise(item.unitPaise)}</strong>
                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                      <button type="button" className="outline" onClick={() => setCartQty(selectedWsId, item.invItemId, curQty - 1)}>-</button>
                      <span>{curQty}</span>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => setCartQty(selectedWsId, item.invItemId, Math.max(item.minOrderQty ?? 1, curQty + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'cart' && (
        <div className="stack" style={{ gap: '12px' }}>
          {activeCartIds.length === 0 ? (
            <div className="card" style={{ color: '#64748b' }}>No wholesale items in cart yet.</div>
          ) : (
            activeCartIds.map((wsId) => {
              const ws = wholesalers.find((w) => w.id === wsId);
              const lines = Object.entries(cartsByWs[wsId] || {}).filter(([, q]) => q > 0);
              return (
                <div className="card" key={wsId}>
                  <strong>{ws?.storeName || wsId}</strong>
                  <div style={{ fontSize: '13px', color: '#64748b', margin: '6px 0' }}>
                    {lines.length} SKU line(s) · Min order: {formatPaise(ws?.minOrderPaise ?? 0)}
                  </div>
                  <button type="button" className="primary" disabled={busy} onClick={() => void submitWsCart(wsId)}>
                    Submit Order to {ws?.storeName}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'purchases' && (
        <div className="stack" style={{ gap: '10px' }} data-testid="buy-goods-purchases-list">
          {purchases.map((o) => (
            <div className="card" key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <strong>{o.invNo || o.orderNo}</strong> · {o.wsName}
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  {o.orderKind || 'online'} · {o.wsState} · {o.payState}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <strong>{formatPaise(o.totalPaise)}</strong>
                {o.wsState === 'delivered' && o.stockAdded && (
                  <span className="pill" style={{ background: '#dcfce7', color: '#166534' }} data-testid={`auto-stocked-badge-${o.id}`}>
                    {t('buyGoods.autoStocked')}
                  </span>
                )}
                {o.wsState === 'submitted' && (
                  <button
                    type="button"
                    className="outline"
                    onClick={async () => {
                      await cancelBuyerWholesaleOrderApi(o.id);
                      await loadOverview();
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
