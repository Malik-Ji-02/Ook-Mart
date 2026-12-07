import React, { useState } from 'react';
import { customerStore, DepletionItem, ShoppingList } from '../../../data/customerStore';

interface Props {
  onAddListToCart: (items: { name: string; qty: number }[]) => void;
  onCompareWithAi: (listItems: string[]) => void;
  notify: (msg: string) => void;
}

export default function HouseholdPlannerView({ onAddListToCart, onCompareWithAi, notify }: Props) {
  const [depletions, setDepletions] = useState<DepletionItem[]>(() => customerStore.getDepletionItems());
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>(() => customerStore.getShoppingLists());
  const [activeListId, setActiveListId] = useState<string>(shoppingLists[0]?.id || '');
  // MOCK: replaced in WP-10 (server-side monthly budget & forecasts)
  const [monthlyBudget, setMonthlyBudget] = useState(8000);
  const [monthlySpent, setMonthlySpent] = useState(5420);

  const budgetRemaining = Math.max(0, monthlyBudget - monthlySpent);
  const budgetPercent = Math.min(100, Math.round((monthlySpent / monthlyBudget) * 100));

  const activeList = shoppingLists.find((l) => l.id === activeListId) || shoppingLists[0];

  const handleToggleCheck = (listId: string, itemId: string) => {
    const updated = shoppingLists.map((l) => {
      if (l.id !== listId) return l;
      return {
        ...l,
        items: l.items.map((it) => (it.id === itemId ? { ...it, checked: !it.checked } : it)),
      };
    });
    setShoppingLists(updated);
    customerStore.saveShoppingLists(updated);
  };

  const handleQuickReorderDepleted = (item: DepletionItem) => {
    onAddListToCart([{ name: item.productName, qty: item.suggestedQty }]);
    notify(`Added ${item.suggestedQty}× ${item.productName} to cart from ${item.bestShop}!`);
  };

  return (
    <div className="household-planner-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">HOUSEHOLD ESSENTIALS & BUDGET</span>
          <h1>Household Grocery Planner</h1>
          <p>Consumption tracking, automated pantry depletion alerts, and smart monthly budget management.</p>
        </div>
      </div>

      {/* Monthly Grocery Budget Card */}
      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce6cf',
          borderRadius: '14px',
          padding: '22px',
          marginBottom: '24px',
          boxShadow: '0 3px 14px rgba(36, 75, 45, 0.05)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
          <div>
            <div style={{ fontSize: '11px', color: '#728169', fontWeight: 700, letterSpacing: '0.8px' }}>
              MONTHLY GROCERY BUDGET
            </div>
            <div style={{ fontSize: '28px', fontWeight: 800, color: '#1a492b', marginTop: '4px' }}>
              ₹{monthlySpent} <span style={{ fontSize: '15px', color: '#687e60', fontWeight: 500 }}>/ ₹{monthlyBudget}</span>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span
              style={{
                background: budgetPercent > 85 ? '#ffe9e4' : '#eaf4e0',
                color: budgetPercent > 85 ? '#a34839' : '#2a633d',
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
              }}
            >
              ₹{budgetRemaining} remaining
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div style={{ width: '100%', height: '9px', background: '#eef2e6', borderRadius: '10px', overflow: 'hidden', marginBottom: '14px' }}>
          <div
            style={{
              width: `${budgetPercent}%`,
              height: '100%',
              background: budgetPercent > 85 ? '#b85040' : '#2b633f',
              borderRadius: '10px',
            }}
          />
        </div>

        {/* AI Savings Insights */}
        <div
          style={{
            background: '#f6f9f0',
            border: '1px solid #dce8ce',
            borderRadius: '8px',
            padding: '12px 14px',
            fontSize: '11px',
            color: '#4f6847',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>💡</span>
          <span>
            <strong>AI Insight:</strong> You are on track! Shopping from <em>Verma Kirana</em> saved you ₹380 on staples this month compared to supermarket retail rates.
          </span>
        </div>
      </div>

      {/* Depletion & Reorder Alerts Grid */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <strong style={{ fontSize: '13px', color: '#274e30' }}>
            ⏳ Pantry Depletion Tracker (Running Low Soon)
          </strong>
          <span style={{ fontSize: '10.5px', color: '#7c8a74' }}>Based on family consumption pace</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
          {depletions.map((dep) => {
            const isCritical = dep.daysRemaining <= 2;
            return (
              <div
                key={dep.id}
                style={{
                  background: '#ffffff',
                  border: isCritical ? '1.5px solid #e0b4a4' : '1px solid #e1e7d8',
                  borderRadius: '11px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                    <strong style={{ fontSize: '13px', color: '#1a492b' }}>{dep.productName}</strong>
                    <span
                      style={{
                        background: isCritical ? '#ffebe6' : '#f2f6ee',
                        color: isCritical ? '#a64434' : '#41633a',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '9px',
                        fontWeight: 700,
                      }}
                    >
                      {dep.daysRemaining === 1 ? 'Runs out tomorrow' : `~${dep.daysRemaining} days left`}
                    </span>
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#76856c' }}>
                    Pace: {dep.depletionRate} ({dep.packSize})
                  </div>
                  <div style={{ fontSize: '10px', color: '#889680', marginTop: '4px' }}>
                    Best price at: <strong>{dep.bestShop}</strong> (~₹{dep.estimatedPrice})
                  </div>
                </div>

                <button
                  className="primary"
                  style={{ marginTop: '12px', padding: '8px 12px', fontSize: '10.5px', width: '100%' }}
                  onClick={() => handleQuickReorderDepleted(dep)}
                >
                  ⚡ One-Tap Reorder ({dep.suggestedQty}×)
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Shopping Lists Manager */}
      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce6cf',
          borderRadius: '14px',
          padding: '22px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <strong style={{ fontSize: '14px', color: '#1d4d31' }}>📝 Your Grocery Lists</strong>
            <p style={{ fontSize: '11px', color: '#76856d', margin: '2px 0 0 0' }}>
              Check items as you shop, convert lists to cart, or compare with Smart Cart AI.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {shoppingLists.map((l) => (
              <button
                key={l.id}
                className={l.id === activeListId ? 'primary' : 'outline'}
                style={{ padding: '6px 12px', fontSize: '11px' }}
                onClick={() => setActiveListId(l.id)}
              >
                {l.icon} {l.name}
              </button>
            ))}
          </div>
        </div>

        {/* Active List Items */}
        {activeList && (
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
              {activeList.items.map((it) => (
                <div
                  key={it.id}
                  onClick={() => handleToggleCheck(activeList.id, it.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: it.checked ? '#f8faf5' : '#ffffff',
                    border: '1px solid #e5ebe0',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={it.checked}
                    readOnly
                    style={{ accentColor: '#285e3c', width: '16px', height: '16px' }}
                  />
                  <span
                    style={{
                      flex: 1,
                      fontSize: '12px',
                      color: it.checked ? '#8f9a88' : '#234a2e',
                      textDecoration: it.checked ? 'line-through' : 'none',
                    }}
                  >
                    <strong>{it.name}</strong> <small style={{ color: '#889580' }}>({it.size})</small>
                    {it.preferredBrand && <span style={{ color: '#57754b' }}> · {it.preferredBrand}</span>}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#385736' }}>× {it.qty}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                className="primary"
                style={{ flex: 1, padding: '11px' }}
                onClick={() => {
                  const unchecked = activeList.items.filter((i) => !i.checked);
                  onAddListToCart(unchecked.map((i) => ({ name: i.name, qty: i.qty })));
                  notify(`Added ${unchecked.length} items from ${activeList.name} to cart!`);
                }}
              >
                🛒 Add Unchecked Items to Cart
              </button>
              <button
                className="outline"
                style={{ padding: '11px 18px' }}
                onClick={() => {
                  onCompareWithAi(activeList.items.map((i) => i.name));
                  notify(`Sending list to Smart Cart AI optimizer...`);
                }}
              >
                🤖 Compare in Smart Cart AI
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

