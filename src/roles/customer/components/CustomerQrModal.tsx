import React, { useEffect, useState } from 'react';
import { fetchQrTokenApi, getAccessToken, rotateQrTokenApi } from '../../../app/authClient';
import { customerStore } from '../../../data/customerStore';

interface Props {
  customerName: string;
  onClose: () => void;
  onSimulateScanSuccess?: (message: string) => void;
}

export default function CustomerQrModal({ customerName, onClose, onSimulateScanSuccess }: Props) {
  const [qrToken, setQrToken] = useState(customerStore.getQrToken());
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'success'>('idle');

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    fetchQrTokenApi()
      .then((res) => {
        if (!cancelled && res.tokenCode) setQrToken(res.tokenCode);
      })
      .catch(() => {
        // fallback cleanly if session cannot fetch QR
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    if (getAccessToken()) {
      try {
        const res = await rotateQrTokenApi();
        setQrToken(res.tokenCode);
        return;
      } catch {
        // fallback below only if unauthenticated
      }
    }
    const refreshed = customerStore.refreshQrToken();
    setQrToken(refreshed);
  };

  // MOCK: replaced in WP-7b (shopkeeper POS scanner creates server bill)
  const handleSimulateScan = () => {
    setScanState('scanning');
    setTimeout(() => {
      // Simulate shopkeeper POS scan
      const mockBill = {
        id: `bill-offline-${Date.now()}`,
        invoiceNumber: `INV-OFFLINE-${Math.floor(1000 + Math.random() * 9000)}`,
        shopId: 'panipat-verma-kirana',
        shopName: 'Verma Kirana & General Store',
        shopAddress: 'Near Shivaji Stadium, Model Town, Panipat',
        shopPhone: '+91 98120 44521',
        shopGst: '06AAAAA0000A1Z5',
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        items: [
          { name: 'Vita Full Cream Milk', size: '500 ml', qty: 2, price: 33 },
          { name: 'Tata Salt Vaccum Evaporated', size: '1 kg', qty: 1, price: 28 },
        ],
        subtotal: 94,
        discount: 0,
        deliveryFee: 0,
        taxes: 5,
        total: 99,
        paymentMethod: 'UPI' as const,
        isOfflineSynced: true,
        loyaltyPointsEarned: 15,
      };

      customerStore.saveBill(mockBill);
      customerStore.addPoints(15);
      setScanState('success');
      if (onSimulateScanSuccess) {
        onSimulateScanSuccess('Shopkeeper scanned QR! Digital bill attached & +15 loyalty points credited.');
      }
    }, 1200);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal qr-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px', textAlign: 'center' }}>
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div style={{ display: 'inline-flex', padding: '10px 16px', background: '#eaf4e1', borderRadius: '20px', color: '#275d3a', fontWeight: 700, fontSize: '11px', marginBottom: '14px' }}>
          📱 CUSTOMER PRIVACY QR
        </div>

        <h2 style={{ fontSize: '20px', color: '#1a472d', margin: '0 0 6px 0' }}>{customerName}</h2>
        <p style={{ color: '#7e8a74', fontSize: '11px', margin: '0 0 16px 0' }}>
          Show this QR code at checkout in any local Panipat partner store.
        </p>

        {/* QR Code Container */}
        <div
          style={{
            background: '#ffffff',
            border: '2px solid #d9e5cf',
            borderRadius: '16px',
            padding: '24px',
            display: 'inline-block',
            boxShadow: '0 8px 30px rgba(36, 75, 45, 0.08)',
            marginBottom: '16px',
          }}
        >
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
              `OOK-PASS:${qrToken}:CUSTOMER`
            )}`}
            alt="Customer QR Code"
            style={{ width: '180px', height: '180px', display: 'block', margin: '0 auto' }}
          />
          <div
            style={{
              marginTop: '12px',
              fontFamily: 'monospace',
              fontSize: '13px',
              fontWeight: 700,
              color: '#265a39',
              background: '#f2f6ee',
              padding: '6px 12px',
              borderRadius: '6px',
              letterSpacing: '1px',
            }}
          >
            {qrToken}
          </div>
        </div>

        {/* Privacy Assurance Banner */}
        <div
          style={{
            background: '#f5f7ee',
            border: '1px solid #dce4d1',
            borderRadius: '10px',
            padding: '12px',
            textAlign: 'left',
            fontSize: '10.5px',
            color: '#55694c',
            lineHeight: '1.6',
            marginBottom: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#285e3c', fontWeight: 700, marginBottom: '4px' }}>
            <span>🔒</span> Zero-Knowledge Privacy Shield
          </div>
          This QR only sends an authorized billing token. It <strong>never</strong> reveals your mobile number, home address, or personal shopping history to the merchant’s scanner.
        </div>

        {/* Interactive POS scan simulation button */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            className="primary"
            style={{ width: '100%', padding: '12px' }}
            disabled={scanState === 'scanning'}
            onClick={handleSimulateScan}
          >
            {scanState === 'scanning'
              ? '⏳ Shopkeeper Scanning...'
              : scanState === 'success'
              ? '✓ Scanned & Bill Attached!'
              : '⚡ Test In-Store POS Scan'}
          </button>

          <button className="outline" style={{ width: '100%', padding: '10px' }} onClick={handleRefresh}>
            🔄 Refresh Token
          </button>
        </div>
      </div>
    </div>
  );
}

