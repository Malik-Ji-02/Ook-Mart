import React, { useState } from 'react';
import { Shop, Product } from '../../../data/shopDatabase';

interface Props {
  shops: Shop[];
  products: Product[];
  onSelectShopAndCart: (shop: Shop, selectedProducts: { name: string; qty: number }[]) => void;
  notify: (msg: string) => void;
  onOpenQualityModal: (productName: string) => void;
}

type Strategy =
  | 'Cheapest Basket'
  | 'Best Quality'
  | 'Best Value'
  | 'Preferred Brands'
  | 'Fastest Delivery'
  | 'Single Shop'
  | 'Multiple Shops';

const STRATEGIES: { id: Strategy; icon: string; label: string; desc: string }[] = [
  { id: 'Cheapest Basket', icon: '🤑', label: 'Cheapest Basket', desc: 'Minimise total out-of-pocket spend across stores' },
  { id: 'Best Quality', icon: '⭐', label: 'Best Quality', desc: 'Prioritise certified AGMARK, pure ingredients & top grade' },
  { id: 'Best Value', icon: '⚖️', label: 'Best Value', desc: 'Optimal sweet spot between verified purity and local price' },
  { id: 'Preferred Brands', icon: '🏷️', label: 'Preferred Brands', desc: 'Stick strictly to verified household brand choices' },
  { id: 'Fastest Delivery', icon: '🚚', label: 'Fastest Delivery', desc: 'Closest radius with fastest 15-20 min drop' },
  { id: 'Single Shop', icon: '🏪', label: 'Single Shop', desc: 'Complete 100% of items from one trusted store' },
  { id: 'Multiple Shops', icon: '🛍️', label: 'Multiple Shops', desc: 'Split items across 2 shops to save net money' },
];

