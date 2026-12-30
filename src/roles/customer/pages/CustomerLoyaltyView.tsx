import React, { useCallback, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { fetchMyCustomerTiersApi, type CustomerShopTierEntry } from '../../../data/shopDatabase';
import { useLiveResource } from '../../../shared/useLiveResource';

interface Props {
  onOpenQr: () => void;
  notify: (msg: string) => void;
}

export default function CustomerLoyaltyView({ onOpenQr }: Props) {
  const { isAuthenticated } = useAppContext();
  const [shopTiers, setShopTiers] = useState<CustomerShopTierEntry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const loadTiers = useCallback(async () => {
    if (!isAuthenticated) {
      setShopTiers([]);
      setLoadError(false);
      return;
    }
    try {
      const res = await fetchMyCustomerTiersApi();
      setShopTiers(res.tiers || []);
      setLoadError(false);
    } catch {
      setShopTiers([]);
      setLoadError(true);
    }
  }, [isAuthenticated]);
  useLiveResource(loadTiers);

  return (
    <div className="customer-loyalty-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">NEIGHBOURHOOD REWARDS & TIERS</span>
          <h1>Ook Mart Customer Loyalty</h1>
          <p>Your balances and discounts are calculated separately by each participating shop.</p>
        </div>
        <button className="primary" onClick={onOpenQr} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>📱</span> My In-Store QR Pass
        </button>
      </div>

      <div className="ui-banner ui-banner--info" style={{ marginBottom: '18px' }}>
        Points and tier discounts are tracked separately for each participating shop.
      </div>

      {/* Per-Shop Loyalty Tiers (Live from PostgreSQL) */}
      {shopTiers.length > 0 ? (
        <div style={{ marginBottom: '26px' }}>
          <strong style={{ fontSize: '13px', color: '#2b4d32', display: 'block', marginBottom: '10px' }}>
            Your Loyalty Tiers by Local Shop
          </strong>
          <div style={{ display: 'grid', gap: '10px' }}>
            {shopTiers.map((st) => (
              <div
                key={st.shopId}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #d7e4ca',
                  borderRadius: '12px',
                  padding: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div>
                  <strong style={{ fontSize: '13px', color: '#174026' }}>{st.shopName}</strong>
                  <div style={{ fontSize: '11px', color: '#617258', marginTop: '2px' }}>
                    {st.tierCode.toUpperCase()} tier · {(st.discBps / 100).toFixed(1)}% discount · Spent ₹{Math.round(st.totalSpendPaise / 100)}
                    {st.isManualOvrd ? ' · Manual VIP Override' : ''}
                  </div>
                  <div style={{ fontSize: '10px', color: '#74856a', marginTop: '4px' }}>
                    {st.nextTier
                      ? `Next tier: ${st.nextTier.tierCode} at ₹${Math.round(st.nextTier.minSpendPaise / 100)} spend`
                      : 'Highest available tier'}
                  </div>
                </div>
                <span style={{ background: '#eaf4e1', color: '#265b38', fontWeight: 700, padding: '4px 10px', borderRadius: '12px', fontSize: '11px' }}>
                  {st.pointsBal} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="ui-card ui-text-muted">
          {loadError ? 'Shop loyalty details are temporarily unavailable.' : 'No shop loyalty activity is available for this account yet.'}
        </div>
      )}

      <div className="ui-card ui-text-muted" style={{ marginTop: '18px' }}>
        Reward redemption is not available in the live shop loyalty service yet.
      </div>
    </div>
  );
}

