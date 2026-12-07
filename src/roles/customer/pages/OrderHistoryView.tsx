import React, { useState } from 'react';
import { CustomerOrder, customerStore } from '../../../data/customerStore';

interface Props {
  onReorder: (items: { name: string; qty: number }[]) => void;
  notify: (msg: string) => void;
  onViewInvoice?: (orderNumber: string) => void;
}

// MOCK: replaced in WP-7c/WP-8c (server bill & delivery states)
const ORDER_STEPS = [
  'Order placed',
  'Waiting for shop confirmation',
  'Confirmed',
  'Preparing order',
  'Ready for pickup',
  'Out for delivery',
  'Delivered',
];

export default function OrderHistoryView({ onReorder, notify, onViewInvoice }: Props) {
  const [orders, setOrders] = useState<CustomerOrder[]>(() => customerStore.getOrders());
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(orders[0] || null);

  const getStepIndex = (status: string) => {
    const idx = ORDER_STEPS.indexOf(status);
    return idx >= 0 ? idx : 0;
  };

  return (
    <div className="order-history-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">LIVE TRACKING & OFFLINE ARCHIVE</span>
          <h1>Your Orders & Live Tracking</h1>
          <p>Real-time delivery progress and complete purchase archive preserved offline.</p>
        </div>
      </div>

      <div className="order-history-grid">
        {/* Order Selector List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '12px', color: '#394d36' }}>Active & Past Orders ({orders.length})</strong>
          {orders.map((ord) => {
            const isSelected = selectedOrder?.id === ord.id;
            const isOutForDelivery = ord.status === 'Out for delivery';
            return (
              <div
                key={ord.id}
                onClick={() => setSelectedOrder(ord)}
                style={{
                  background: isSelected ? '#f2f7ec' : '#ffffff',
                  border: isSelected ? '2px solid #578647' : '1px solid #e2e8da',
                  borderRadius: '11px',
                  padding: '14px 16px',
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  boxShadow: isSelected ? '0 3px 12px rgba(40,94,60,0.08)' : 'none',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <strong style={{ fontSize: '13px', color: '#1c4a2f' }}>#{ord.orderNumber}</strong>
                  <span
                    style={{
                      background: isOutForDelivery ? '#dcf3d9' : ord.status === 'Delivered' ? '#eaf0e4' : '#fff3dc',
                      color: isOutForDelivery ? '#1b5e28' : ord.status === 'Delivered' ? '#44683a' : '#9c6615',
                      padding: '3px 8px',
                      borderRadius: '5px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                    }}
                  >
                    {isOutForDelivery ? '🚀 Out for Delivery' : ord.status}
                  </span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#334830', fontWeight: 600 }}>{ord.shopName}</div>
                <div style={{ fontSize: '10px', color: '#7e8a75', marginTop: '4px' }}>
                  {ord.date} · {ord.items.length} items · <strong>₹{ord.total}</strong>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Order Detail & Live Timeline */}
        {selectedOrder && (
          <div
            style={{
              background: '#ffffff',
              border: '1.5px solid #dce5cf',
              borderRadius: '14px',
              padding: '22px',
              boxShadow: '0 4px 18px rgba(36, 75, 45, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #edf2e5', paddingBottom: '14px', marginBottom: '16px' }}>
              <div>
                <span style={{ fontSize: '10px', color: '#7c8a73', letterSpacing: '0.8px', fontWeight: 700 }}>ORDER DETAILS</span>
                <h2 style={{ fontSize: '18px', color: '#1b4a2d', margin: '3px 0 0 0' }}>#{selectedOrder.orderNumber}</h2>
                <div style={{ fontSize: '11px', color: '#55694f', marginTop: '2px' }}>
                  Ordered from <strong>{selectedOrder.shopName}</strong>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#255e3c' }}>₹{selectedOrder.total}</div>
                <div style={{ fontSize: '10px', color: '#819177' }}>{selectedOrder.paymentMethod}</div>
              </div>
            </div>

            {/* Visual 8-Stage Progress Stepper */}
            <div style={{ background: '#f8faf4', padding: '16px', borderRadius: '10px', marginBottom: '18px' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#2c5b38', marginBottom: '12px' }}>
                📍 Live Order Lifecycle
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {ORDER_STEPS.map((stepName, sIdx) => {
                  const currentIdx = getStepIndex(selectedOrder.status);
                  const isPassed = sIdx <= currentIdx;
                  const isCurrent = sIdx === currentIdx;
                  return (
                    <div key={stepName} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          background: isPassed ? '#2e6b41' : '#e0e7d7',
                          color: '#ffffff',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '10px',
                          fontWeight: 700,
                        }}
                      >
                        {isPassed ? '✓' : sIdx + 1}
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: isCurrent ? 800 : isPassed ? 600 : 400,
                          color: isCurrent ? '#19492a' : isPassed ? '#3b5434' : '#9aa690',
                        }}
                      >
                        {stepName}
                        {isCurrent && ' (Current Status)'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Delivery Partner Card (if Out for delivery) */}
            {selectedOrder.deliveryPerson && (
              <div
                style={{
                  background: '#f2f8ec',
                  border: '1.5px solid #cfe0bf',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '18px',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: '#285e3c',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '14px',
                  }}
                >
                  🛵
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#1f4c2e' }}>
                    {selectedOrder.deliveryPerson.name} (Delivery Fleet)
                  </div>
                  <div style={{ fontSize: '10px', color: '#687b5d' }}>
                    Vehicle: {selectedOrder.deliveryPerson.vehicle} · ETA: <strong>12-15 mins</strong>
                  </div>
                </div>
                <a
                  href={`tel:${selectedOrder.deliveryPerson.phone}`}
                  className="primary"
                  style={{ padding: '8px 12px', fontSize: '10px', textDecoration: 'none' }}
                  onClick={() => notify(`Calling rider ${selectedOrder.deliveryPerson?.name}...`)}
                >
                  📞 Call Rider
                </a>
              </div>
            )}

            {/* Destination Address */}
            <div style={{ fontSize: '11px', color: '#5b6f52', marginBottom: '14px' }}>
              <div>Delivery Address: <strong>{selectedOrder.customerAddress}</strong></div>
              {selectedOrder.deliveryNotes && (
                <div style={{ marginTop: '4px', fontStyle: 'italic', color: '#7c8e73' }}>
                  Note: "{selectedOrder.deliveryNotes}"
                </div>
              )}
            </div>

            {/* Items summary */}
            <div style={{ borderTop: '1px solid #edf1e6', paddingTop: '12px', marginBottom: '16px' }}>
              <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#274f32', marginBottom: '8px' }}>
                Items Ordered:
              </div>
              {selectedOrder.items.map((it, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#445b41', padding: '3px 0' }}>
                  <span>
                    {it.name} ({it.size}) × {it.qty}
                  </span>
                  <strong>₹{it.price * it.qty}</strong>
                </div>
              ))}
            </div>

            {/* Order Actions */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                className="primary"
                style={{ flex: 1, padding: '10px' }}
                onClick={() => {
                  onReorder(selectedOrder.items.map((i) => ({ name: i.name, qty: i.qty })));
                  notify(`Added all items from #${selectedOrder.orderNumber} to cart!`);
                }}
              >
                🔁 Reorder This Basket
              </button>
              <button
                className="outline"
                style={{ padding: '10px 14px' }}
                onClick={() => notify(`Connecting to store hotline (${selectedOrder.shopPhone})...`)}
              >
                📞 Contact Shop
              </button>
              {onViewInvoice && (
                <button
                  className="outline"
                  style={{ padding: '10px 14px' }}
                  onClick={() => onViewInvoice(selectedOrder.orderNumber)}
                >
                  📄 Invoice
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

