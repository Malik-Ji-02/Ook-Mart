import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { ShopkeeperUpiSettings } from './ShopkeeperUpiSettings';
import {
  fetchShopCustomersApi,
  fetchShopInventoryApi,
  fetchShopMeApi,
  fetchShopTiersApi,
  patchShopInventoryItemApi,
  patchShopMeApi,
  postTierSuggestionsApi,
  putCustomerTierOverrideApi,
  putShopTiersApi,
  type ShopCustomerTierDto,
  type ShopInventoryItemDto,
  type ShopTierConfigDto,
  type TierSuggestionDto,
} from '../../../data/shopDatabase';

export function ShopkeeperLiveControls({ onStoreLoaded }: { onStoreLoaded?: (storeName: string) => void }) {
  const { notify, realtimeTick, isAuthenticated } = useAppContext();
  const { t } = useI18n();
  const [shop, setShop] = useState<any>(null);
  const [inventory, setInventory] = useState<ShopInventoryItemDto[]>([]);
  const [tiers, setTiers] = useState<ShopTierConfigDto[]>([]);
  const [customers, setCustomers] = useState<ShopCustomerTierDto[]>([]);
  const [suggestions, setSuggestions] = useState<TierSuggestionDto[]>([]);
  const [stockEdits, setStockEdits] = useState<Record<string, string>>({});
  const [feeInput, setFeeInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = async () => {
    if (!getAccessToken()) return;
    try {
      const [meRes, invRes, tierRes, custRes] = await Promise.all([
        fetchShopMeApi(),
        fetchShopInventoryApi(),
        fetchShopTiersApi(),
        fetchShopCustomersApi(),
      ]);
      if (meRes.shop) {
        setShop(meRes.shop);
        setFeeInput(String(Math.round((meRes.shop.minDelivFeePaise || 0) / 100)));
        onStoreLoaded?.(meRes.shop.storeName);
      }
      setInventory(invRes.items || []);
      setTiers(tierRes.tiers || []);
      setCustomers(custRes.customers || []);
    } catch {
      // ignore if user does not own a shop yet
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isAuthenticated, realtimeTick]);

  if (!shop) return null;

  const toggleStatus = async (field: 'isOpen' | 'isDelivNow') => {
    setBusyId(field);
    try {
      const updated = await patchShopMeApi({ [field]: !shop[field] });
      setShop(updated.shop);
      notify(t('shopLive.statusToast', {
        open: updated.shop.isOpen ? t('shopLive.statusOpen') : t('shopLive.statusClosed'),
        deliv: updated.shop.isDelivNow ? t('shopLive.statusDelivering') : t('shopLive.statusPickupOnly'),
      }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.statusErr'));
    } finally {
      setBusyId(null);
    }
  };

  const saveFee = async () => {
    const rupees = Math.max(0, Math.round(Number(feeInput) || 0));
    setBusyId('fee');
    try {
      const updated = await patchShopMeApi({ minDelivFeePaise: rupees * 100 });
      setShop(updated.shop);
      notify(t('shopLive.feeSavedToast', { fee: rupees }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.feeErr'));
    } finally {
      setBusyId(null);
    }
  };

  const saveStock = async (item: ShopInventoryItemDto) => {
    const nextQty = Math.max(0, Math.floor(Number(stockEdits[item.id] ?? item.stockQty)));
    setBusyId(item.id);
    try {
      const res = await patchShopInventoryItemApi(item.id, { stockQty: nextQty });
      setInventory((prev) => prev.map((it) => (it.id === item.id ? { ...it, stockQty: res.item.stockQty, availableQty: res.item.availableQty, inStock: res.item.availableQty > 0 } : it)));
      notify(t('shopLive.stockSavedToast', { name: item.name, qty: res.item.stockQty }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.stockErr'));
    } finally {
      setBusyId(null);
    }
  };

  const handleOverrideTier = async (cust: ShopCustomerTierDto, nextTier: string) => {
    setBusyId(cust.custUserId);
    try {
      await putCustomerTierOverrideApi(cust.custUserId, {
        tierCode: nextTier,
        reason: 'Shopkeeper manual adjustment',
        isManualOvrd: true,
      });
      await loadAll();
      notify(t('shopLive.tierUpdatedToast', { name: cust.fullName, tier: nextTier }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.tierErr'));
    } finally {
      setBusyId(null);
    }
  };

  const handleSuggest = async () => {
    setBusyId('suggest');
    try {
      const res = await postTierSuggestionsApi();
      setSuggestions(res.suggestions || []);
      notify(t('shopLive.suggLoadedToast', { count: res.suggestions.length }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.suggErr'));
    } finally {
      setBusyId(null);
    }
  };

  const saveTiers = async () => {
    setBusyId('saveTiers');
    try {
      await putShopTiersApi(tiers);
      notify(t('shopLive.tiersSavedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopLive.tiersErr'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section style={{ marginTop: '22px', display: 'grid', gap: '16px' }}>
      {/* Live Store Operational Status */}
      <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <strong style={{ display: 'block', fontSize: '14px', color: '#1a492c', marginBottom: '10px' }}>
          {t('shopLive.controlsTitle', { store: shop.storeName })}
        </strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button type="button" className={shop.isOpen ? 'primary' : 'outline'} disabled={busyId === 'isOpen'} onClick={() => { void toggleStatus('isOpen'); }}>
            {shop.isOpen ? t('shopLive.storeOpenBtn') : t('shopLive.storeClosedBtn')}
          </button>
          <button type="button" className={shop.isDelivNow ? 'primary' : 'outline'} disabled={busyId === 'isDelivNow'} onClick={() => { void toggleStatus('isDelivNow'); }}>
            {shop.isDelivNow ? t('shopLive.deliveringBtn') : t('shopLive.notDeliveringBtn')}
          </button>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <input
              type="number"
              aria-label="Min delivery fee rupees"
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              style={{ width: '72px', padding: '6px 8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <button type="button" className="outline" disabled={busyId === 'fee'} onClick={() => { void saveFee(); }}>
              {t('shopLive.saveFeeBtn')}
            </button>
          </div>
        </div>
      </div>

      <ShopkeeperUpiSettings
        initialUpiVpa={shop.upiVpa || null}
        initialDelivGstBps={Number(shop.delivGstBps || 0)}
        onUpdated={() => {
          void loadAll();
        }}
      />

      {/* Live Per-Shop Inventory Stock Controls */}
      <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <strong style={{ display: 'block', fontSize: '14px', color: '#1a492c', marginBottom: '10px' }}>
          {t('shopLive.inventoryTitle', { count: inventory.length })}
        </strong>
        <div style={{ display: 'grid', gap: '8px' }}>
          {inventory.slice(0, 6).map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingBottom: '8px', borderBottom: '1px solid #eef2e7' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#1c492c' }}>{item.name}</div>
                <small style={{ color: '#6b7a62' }}>
                  {t('shopLive.availCount', {
                    price: item.price,
                    qty: item.availableQty,
                    oos: item.inStock ? '' : t('shopLive.outOfStockTag'),
                  })}
                </small>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="number"
                  aria-label={`Stock for ${item.name}`}
                  value={stockEdits[item.id] ?? String(item.stockQty)}
                  onChange={(e) => setStockEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  style={{ width: '64px', padding: '5px 7px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
                />
                <button type="button" className="outline" disabled={busyId === item.id} onClick={() => { void saveStock(item); }}>
                  {t('shopLive.saveStockBtn')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Shop 5-Tier Config & Customer Overrides */}
      <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '14px', color: '#1a492c' }}>{t('shopLive.tiersTitle')}</strong>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="outline" disabled={busyId === 'saveTiers'} onClick={() => { void saveTiers(); }}>{t('shopLive.saveTiersBtn')}</button>
            <button type="button" className="outline" disabled={busyId === 'suggest'} onClick={() => { void handleSuggest(); }}>{t('shopLive.aiSuggestBtn')}</button>
          </div>
        </div>
        {suggestions.length > 0 && (
          <div style={{ background: '#f5f9ef', padding: '10px', borderRadius: '8px', marginBottom: '10px', fontSize: '11.5px' }}>
            {suggestions.map((s, idx) => (
              <div key={idx} style={{ marginBottom: '4px' }}>💡 {s.customerName ? `${s.customerName}: ` : ''}{s.reason}</div>
            ))}
          </div>
        )}
        <div style={{ display: 'grid', gap: '8px' }}>
          {customers.map((c) => (
            <div key={c.custUserId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700 }}>{c.fullName} {c.isManualOvrd ? t('shopLive.manualTag') : ''}</div>
                <small style={{ color: '#6b7a62' }}>{t('shopLive.spentPoints', { spent: Math.round(c.totalSpendPaise / 100), pts: c.pointsBal })}</small>
              </div>
              <select
                aria-label={`Tier for ${c.fullName}`}
                value={c.tierCode}
                disabled={busyId === c.custUserId}
                onChange={(e) => { void handleOverrideTier(c, e.target.value); }}
                style={{ padding: '5px 8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
              >
                {(['bronze', 'silver', 'gold', 'diamond', 'platinum'] as const).map((tc) => (
                  <option key={tc} value={tc}>{tc}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