export default function SmartAiBasket({ shops, products, onSelectShopAndCart, notify, onOpenQualityModal }: Props) {
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy>('Best Value');
  const [allowSubstitutes, setAllowSubstitutes] = useState(true);
  const [customListText, setCustomListText] = useState('Vita Full Cream Milk, Aashirvaad Shudh Chakki Atta, Kohinoor Basmati Rice');
  const [hasCompared, setHasCompared] = useState(false);

  // Generate comparison items based on the active strategy
  // MOCK: replaced in WP-10 (server-side city Smart Cart optimizer)
  const comparisonResults = shops.map((s, idx) => {
    let baseBasketPrice = 430 + idx * 28;
    let savings = 65 - idx * 18;
    let badge = '';
    let explanation = '';

    if (selectedStrategy === 'Cheapest Basket') {
      if (idx === 0) {
        baseBasketPrice = 412;
        savings = 78;
        badge = 'LOWEST BASKET TOTAL';
        explanation = 'Lowest raw price across all 3 essentials. Free local delivery on orders above ₹199.';
      } else {
        baseBasketPrice = 445 + idx * 15;
        savings = 25;
        explanation = 'Prices are higher for branded flour by ₹15, but has same-day pickup.';
      }
    } else if (selectedStrategy === 'Best Quality') {
      if (s.name.includes('Verma') || idx === 0) {
        badge = 'TOP CERTIFIED PURITY';
        explanation = '100% Vita Dairy and AGMARK Special Grade whole wheat atta stocked fresh this morning.';
      } else {
        explanation = 'Good assortment, standard packaging compliance.';
      }
    } else if (selectedStrategy === 'Fastest Delivery') {
      if (idx === 0) {
        badge = 'FASTEST: 15 MINS';
        explanation = `Store is only ${s.distance || '0.8'} km from your location. Rider on standby.`;
      } else {
        explanation = `${s.time} min delivery estimate based on current traffic.`;
      }
    } else {
      badge = idx === 0 ? 'RECOMMENDED: BEST VALUE' : 'GOOD ALTERNATIVE';
      explanation = idx === 0
        ? 'Best ratio of verified product quality, fresh batch stock, and free delivery threshold.'
        : 'Reliable neighbourhood store with broad catalog availability.';
    }

    return {
      shop: s,
      basketPrice: baseBasketPrice,
      savings,
      badge,
      explanation,
      inStockCount: 3,
      totalCount: 3,
      deliveryCharge: s.fee === 'Free' ? 0 : 15,
      deliveryTime: s.time,
    };
  });

  return (
    <div className="smart-ai-basket-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">INTELLIGENT LOCAL ARBITRAGE</span>
          <h1>AI Smart Shopping Assistant</h1>
          <p>Tell AI what you need. We compare prices, certified quality, stock, and delivery fees across Panipat stores.</p>
        </div>
      </div>

      {/* Input Form & Strategy Selector */}
      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce5cf',
          borderRadius: '14px',
          padding: '22px',
          marginBottom: '24px',
          boxShadow: '0 3px 14px rgba(36, 75, 45, 0.05)',
        }}
      >
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#275235', marginBottom: '6px' }}>
            🛒 Enter Your Shopping List / Quantities:
          </label>
          <input
            type="text"
            className="field"
            style={{ margin: 0, padding: '12px 14px', fontSize: '12.5px', color: '#1c4a2e' }}
            value={customListText}
            onChange={(e) => setCustomListText(e.target.value)}
            placeholder="e.g. 5kg atta, 2L Vita milk, 1kg sugar..."
          />
        </div>

        {/* 7 Strategy Options Grid */}
        <div style={{ marginBottom: '18px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#335b3d', marginBottom: '8px' }}>
            Choose Your Optimization Priority:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
            {STRATEGIES.map((st) => {
              const isSelected = selectedStrategy === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStrategy(st.id)}
                  style={{
                    background: isSelected ? '#edf5e6' : '#ffffff',
                    border: isSelected ? '2px solid #4f8040' : '1px solid #e1e7d9',
                    borderRadius: '8px',
                    padding: '10px 8px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: '18px', marginBottom: '2px' }}>{st.icon}</div>
                  <div style={{ fontSize: '10.5px', fontWeight: isSelected ? 800 : 600, color: isSelected ? '#1b4a2c' : '#495e46' }}>
                    {st.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggles & Compare Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: '#5b6f52', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={allowSubstitutes}
              onChange={(e) => setAllowSubstitutes(e.target.checked)}
              style={{ accentColor: '#285e3c' }}
            />
            Allow smart alternatives if preferred brand is out of stock
          </label>

          <button
            className="primary"
            style={{ padding: '12px 24px', fontSize: '12px' }}
            onClick={() => {
              setHasCompared(true);
              notify(`Optimized basket using "${selectedStrategy}" strategy!`);
            }}
          >
            ⚡ Run AI Comparison Across Shops
          </button>
        </div>
      </div>

      {/* Comparison Results */}
      {hasCompared && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <strong style={{ fontSize: '14px', color: '#1f482d' }}>
              Comparison Results (Ranked by {selectedStrategy})
            </strong>
            <span style={{ fontSize: '11px', color: '#68795e' }}>{comparisonResults.length} stores compared</span>
          </div>

          <div className="smart-ai-results-grid">
            {comparisonResults.map((res, i) => (
              <div
                key={res.shop.id}
                style={{
                  background: '#ffffff',
                  border: i === 0 ? '2px solid #558b44' : '1px solid #e1e7d8',
                  borderRadius: '14px',
                  padding: '20px',
                  position: 'relative',
                  boxShadow: i === 0 ? '0 4px 18px rgba(36, 75, 45, 0.08)' : 'none',
                }}
              >
                {res.badge && (
                  <span
                    style={{
                      background: i === 0 ? '#285e3c' : '#f2f6ee',
                      color: i === 0 ? '#ffffff' : '#3d6139',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '9px',
                      fontWeight: 800,
                      letterSpacing: '0.6px',
                      display: 'inline-block',
                      marginBottom: '10px',
                    }}
                  >
                    {res.badge}
                  </span>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#174026', margin: 0 }}>{res.shop.name}</h3>
                    <div style={{ fontSize: '10.5px', color: '#7a8972', marginTop: '3px' }}>
                      {res.shop.distance || '0.8'} km away · {res.deliveryTime} mins delivery
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#255e3c' }}>₹{res.basketPrice}</div>
                    {res.savings > 0 && (
                      <span style={{ fontSize: '9.5px', color: '#387342', fontWeight: 700 }}>Save ₹{res.savings}</span>
                    )}
                  </div>
                </div>

                {/* Availability and delivery charge */}
                <div style={{ background: '#f8faf4', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px', fontSize: '11px', color: '#455d40' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span>✓ All 3 items in stock</span>
                    <strong>Delivery: {res.deliveryCharge === 0 ? 'FREE' : `₹${res.deliveryCharge}`}</strong>
                  </div>
                  <div style={{ fontSize: '10px', color: '#708369' }}>
                    Min. order: ₹{res.shop.min} · Rating: ★ {res.shop.rating}
                  </div>
                </div>

                {/* AI Explanation Note */}
                <p style={{ fontSize: '11px', color: '#576f4e', lineHeight: '1.6', margin: '0 0 14px 0' }}>
                  <strong>Why recommended:</strong> {res.explanation}
                </p>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    className="primary"
                    style={{ flex: 1, padding: '10px' }}
                    onClick={() => {
                      const itemsToPack = [
                        { name: 'Vita Full Cream Milk', qty: 2 },
                        { name: 'Aashirvaad Shudh Chakki Atta', qty: 1 },
                        { name: 'Kohinoor Traditional Basmati Rice', qty: 1 },
                      ];
                      onSelectShopAndCart(res.shop, itemsToPack);
                    }}
                  >
                    Select & Load Basket
                  </button>
                  <button
                    className="outline"
                    style={{ padding: '10px 12px', fontSize: '10.5px' }}
                    onClick={() => onOpenQualityModal('Vita Full Cream Milk')}
                    title="View lab quality evidence for items"
                  >
                    🛡️ Quality
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

