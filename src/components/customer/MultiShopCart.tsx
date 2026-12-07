import React, { useState } from 'react';
import { Shop, Product } from '../../data/shopDatabase';
import { customerStore, CustomerOrder } from '../../data/customerStore';

interface Props {
  cart: Record<string, number>;
  products: Product[];
  shops: Shop[];
  onUpdateQty: (productName: string, delta: number) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: CustomerOrder) => void;
  notify: (msg: string) => void;
  userAddress: string;
}

interface ShopCartGroup {
  shop: Shop;
  items: {
    product: Product;
    qty: number;
    lineTotal: number;
  }[];
  subtotal: number;
}

export default function MultiShopCart({
  cart,
  products,
  shops,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  notify,
  userAddress,
}: Props) {
  const [fulfillment, setFulfillment] = useState<'Delivery' | 'Pickup'>('Delivery');
  const [scheduledSlot, setScheduledSlot] = useState('Immediate (20-25 mins)');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Cash' | 'Card'>('UPI');
  const [isPlacing, setIsPlacing] = useState(false);

  // Group items by shop
  const shopGroups: ShopCartGroup[] = [];
  const defaultShop = shops[0] || {
    id: 1,
    name: 'Verma Kirana & General Store',
    distance: 0.8,
    min: 199,
    fee: '₹20 (Free above ₹199)',
    time: '15–25',
  };

  const itemNames = Object.keys(cart).filter((name) => (cart[name] || 0) > 0);

  itemNames.forEach((name) => {
    const qty = cart[name];
    const prod = products.find((p) => p.name === name);
    if (!prod) return;

    const lineTotal = prod.price * qty;
    const shopToAssign = (prod.shop_id ? shops.find((s) => s.id === prod.shop_id) : null) || defaultShop;

    let group = shopGroups.find((g) => g.shop.id === shopToAssign.id);
    if (!group) {
      group = {
        shop: shopToAssign,
        items: [],
        subtotal: 0,
      };
      shopGroups.push(group);
    }

    group.items.push({ product: prod, qty, lineTotal });
    group.subtotal += lineTotal;
  });

  const totalSubtotal = shopGroups.reduce((acc, g) => acc + g.subtotal, 0);
  const totalItemCount = shopGroups.reduce((acc, g) => acc + g.items.reduce((sum, it) => sum + it.qty, 0), 0);

  // Delivery calculation
  const totalDeliveryFee =
    fulfillment === 'Pickup'
      ? 0
      : shopGroups.reduce((acc, g) => {
          const minFree = g.shop.min || 199;
          return acc + (g.subtotal >= minFree ? 0 : 20);
        }, 0);

  // Loyalty deduction (demo ₹25 discount if subtotal >= 300)
  const loyaltyDiscount = totalSubtotal >= 300 ? 25 : 0;
  const taxes = Math.round(totalSubtotal * 0.05); // 5% GST
  const grandTotal = Math.max(0, totalSubtotal - loyaltyDiscount + totalDeliveryFee + taxes);

  const handleCheckout = () => {
    if (totalItemCount === 0) {
      notify('Your basket is empty. Add a few essentials to checkout.');
      return;
    }

    setIsPlacing(true);

    setTimeout(() => {
      // Create order in offline customerStore
      const newOrder = customerStore.createOrder({
        shopName: shopGroups.length === 1 ? shopGroups[0].shop.name : `Multi-store (${shopGroups.length} shops)`,
        deliveryAddress: fulfillment === 'Delivery' ? userAddress : 'Self-pickup at store counters',
        paymentMethod: `${paymentMethod} (${fulfillment})`,
        items: shopGroups.flatMap((g) =>
          g.items.map((it) => ({
            name: it.product.name,
            qty: it.qty,
            price: it.product.price,
          }))
        ),
        total: grandTotal,
      });

      // Clear basket
      onClearCart();
      setIsPlacing(false);
      onOrderPlaced(newOrder);
    }, 700);
  };

  if (totalItemCount === 0) {
    return (
      <div className="multi-shop-cart-view">
        <div className="page-heading">
          <div>
            <span className="eyebrow">YOUR BASKET</span>
            <h1>Your Shopping Cart</h1>
            <p>Your local basket is empty.</p>
          </div>
        </div>
        <div className="empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: '42px', marginBottom: '12px' }}>🛒</div>
          <h2>Your basket is ready for something local</h2>
          <p style={{ maxWidth: '400px', margin: '0 auto 20px auto', color: '#7a856f', fontSize: '13px' }}>
            Explore fresh dairy, flour, spices, and groceries from your trusted neighbourhood shops.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="multi-shop-cart-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">SMART MULTI-STORE BASKET</span>
          <h1>Your Shopping Cart</h1>
          <p>{totalItemCount} essentials organized by local neighborhood shop.</p>
        </div>
      </div>

      <div className="multi-shop-cart-grid">
        {/* Box 1 (Line 1): Shop-Grouped Items */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          {shopGroups.map((group) => {
            const minReq = group.shop.min || 199;
            const diff = minReq - group.subtotal;
            return (
              <div
                key={group.shop.id}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #dce5cf',
                  borderRadius: '14px',
                  padding: '20px',
                  boxShadow: '0 2px 10px rgba(36, 75, 45, 0.04)',
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                {/* Shop Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                  <div>
                    <strong style={{ fontSize: '15px', color: '#1a492b' }}>{group.shop.name}</strong>
                    <div style={{ fontSize: '11px', color: '#7a8972', marginTop: '2px' }}>
                      {group.shop.distance || '0.8'} km away · {group.shop.time} mins
                    </div>
                  </div>
                  <span
                    style={{
                      background: '#edf4e7',
                      color: '#285e3c',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 750,
                    }}
                  >
                    Subtotal: ₹{group.subtotal}
                  </span>
                </div>

                {/* Min Order Progress */}
                {diff > 0 ? (
                  <div
                    style={{
                      background: '#fff9eb',
                      border: '1px solid #fae8c3',
                      borderRadius: '7px',
                      padding: '8px 12px',
                      fontSize: '11px',
                      color: '#8f6314',
                      marginBottom: '14px',
                    }}
                  >
                    Add <strong>₹{diff}</strong> more for free delivery from this store!
                  </div>
                ) : (
                  <div
                    style={{
                      background: '#eff7eb',
                      border: '1px solid #d4eac9',
                      borderRadius: '7px',
                      padding: '8px 12px',
                      fontSize: '11px',
                      color: '#2b653c',
                      marginBottom: '14px',
                      fontWeight: 600,
                    }}
                  >
                    ✓ Free neighbourhood delivery unlocked for {group.shop.name}!
                  </div>
                )}

                {/* Line Items */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {group.items.map((it) => (
                    <div
                      key={it.product.name}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottom: '1px solid #edf1e6',
                        paddingBottom: '10px',
                        gap: '12px',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#244d32' }}>{it.product.name}</div>
                        <div style={{ fontSize: '11px', color: '#7a8873', marginTop: '2px' }}>
                          {it.product.size} · ₹{it.product.price} each
                        </div>
                      </div>

                      {/* Quantity Modifier */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: '#f2f6ee',
                            border: '1px solid #d4e2ca',
                            borderRadius: '20px',
                            padding: '3px',
                            gap: '4px',
                          }}
                        >
                          <button
                            type="button"
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '50%',
                              border: '1px solid #c7d8bd',
                              background: '#ffffff',
                              color: '#285e3c',
                              fontWeight: 800,
                              fontSize: '14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              lineHeight: 1,
                              padding: 0,
                            }}
                            onClick={() => onUpdateQty(it.product.name, -1)}
                            aria-label={`Decrease ${it.product.name}`}
                          >
                            −
                          </button>
                          <strong style={{ fontSize: '13px', minWidth: '22px', textAlign: 'center', color: '#1a492c' }}>
                            {it.qty}
                          </strong>
                          <button
                            type="button"
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '50%',
                              border: '1px solid #c7d8bd',
                              background: '#ffffff',
                              color: '#285e3c',
                              fontWeight: 800,
                              fontSize: '14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              lineHeight: 1,
                              padding: 0,
                            }}
                            onClick={() => onUpdateQty(it.product.name, 1)}
                            aria-label={`Increase ${it.product.name}`}
                          >
                            +
                          </button>
                        </div>
                        <strong style={{ fontSize: '13.5px', color: '#1e4b2d', minWidth: '55px', textAlign: 'right' }}>
                          ₹{it.lineTotal}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Box 2 (Line 2 - Next Line): Order Summary & Checkout Matrix */}
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #dce5cf',
            borderRadius: '14px',
            padding: '22px',
            boxShadow: '0 3px 14px rgba(36, 75, 45, 0.05)',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ fontSize: '14px', fontWeight: 800, color: '#1b4a2d', marginBottom: '16px' }}>
            Checkout & Delivery Options
          </div>

          {/* Fulfillment Toggle */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
            <button
              type="button"
              style={{
                padding: '11px',
                fontSize: '12.5px',
                fontWeight: 700,
                borderRadius: '9px',
                cursor: 'pointer',
                border: fulfillment === 'Delivery' ? '2px solid #285e3c' : '1.5px solid #d5e2ca',
                background: fulfillment === 'Delivery' ? '#285e3c' : '#ffffff',
                color: fulfillment === 'Delivery' ? '#ffffff' : '#334c32',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease',
              }}
              onClick={() => setFulfillment('Delivery')}
            >
              🚚 Home Delivery
            </button>
            <button
              type="button"
              style={{
                padding: '11px',
                fontSize: '12.5px',
                fontWeight: 700,
                borderRadius: '9px',
                cursor: 'pointer',
                border: fulfillment === 'Pickup' ? '2px solid #285e3c' : '1.5px solid #d5e2ca',
                background: fulfillment === 'Pickup' ? '#285e3c' : '#ffffff',
                color: fulfillment === 'Pickup' ? '#ffffff' : '#334c32',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s ease',
              }}
              onClick={() => setFulfillment('Pickup')}
            >
              🏪 Store Pickup
            </button>
          </div>

          {/* Destination / Pickup */}
          <div
            style={{
              fontSize: '11.5px',
              color: '#496041',
              background: '#f8faf5',
              border: '1px solid #e3ebd9',
              padding: '10px 14px',
              borderRadius: '8px',
              marginBottom: '16px',
            }}
          >
            {fulfillment === 'Delivery' ? (
              <div>
                📍 Delivering to: <strong style={{ color: '#1c492d' }}>{userAddress}</strong>
              </div>
            ) : (
              <div>
                🏪 Self-pickup from shop counters in <strong style={{ color: '#1c492d' }}>Model Town, Panipat</strong>
              </div>
            )}
          </div>

          {/* Time Slot */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#385535', marginBottom: '6px' }}>
              Preferred Delivery Time:
            </label>
            <select
              className="field"
              style={{
                margin: 0,
                padding: '11px 14px',
                fontSize: '12.5px',
                fontWeight: 550,
                color: '#1b4a2d',
                width: '100%',
                borderRadius: '9px',
                border: '1.5px solid #d5e2ca',
                background: '#ffffff',
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
              value={scheduledSlot}
              onChange={(e) => setScheduledSlot(e.target.value)}
            >
              <option value="Immediate (20-25 mins)">⚡ Immediate Delivery (20–25 mins)</option>
              <option value="Today Evening (6:00 PM – 7:30 PM)">🌅 Today Evening (6:00 PM – 7:30 PM)</option>
              <option value="Tomorrow Morning (8:00 AM – 9:30 AM)">☀️ Tomorrow Morning (8:00 AM – 9:30 AM)</option>
            </select>
          </div>

          {/* Delivery Note */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#385535', marginBottom: '6px' }}>
              Delivery Instructions (Optional):
            </label>
            <input
              type="text"
              className="field"
              style={{
                margin: 0,
                padding: '11px 14px',
                fontSize: '12.5px',
                color: '#1b4a2d',
                width: '100%',
                borderRadius: '9px',
                border: '1.5px solid #d5e2ca',
                background: '#ffffff',
                boxSizing: 'border-box',
              }}
              placeholder="Delivery note (e.g. Ring bell twice, leave with guard)..."
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
            />
          </div>

          {/* Payment Method Selector */}
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#385535', marginBottom: '8px' }}>
              Payment Method:
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
              {(['UPI', 'Cash', 'Card'] as const).map((m) => {
                const isSelected = paymentMethod === m;
                return (
                  <button
                    key={m}
                    type="button"
                    style={{
                      padding: '11px 8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      borderRadius: '9px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                      border: isSelected ? '2px solid #285e3c' : '1.5px solid #d5e2ca',
                      background: isSelected ? '#285e3c' : '#ffffff',
                      color: isSelected ? '#ffffff' : '#334c32',
                      boxShadow: isSelected ? '0 2px 8px rgba(40,94,60,0.18)' : 'none',
                      transition: 'all 0.15s ease',
                    }}
                    onClick={() => setPaymentMethod(m)}
                  >
                    {m === 'UPI' ? '📲 UPI' : m === 'Cash' ? '💵 Cash' : '💳 Card'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Itemized Price Breakdown */}
          <div
            style={{
              borderTop: '1px solid #edf1e6',
              paddingTop: '14px',
              fontSize: '11.5px',
              color: '#52694b',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Item Subtotal ({totalItemCount} items)</span>
              <strong style={{ color: '#22482e' }}>₹{totalSubtotal}</strong>
            </div>
            {loyaltyDiscount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#276939', fontWeight: 600 }}>
                <span>Loyalty Neighbour Discount</span>
                <span>-₹{loyaltyDiscount}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Delivery Fee</span>
              <strong style={{ color: totalDeliveryFee === 0 ? '#276939' : '#22482e' }}>
                {totalDeliveryFee === 0 ? 'FREE' : `₹${totalDeliveryFee}`}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Applicable Taxes</span>
              <strong style={{ color: '#22482e' }}>₹{taxes}</strong>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '2px solid #285e3c',
                paddingTop: '12px',
                marginTop: '6px',
                fontSize: '17px',
                fontWeight: 800,
                color: '#1a482b',
              }}
            >
              <span>Total Payable</span>
              <span>₹{grandTotal}</span>
            </div>
          </div>

          {/* Submit Order Button */}
          <button
            className="primary"
            style={{
              width: '100%',
              padding: '15px',
              fontSize: '14px',
              fontWeight: 800,
              marginTop: '18px',
              borderRadius: '10px',
              letterSpacing: '0.3px',
              cursor: isPlacing ? 'not-allowed' : 'pointer',
            }}
            disabled={isPlacing}
            onClick={handleCheckout}
          >
            {isPlacing ? '⏳ Placing Order...' : `Place Order (₹${grandTotal})`}
          </button>
        </div>
      </div>
    </div>
  );
}
