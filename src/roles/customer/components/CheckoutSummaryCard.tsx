export function CheckoutSummaryCard({
  fulfillment,
  setFulfillment,
  userAddress,
  scheduledSlot,
  setScheduledSlot,
  deliveryNotes,
  setDeliveryNotes,
  paymentMethod,
  setPaymentMethod,
  totalItemCount,
  totalSubtotal,
  loyaltyDiscount,
  totalDeliveryFee,
  taxes,
  grandTotal,
  isPlacing,
  onCheckout,
}: {
  fulfillment: 'Delivery' | 'Pickup';
  setFulfillment: (f: 'Delivery' | 'Pickup') => void;
  userAddress: string;
  scheduledSlot: string;
  setScheduledSlot: (s: string) => void;
  deliveryNotes: string;
  setDeliveryNotes: (s: string) => void;
  paymentMethod: 'UPI' | 'Cash' | 'Card';
  setPaymentMethod: (m: 'UPI' | 'Cash' | 'Card') => void;
  totalItemCount: number;
  totalSubtotal: number;
  loyaltyDiscount: number;
  totalDeliveryFee: number;
  taxes: number;
  grandTotal: number;
  isPlacing: boolean;
  onCheckout: () => void;
}) {
  return (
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
        onClick={onCheckout}
      >
        {isPlacing ? '⏳ Placing Order...' : `Place Order (₹${grandTotal})`}
      </button>
    </div>
  );
}
