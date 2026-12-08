import React, { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { CustomerLoyalty, customerStore } from '../../../data/customerStore';
import { fetchMyCustomerTiersApi, type CustomerShopTierEntry } from '../../../data/shopDatabase';

interface Props {
  onOpenQr: () => void;
  notify: (msg: string) => void;
}

// MOCK: replaced in WP-5 (per-shop loyalty tier thresholds & discounts)
const ALL_TIERS = [
  { name: 'Bronze', icon: '🥉', points: 0, perk: 'Standard points (1 pt / ₹100)' },
  { name: 'Silver', icon: '🥈', points: 500, perk: '1.5x points + Free delivery above ₹399' },
  { name: 'Gold', icon: '🥇', points: 1500, perk: '2x points + Exclusive seasonal deals' },
  { name: 'Platinum', icon: '💎', points: 3500, perk: '3x points + Free delivery above ₹199' },
  { name: 'Diamond', icon: '👑', points: 7000, perk: '5x points + VIP instant express dispatch' },
];

export default function CustomerLoyaltyView({ onOpenQr, notify }: Props) {
  const [loyalty, setLoyalty] = useState<CustomerLoyalty>(() => customerStore.getLoyalty());
  const [shopTiers, setShopTiers] = useState<CustomerShopTierEntry[]>([]);

  useEffect(() => {
    if (!getAccessToken()) return;
    fetchMyCustomerTiersApi()
      .then((res) => setShopTiers(res.tiers || []))
      .catch(() => {});
  }, []);

  const progressPercent = Math.min(
    100,
    Math.round((loyalty.points / (loyalty.nextTierPoints || 500)) * 100)
  );

  const handleRedeem = (cost: number, rewardName: string) => {
    if (loyalty.points < cost) {
      notify(`Not enough points! You need ${cost - loyalty.points} more points.`);
      return;
    }
    const success = customerStore.redeemPoints(cost);
    if (success) {
      setLoyalty(customerStore.getLoyalty());
      notify(`Redeemed: ${rewardName}! Coupon code copied to your checkout.`);
    }
  };

  return (
    <div className="customer-loyalty-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">NEIGHBOURHOOD REWARDS & TIERS</span>
          <h1>Ook Mart Customer Loyalty</h1>
          <p>Earn points every time you shop with local Panipat kirana and grocery merchants.</p>
        </div>
        <button className="primary" onClick={onOpenQr} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>📱</span> My In-Store QR Pass
        </button>
      </div>

      {/* Hero Tier Card */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f2f7ec 0%, #e3eed8 100%)',
          border: '1.5px solid #c8dcb7',
          borderRadius: '16px',
          padding: '28px',
          boxShadow: '0 4px 20px rgba(38,82,49,0.08)',
          marginBottom: '26px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span
              style={{
                background: '#ffffff',
                border: '1px solid #b7d1a2',
                color: '#285e3c',
                padding: '4px 10px',
                borderRadius: '20px',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '1px',
              }}
            >
              {loyalty.tier.toUpperCase()} TIER NEIGHBOUR
            </span>
            <div style={{ fontSize: '42px', fontWeight: 800, color: '#174026', margin: '14px 0 4px 0', letterSpacing: '-1.5px' }}>
              {loyalty.points} <span style={{ fontSize: '18px', fontWeight: 600, color: '#4d6945' }}>Ook Points</span>
            </div>
            <p style={{ color: '#556d4a', fontSize: '12px', margin: 0 }}>
              Lifetime points earned: <strong>{loyalty.lifetimePoints} pts</strong>
            </p>
          </div>

          <div
            style={{
              fontSize: '65px',
              opacity: 0.9,
              transform: 'rotate(-10deg)',
              userSelect: 'none',
            }}
          >
            {loyalty.tier === 'Diamond' ? '👑' : loyalty.tier === 'Platinum' ? '💎' : loyalty.tier === 'Gold' ? '🥇' : '🥈'}
          </div>
        </div>

        {/* Progress Bar to Next Tier */}
        <div style={{ marginTop: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#4b6342', marginBottom: '6px' }}>
            <span>
              Progress to <strong>{loyalty.nextTierName}</strong>
            </span>
            <span>
              {loyalty.points} / {loyalty.nextTierPoints} pts ({progressPercent}%)
            </span>
          </div>
          <div style={{ width: '100%', height: '8px', background: '#ffffff', borderRadius: '10px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${progressPercent}%`,
                height: '100%',
                background: '#285e3c',
                borderRadius: '10px',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        </div>
      </div>

      {/* Per-Shop Loyalty Tiers (Live from PostgreSQL) */}
      {shopTiers.length > 0 && (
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
                </div>
                <span style={{ background: '#eaf4e1', color: '#265b38', fontWeight: 700, padding: '4px 10px', borderRadius: '12px', fontSize: '11px' }}>
                  {st.pointsBal} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5 Tier Ladder */}
      <div style={{ marginBottom: '28px' }}>
        <strong style={{ fontSize: '13px', color: '#2b4d32', display: 'block', marginBottom: '12px' }}>
          5-Tier Progression Roadmap
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          {ALL_TIERS.map((t) => {
            const isCurrent = loyalty.tier === t.name;
            return (
              <div
                key={t.name}
                style={{
                  background: isCurrent ? '#f4f8ed' : '#ffffff',
                  border: isCurrent ? '2px solid #578a48' : '1px solid #e1e8d8',
                  borderRadius: '10px',
                  padding: '14px',
                  position: 'relative',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{ fontSize: '20px' }}>{t.icon}</span>
                  <strong style={{ fontSize: '13px', color: '#1d482c' }}>{t.name}</strong>
                  {isCurrent && (
                    <span
                      style={{
                        background: '#285e3c',
                        color: '#fff',
                        fontSize: '8px',
                        padding: '2px 5px',
                        borderRadius: '3px',
                        marginLeft: 'auto',
                      }}
                    >
                      YOU
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '10px', color: '#74856a', marginBottom: '6px' }}>
                  Unlocks at {t.points} pts
                </div>
                <div style={{ fontSize: '10.5px', color: '#445b3e', lineHeight: '1.4' }}>{t.perk}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Redeem Rewards Section */}
      <div>
        <strong style={{ fontSize: '13px', color: '#2b4d32', display: 'block', marginBottom: '12px' }}>
          Redeem Your Points for Instant Savings
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
          {[
            { name: 'Flat ₹25 Off Next Order', cost: 100, desc: 'Valid at any participating store' },
            { name: 'Free Local Delivery Coupon', cost: 150, desc: 'Zero delivery fee on any cart' },
            { name: '₹50 at Verma Kirana', cost: 200, desc: 'Model Town neighbourhood special' },
            { name: '₹100 Mandi Produce Discount', cost: 350, desc: 'Valid at Kisan Fresh Store' },
          ].map((rw) => (
            <div
              key={rw.name}
              style={{
                background: '#ffffff',
                border: '1.5px solid #e1e7d8',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#1a492b', marginBottom: '4px' }}>
                  {rw.name}
                </div>
                <div style={{ fontSize: '11px', color: '#76856c', marginBottom: '12px' }}>{rw.desc}</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '14px', color: '#275d3a' }}>{rw.cost} pts</strong>
                <button
                  className="outline"
                  style={{ padding: '6px 12px', fontSize: '10.5px' }}
                  onClick={() => handleRedeem(rw.cost, rw.name)}
                >
                  Redeem
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

