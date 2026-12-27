import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import {
  createWholesaleCounterBillApi,
  fetchWholesalerDashboardApi,
  lookupWholesaleBuyerApi,
  type WholesaleBuyerLookupDto,
  type WholesalerDashboardDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';

export function WholesalerCreateBillPage() {
  const { notify } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();

  const [inv, setInv] = useState<WholesalerDashboardDto['inventory']>([]);
  const [lookupInput, setLookupInput] = useState('');
  const [buyer, setBuyer] = useState<WholesaleBuyerLookupDto | null>(null);
  const [orderKind, setOrderKind] = useState<'counter' | 'raw'>('counter');
  const [rawBuyerName, setRawBuyerName] = useState('');
  const [rawBuyerPhone, setRawBuyerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'pay_later'>('cash');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  const loadInv = useCallback(async () => {
    try {
      const dash = await fetchWholesalerDashboardApi();
      setInv(dash.inventory || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadInv();
  }, [loadInv]);

  const handleLookup = async () => {
    const val = lookupInput.trim();
    if (!val) return;
    setBusy(true);
    try {
      const res = await lookupWholesaleBuyerApi(
        val.startsWith('OOKBIZ:') || val.length > 18 ? { qrToken: val } : { phone: val },
      );
      setBuyer(res);
      setOrderKind('counter');
      notify(`Matched buyer: ${res.storeName}`);
    } catch (err) {
      setBuyer(null);
      notify(err instanceof Error ? err.message : 'Buyer not found');
    } finally {
      setBusy(false);
    }
  };

  const selectedItems = Object.entries(qtyMap)
    .filter(([, q]) => q > 0)
    .map(([invItemId, qty]) => ({ invItemId, qty }));

  const estTotalPaise = selectedItems.reduce((sum, line) => {
    const found = inv.find((i) => i.id === line.invItemId);
    return sum + (found ? found.unitPaise * line.qty : 0);
  }, 0);

  const handleSubmit = async () => {
    if (selectedItems.length === 0) {
      notify('Add at least one SKU to the bill.');
      return;
    }
    setBusy(true);
    try {
      const out = await createWholesaleCounterBillApi({
        buyerShopId: buyer?.buyerShopId || null,
        rawBuyerName: !buyer && rawBuyerName ? rawBuyerName : null,
        rawBuyerPhone: !buyer && rawBuyerPhone ? rawBuyerPhone : null,
        orderKind,
        paymentMethod,
        items: selectedItems,
      });
      notify(`Created ${out.orderKind} bill ${out.invNo || out.orderNo}`);
      navigate(`/wholesaler/orders/${encodeURIComponent(out.orderId)}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create wholesale bill');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="wholesaler-create-bill-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE POS</div>
          <h1>{t('wsBill.heading')}</h1>
        </div>
        <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders')}>
          {t('wsOrders.heading')}
        </button>
      </div>

      <div className="card" style={{ marginBottom: '12px' }}>
        <h3>1. Buyer (Business QR / Phone or Raw Walk-in)</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
          <input
            type="text"
            placeholder="Scan OOKBIZ:... QR token or 10-digit phone"
            value={lookupInput}
            onChange={(e) => setLookupInput(e.target.value)}
            style={{ flex: 1, minWidth: '220px' }}
            data-testid="ws-buyer-lookup-input"
          />
          <button type="button" className="outline" disabled={busy} onClick={() => void handleLookup()} data-testid="ws-buyer-lookup-btn">
            {t('wsBill.lookupBtn')}
          </button>
        </div>

        {buyer ? (
          <div style={{ marginTop: '10px', padding: '10px', background: '#f0fdf4', borderRadius: '8px' }} data-testid="ws-buyer-matched">
            <strong>{buyer.storeName}</strong> ({buyer.ownerName} · {buyer.phone})
            <div style={{ fontSize: '12px', color: '#166534' }}>
              GSTIN: {buyer.gstinCode || 'Unregistered'} · Prior orders: {buyer.totalOrders} · Unpaid: {formatRupees(buyer.unpaidPaise / 100)}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
            <input type="text" placeholder="Walk-in buyer name (optional)" value={rawBuyerName} onChange={(e) => setRawBuyerName(e.target.value)} />
            <input type="text" placeholder="Walk-in phone (optional)" value={rawBuyerPhone} onChange={(e) => setRawBuyerPhone(e.target.value)} />
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: '12px' }}>
        <h3>2. Bill Kind & Payment</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '8px' }}>
          <select value={orderKind} onChange={(e) => setOrderKind(e.target.value as 'counter' | 'raw')} data-testid="ws-order-kind-select">
            <option value="counter" disabled={!buyer}>Counter Tax Bill (syncs to buyer Purchases)</option>
            <option value="raw">Raw Memo (wholesaler ledger only)</option>
          </select>
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'upi' | 'pay_later')} data-testid="ws-pay-method-select">
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="pay_later">Pay Later / Credit</option>
          </select>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '12px' }}>
        <h3>3. Select Bulk SKUs</h3>
        <div className="stack" style={{ gap: '8px', marginTop: '8px' }}>
          {inv.map((item) => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div>
                <strong>{item.brandName} {item.itemName}</strong> ({item.packLabel}) · {formatRupees(item.unitPaise / 100)} · Stock {item.availableQty}
              </div>
              <input
                type="number"
                min="0"
                max={item.availableQty}
                value={qtyMap[item.id] ?? 0}
                onChange={(e) => setQtyMap((prev) => ({ ...prev, [item.id]: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))}
                style={{ width: '76px' }}
                data-testid={`ws-bill-qty-${item.id}`}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Est. Subtotal: {formatRupees(estTotalPaise / 100)}</strong>
        <button type="button" className="primary" disabled={busy || selectedItems.length === 0} onClick={() => void handleSubmit()} data-testid="ws-create-bill-submit">
          {t('wsBill.createBtn')}
        </button>
      </div>
    </div>
  );
}
