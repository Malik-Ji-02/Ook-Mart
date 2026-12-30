import { useEffect, useState } from 'react';
import { getShoppingPreferences } from '../../../data/customerPreferencesApi';
import { useAppContext } from '../../../app/AppContext';
import {
  createSmartCartDraftsApi,
  optimizeSmartCartApi,
  type SmartCartMode,
  type SmartCartOptimizationDto,
} from '../../../data/intelligenceApi';
import type { Product, Shop } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import HouseholdPlannerView from './HouseholdPlannerView';

interface Props {
  shops: Shop[];
  products: Product[];
  onSelectShopAndCart: (shop: Shop | null, selectedProducts: { name: string; qty: number }[]) => void;
  notify: (msg: string) => void;
  onOpenQualityModal: (productName: string) => void;
  initialTab?: 'optimizer' | 'planner';
}

export default function SmartAiBasket({ onSelectShopAndCart, notify, onOpenQualityModal, initialTab = 'optimizer' }: Props) {
  const { go, userLocation, authUser } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [subTab, setSubTab] = useState<'optimizer' | 'planner'>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [mode, setMode] = useState<SmartCartMode>('balanced');
  const [fulfillMode, setFulfillMode] = useState<'delivery' | 'pickup'>('delivery');
  const [preferVerifiedQuality, setPreferVerifiedQuality] = useState(true);
  useEffect(() => {
    let alive = true;
    if (authUser?.id) getShoppingPreferences().then(p => {
      if (alive) { setMode(p.mode); setFulfillMode(p.fulfillment); setPreferVerifiedQuality(p.verifiedQuality); }
    }).catch(() => {});
    return () => { alive = false; };
  }, [authUser?.id]);
  const [listText, setListText] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState<SmartCartOptimizationDto | null>(null);

  const modes: Array<{ id: SmartCartMode; icon: string; label: string }> = [
    { id: 'cheapest', icon: '💸', label: t('smart.modeCheapest') },
    { id: 'nearest', icon: '📍', label: t('smart.modeNearest') },
    { id: 'balanced', icon: '⚖️', label: t('smart.modeBalanced') },
  ];

  async function handleOptimize() {
    const rawLines = listText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 25);
    if (rawLines.length === 0) {
      notify('Enter at least one grocery line item to optimize.');
      return;
    }
    setLoading(true);
    try {
      const res = await optimizeSmartCartApi({
        lat: userLocation?.lat,
        lng: userLocation?.lng,
        mode,
        preferVerifiedQuality,
        fulfillMode,
        lines: rawLines.map((rawText) => ({ rawText, qty: 1 })),
      });
      setResult(res);
      notify(`Optimized ${res.matchedCount} matched item(s) (${mode}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to optimize smart basket.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateCarts() {
    if (!result?.recommended || result.recommended.shops.length === 0) return;
    setCreating(true);
    try {
      await createSmartCartDraftsApi({
        fulfillMode: result.fulfillMode,
        carts: result.recommended.shops.map((s) => ({
          shopId: s.shopId,
          items: s.items.map((it) => ({ invItemId: it.invItemId, qty: it.qty })),
        })),
      });
      notify(`Created ${result.recommended.shops.length} shop draft cart(s) from live inventory.`);
      go('Cart');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create carts from optimizer plan.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
        <button
          type="button"
          className={subTab === 'optimizer' ? 'primary' : 'outline'}
          data-testid="smart-tab-optimizer"
          onClick={() => setSubTab('optimizer')}
        >
          {t('smart.tabOptimizer')}
        </button>
        <button
          type="button"
          className={subTab === 'planner' ? 'primary' : 'outline'}
          data-testid="smart-tab-planner"
          onClick={() => setSubTab('planner')}
        >
          {t('smart.tabPlanner')}
        </button>
      </div>

      {subTab === 'planner' ? (
        <HouseholdPlannerView
          onAddListToCart={(items) => onSelectShopAndCart(null, items)}
          onCompareWithAi={(items) => { setListText(items.join('\n')); setSubTab('optimizer'); }}
          notify={notify}
        />
      ) : (
        <div className="smart-ai-basket-view" data-testid="smart-cart-optimizer">
      <div className="page-heading">
        <div>
          <span className="eyebrow">DETERMINISTIC OPTIMIZER</span>
          <h1>{t('smart.title')}</h1>
          <p>{t('smart.sub')}</p>
        </div>
      </div>

      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce5cf',
          borderRadius: '14px',
          padding: '20px',
          marginBottom: '20px',
          boxShadow: '0 3px 14px rgba(36, 75, 45, 0.05)',
        }}
      >
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#275235', marginBottom: '6px' }}>
            {t('smart.inputLabel')}
          </label>
          <textarea
            rows={3}
            className="field"
            data-testid="smart-cart-input"
            style={{ margin: 0, padding: '10px 12px', fontSize: '12.5px', color: '#1c4a2e', width: '100%' }}
            value={listText}
            onChange={(e) => setListText(e.target.value)}
            placeholder="e.g. 5kg Aashirvaad Atta, Vita Full Cream Milk, Unmatched Mystery Item"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', marginBottom: '14px' }}>
          {modes.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`smart-mode-${m.id}`}
                onClick={() => setMode(m.id)}
                style={{
                  background: active ? '#edf5e6' : '#ffffff',
                  border: active ? '2px solid #4f8040' : '1px solid #e1e7d9',
                  borderRadius: '8px',
                  padding: '9px',
                  cursor: 'pointer',
                  fontWeight: active ? 800 : 600,
                  color: active ? '#1b4a2c' : '#495e46',
                  fontSize: '12px',
                }}
              >
                {m.icon} {m.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: '#42593e', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={preferVerifiedQuality}
                onChange={(e) => setPreferVerifiedQuality(e.target.checked)}
                style={{ accentColor: '#285e3c' }}
              />
              {t('smart.qualityPref')}
            </label>
            <select
              aria-label={t('receipt.fulfillmentLabel')}
              data-testid="smart-fulfill-select"
              value={fulfillMode}
              onChange={(e) => setFulfillMode(e.target.value as 'delivery' | 'pickup')}
              style={{ padding: '5px 8px', borderRadius: '6px', border: '1px solid #c7d4bd', fontSize: '11.5px' }}
            >
              <option value="delivery">{t('discover.modeDelivery')}</option>
              <option value="pickup">{t('discover.modeVisit')}</option>
            </select>
          </div>

          <button
            type="button"
            className="primary"
            data-testid="smart-optimize-btn"
            style={{ padding: '10px 20px', fontSize: '12.5px' }}
            disabled={loading}
            onClick={() => { void handleOptimize(); }}
          >
            {loading ? 'Optimizing…' : t('smart.optimizeBtn')}
          </button>
        </div>
      </div>

      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} data-testid="smart-cart-results">
          <div style={{ background: '#f6faf2', border: '1px solid #d4e2c7', borderRadius: '10px', padding: '10px 14px', fontSize: '11.5px', color: '#465e41' }}>
            <strong>Catalog quality note:</strong> {result.qualityCaveat}
          </div>

          {result.unmatchedQueries.length > 0 && (
            <div data-testid="smart-unmatched-box" style={{ background: '#fff7ee', border: '1px solid #f0cba8', borderRadius: '10px', padding: '12px' }}>
              <strong style={{ fontSize: '12.5px', color: '#8f4b10' }}>{t('smart.unmatchedTitle')}</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '12px', color: '#6b421e' }}>
                {result.unmatchedQueries.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          )}

          {result.recommended ? (
            <div style={{ background: '#ffffff', border: '2px solid #4c8241', borderRadius: '14px', padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#245c38', textTransform: 'uppercase' }}>
                    {result.recommended.shops.length}-Shop Split ({result.mode})
                  </span>
                  <h2 style={{ margin: '2px 0 0', fontSize: '20px', color: '#174026' }}>
                    {formatPaise(result.recommended.totalPaise)}
                    {result.recommended.savingsVsSingleBestPaise > 0 && (
                      <span style={{ marginLeft: '10px', fontSize: '12px', color: '#1d6b38', fontWeight: 700 }}>
                        Saves {formatPaise(result.recommended.savingsVsSingleBestPaise)} vs single shop
                      </span>
                    )}
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#53684d' }}>{result.recommended.explanation}</p>
                </div>

                <button
                  type="button"
                  className="primary"
                  data-testid="smart-create-carts-btn"
                  disabled={creating}
                  onClick={() => { void handleCreateCarts(); }}
                >
                  {creating ? 'Creating…' : t('smart.createCartsBtn', { count: result.recommended.shops.length })}
                </button>
              </div>

              <div className="smart-ai-results-grid">
                {result.recommended.shops.map((shopSplit) => (
                  <div key={shopSplit.shopId} style={{ background: '#f9fbf6', border: '1px solid #dbe4cf', borderRadius: '12px', padding: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <div>
                        <strong style={{ fontSize: '14px', color: '#174026' }}>{shopSplit.storeName}</strong>
                        <div style={{ fontSize: '11px', color: '#6b7e64' }}>
                          {shopSplit.distKm} km · Delivery {shopSplit.deliveryFeePaise === 0 ? 'Free' : formatPaise(shopSplit.deliveryFeePaise)}
                        </div>
                      </div>
                      <strong style={{ fontSize: '15px', color: '#1c4d2f' }}>{formatPaise(shopSplit.totalPaise)}</strong>
                    </div>

                    {!shopSplit.meetsMinOrder && (
                      <div style={{ fontSize: '11px', color: '#9c3a25', marginBottom: '6px' }}>
                        Below shop minimum order ({formatPaise(shopSplit.minOrderPaise)}).
                      </div>
                    )}

                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {shopSplit.items.map((it) => (
                        <li key={it.invItemId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', borderTop: '1px solid #e7ede0', paddingTop: '6px' }}>
                          <span>
                            {it.itemName} ({it.packLabel}) × {it.qty} ·{' '}
                            <em style={{ color: it.verifyState === 'ai_generated' ? '#8c5f12' : '#236339' }}>
                              {it.verifyState}
                            </em>
                          </span>
                          <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            <strong>{formatPaise(it.lineTotalPaise)}</strong>
                            <button
                              type="button"
                              className="outline"
                              style={{ padding: '2px 6px', fontSize: '10px' }}
                              onClick={() => onOpenQualityModal(it.itemName)}
                            >
                              🛡️
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '16px', fontSize: '13px', color: '#5b6f55' }}>
              No eligible open retail shop combinations matched your list with current fulfillment & minimum-order rules.
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </div>
  );
}
