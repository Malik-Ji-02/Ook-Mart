import React, { useState } from 'react';
import { DigitalBill, customerStore } from '../../../data/customerStore';

interface Props {
  onReorder: (items: { name: string; qty: number }[]) => void;
  notify: (msg: string) => void;
}

export default function DigitalBillsView({ onReorder, notify }: Props) {
  const [bills, setBills] = useState<DigitalBill[]>(() => customerStore.getBills());
  const [selectedBill, setSelectedBill] = useState<DigitalBill | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBills = bills.filter(
    (b) =>
      b.shopName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.date.includes(searchQuery)
  );

  const handlePrintOrPdf = (bill: DigitalBill) => {
    notify(`Printing receipt for ${bill.invoiceNumber}...`);
    window.print();
  };

  const handleShare = (bill: DigitalBill) => {
    const text = `Ook Mart Receipt: ${bill.shopName} - Invoice #${bill.invoiceNumber} for ₹${bill.total} on ${bill.date}.`;
    if (navigator.share) {
      navigator.share({ title: 'Ook Mart Digital Bill', text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      notify('Receipt summary copied to clipboard!');
    }
  };

  return (
    <div className="digital-bills-container">
      <div className="page-heading">
        <div>
          <span className="eyebrow">OFFLINE-FIRST DIGITAL RECEIPTS</span>
          <h1>Digital Bills & Invoices</h1>
          <p>Every in-store and online purchase with verified tax invoices, saved locally on your device.</p>
        </div>
      </div>

      {/* Search & Offline Badge Strip */}
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '18px' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <input
            type="text"
            className="field"
            style={{ margin: 0, padding: '10px 14px', fontSize: '12px' }}
            placeholder="Search by store name, invoice number, or date..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <span
          style={{
            background: '#e9f4de',
            color: '#2b633f',
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          📶 {bills.length} Bills Cached Offline
        </span>
      </div>

      {/* Bills List Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '25px' }}>
        {filteredBills.length === 0 ? (
          <div className="empty-state">
            <h2>No receipts match your search</h2>
            <p>Try searching for "Verma" or a specific date.</p>
          </div>
        ) : (
          filteredBills.map((bill) => (
            <div
              key={bill.id}
              style={{
                background: '#ffffff',
                border: '1.5px solid #e1e8d7',
                borderRadius: '12px',
                padding: '16px 18px',
                transition: 'box-shadow 0.2s',
                boxShadow: '0 2px 8px rgba(36, 75, 45, 0.04)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '14px', color: '#1c4a2f' }}>{bill.shopName}</strong>
                    <span
                      style={{
                        background: '#f2f6ee',
                        color: '#496b44',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '9px',
                        fontWeight: 700,
                      }}
                    >
                      {bill.paymentMethod}
                    </span>
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#808c75', marginTop: '3px' }}>
                    Invoice: <strong>{bill.invoiceNumber}</strong> · {bill.date} at {bill.time}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#255e3c' }}>₹{bill.total}</div>
                  <div style={{ fontSize: '9.5px', color: '#7e8d73' }}>+{bill.loyaltyPointsEarned} pts earned</div>
                </div>
              </div>

              {/* Items summary */}
              <div style={{ background: '#f8faf4', padding: '10px 12px', borderRadius: '8px', marginBottom: '12px' }}>
                {bill.items.map((it, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11px',
                      color: '#495e46',
                      padding: '3px 0',
                    }}
                  >
                    <span>
                      {it.name} ({it.size}) × {it.qty}
                    </span>
                    <strong style={{ color: '#264e33' }}>₹{it.price * it.qty}</strong>
                  </div>
                ))}
              </div>

              {/* Bill Action Buttons */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  className="outline"
                  style={{ padding: '7px 12px', fontSize: '10.5px' }}
                  onClick={() => setSelectedBill(bill)}
                >
                  📄 View Full Tax Invoice
                </button>
                <button
                  className="outline"
                  style={{ padding: '7px 12px', fontSize: '10.5px' }}
                  onClick={() => handlePrintOrPdf(bill)}
                >
                  🖨️ Download / Print PDF
                </button>
                <button
                  className="outline"
                  style={{ padding: '7px 12px', fontSize: '10.5px' }}
                  onClick={() => handleShare(bill)}
                >
                  ↗ Share Receipt
                </button>
                <button
                  className="primary"
                  style={{ padding: '7px 14px', fontSize: '10.5px', marginLeft: 'auto' }}
                  onClick={() => {
                    onReorder(bill.items.map((i) => ({ name: i.name, qty: i.qty })));
                    notify(`Added ${bill.items.length} items from ${bill.shopName} to cart!`);
                  }}
                >
                  🔁 Reorder Items
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Full Modal Invoice View */}
      {selectedBill && (
        <div className="modal-backdrop" onClick={() => setSelectedBill(null)}>
          <div className="modal invoice-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <button className="close" onClick={() => setSelectedBill(null)}>
              ×
            </button>

            <div style={{ textAlign: 'center', borderBottom: '1px dashed #d5e0cb', paddingBottom: '16px', marginBottom: '16px' }}>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#1d4c30' }}>{selectedBill.shopName}</div>
              <div style={{ fontSize: '10.5px', color: '#728169', marginTop: '4px' }}>{selectedBill.shopAddress}</div>
              <div style={{ fontSize: '10px', color: '#728169' }}>
                GSTIN: <strong>{selectedBill.shopGst}</strong> · Phone: {selectedBill.shopPhone}
              </div>
              <div
                style={{
                  display: 'inline-block',
                  marginTop: '10px',
                  background: '#f2f6ee',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#2a5f3d',
                }}
              >
                TAX INVOICE #{selectedBill.invoiceNumber}
              </div>
            </div>

            <div style={{ fontSize: '11px', color: '#68775f', marginBottom: '12px' }}>
              Date: <strong>{selectedBill.date}</strong> · Time: <strong>{selectedBill.time}</strong>
            </div>

            {/* Line items table */}
            <div style={{ borderTop: '1px solid #e2e9d8', borderBottom: '1px solid #e2e9d8', padding: '10px 0', marginBottom: '14px' }}>
              {selectedBill.items.map((it, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', padding: '4px 0' }}>
                  <span>
                    {it.name} <small style={{ color: '#88957e' }}>({it.size})</small> × {it.qty}
                  </span>
                  <strong>₹{it.price * it.qty}</strong>
                </div>
              ))}
            </div>

            {/* Subtotals & Taxes */}
            <div style={{ fontSize: '11px', color: '#627359', display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span>
                <span>₹{selectedBill.subtotal}</span>
              </div>
              {selectedBill.discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#387342' }}>
                  <span>Loyalty & Merchant Discount</span>
                  <span>-₹{selectedBill.discount}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Delivery & Handling</span>
                <span>{selectedBill.deliveryFee === 0 ? 'FREE' : `₹${selectedBill.deliveryFee}`}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Applicable GST/Taxes</span>
                <span>₹{selectedBill.taxes}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  borderTop: '1.5px solid #285e3c',
                  paddingTop: '8px',
                  fontSize: '15px',
                  fontWeight: 800,
                  color: '#1d4a2f',
                }}
              >
                <span>Grand Total</span>
                <span>₹{selectedBill.total}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="primary" style={{ flex: 1, padding: '11px' }} onClick={() => handlePrintOrPdf(selectedBill)}>
                Print / Save PDF
              </button>
              <button className="outline" style={{ padding: '11px 18px' }} onClick={() => setSelectedBill(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

