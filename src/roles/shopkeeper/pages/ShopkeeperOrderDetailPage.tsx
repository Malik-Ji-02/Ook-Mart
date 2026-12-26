import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import {
  closeShopBillApi,
  getShopBillApi,
  patchShopBillApi,
  rejectShopBillApi,
  verifyShopBillApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { ShopkeeperDeliveryPanel } from '../components/ShopkeeperDeliveryPanel';
import { ShopkeeperPaymentModal } from '../components/ShopkeeperPaymentModal';
import { PaymentSuccessReceiptModal } from '../../customer/components/PaymentSuccessReceiptModal';

export function ShopkeeperOrderDetailPage() {
  const { billId } = useParams<{ billId: string }>();
  const navigate = useNavigate();
  const { realtimeTick, notify } = useAppContext();
  const { t, formatPaise, formatIstDate } = useI18n();

  const [bill, setBill] = useState<BillDocDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qtyEdits, setQtyEdits] = useState<Record<string, number>>({});
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

  const loadBill = async () => {
    if (!billId) return;
    try {
      const data = await getShopBillApi(billId);
      setBill(data);
      const nextEdits: Record<string, number> = {};
      for (const l of data.lines) nextEdits[l.invItemId] = l.qty;
      setQtyEdits(nextEdits);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('shopOrders.notFound'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBill();
  }, [billId, realtimeTick]);

  if (loading) return <p style={{ padding: '16px', fontSize: '13px' }}>{t('common.loading')}</p>;
  if (error || !bill) {
    return (
      <div style={{ padding: '16px' }}>
        <p style={{ color: '#a52f2f', fontSize: '13px' }}>{error || t('shopOrders.notFound')}</p>
        <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders')}>
          {t('shopOrders.backToOrders')}
        </button>
      </div>
    );
  }

  const isEditable = bill.billState === 'draft' || bill.billState === 'submitted' || bill.billState === 'verified';
  const isPaidOrClosed = bill.billState === 'paid' || bill.billState === 'closed';

  const handleSaveQty = async () => {
    const items = bill.lines
      .map((l) => ({ invItemId: l.invItemId, qty: qtyEdits[l.invItemId] ?? l.qty }))
      .filter((x) => x.qty > 0);
    if (items.length === 0) {
      notify(t('shopOrders.emptyItemsError'));
      return;
    }
    setBusy(true);
    try {
      const updated = await patchShopBillApi(bill.id, { items });
      setBill(updated);
      notify(t('shopOrders.savedEditsToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopOrders.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async () => {
    setBusy(true);
    try {
      const updated = await verifyShopBillApi(bill.id);
      setBill(updated);
      notify(t('shopOrders.verifiedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopOrders.verifyError'));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      const updated = await rejectShopBillApi(bill.id, rejectReason.trim() || 'Rejected by shopkeeper');
      setBill(updated);
      notify(t('shopOrders.rejectedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopOrders.rejectError'));
    } finally {
      setBusy(false);
    }
  };

  const handleCloseBill = async () => {
    setBusy(true);
    try {
      const updated = await closeShopBillApi(bill.id);
      setBill(updated);
      notify(t('shopOrders.closedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopOrders.closeError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="shopkeeper-order-detail">
      <div style={{ marginBottom: '12px' }}>
        <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders')}>
          ← {t('shopOrders.backToOrders')}
        </button>
      </div>

      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginBottom: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', color: '#1a492c' }}>
              {bill.billNo || `#${bill.id.slice(0, 8)}`}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#5c6e53' }}>
              {bill.originKind === 'walk_in' ? t('shopOrders.originWalkIn') : t('shopOrders.originCustomer')} · {bill.fulfillMode} · {bill.billCat.toUpperCase()}
            </p>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#6b7a62' }}>
              {formatIstDate(bill.createdUtc)}{bill.custPhone ? ` · ${bill.custPhone}` : ''}
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span className="status">{bill.billState}</span>
            <div style={{ fontSize: '20px', fontWeight: 700, color: '#1a492c', marginTop: '4px' }}>
              {formatPaise(bill.totalPaise)}
            </div>
          </div>
        </div>

        {isPaidOrClosed && (
          <div style={{ marginTop: '10px', padding: '8px 10px', borderRadius: '8px', background: '#f2f7ee', fontSize: '12px', color: '#264d2c' }}>
            {t('shopOrders.immutableNotice')}
          </div>
        )}
      </section>

      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginBottom: '14px' }}>
        <strong style={{ display: 'block', fontSize: '14px', color: '#1a492c', marginBottom: '10px' }}>
          {t('shopOrders.lineItemsTitle')}
        </strong>
        <div style={{ display: 'grid', gap: '8px' }}>
          {bill.lines.map((line) => (
            <div
              key={line.id}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', borderBottom: '1px solid #eef3e8', paddingBottom: '8px', flexWrap: 'wrap' }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '13px', color: '#213522' }}>{line.itemTitle}</div>
                <div style={{ fontSize: '11.5px', color: '#617257' }}>
                  {formatPaise(line.unitSellPaise)} × {line.qty}
                  {bill.billCat === 'gst' && line.gstBps ? ` · GST ${(line.gstBps / 100).toFixed(0)}%` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isEditable && (
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={qtyEdits[line.invItemId] ?? line.qty}
                    onChange={(e) => setQtyEdits((prev) => ({ ...prev, [line.invItemId]: Math.max(0, Math.trunc(Number(e.target.value) || 0)) }))}
                    style={{ width: '64px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cdd9bf' }}
                  />
                )}
                <strong style={{ fontSize: '13.5px', color: '#1a492c' }}>{formatPaise(line.lineTotPaise)}</strong>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '12px', display: 'grid', gap: '4px', fontSize: '12.5px', color: '#394f37' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('pos.subtotalLabel')}</span>
            <span>{formatPaise(bill.subtotalPaise)}</span>
          </div>
          {bill.discPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#236634' }}>
              <span>{t('pos.discountLabel')}</span>
              <span>-{formatPaise(bill.discPaise)}</span>
            </div>
          )}
          {bill.billCat === 'gst' && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('pos.gstLabel')}</span>
              <span>{formatPaise(bill.cgstPaise + bill.sgstPaise + bill.igstPaise + bill.delivTaxPaise)}</span>
            </div>
          )}
          {bill.delivFeePaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('pos.deliveryFeeLabel')}</span>
              <span>{formatPaise(bill.delivFeePaise)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '14px', borderTop: '1px solid #dce5cf', paddingTop: '6px' }}>
            <span>{t('pos.totalLabel')}</span>
            <span>{formatPaise(bill.totalPaise)}</span>
          </div>
        </div>
      </section>

      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {isEditable && (
            <button type="button" className="outline" disabled={busy} onClick={() => void handleSaveQty()}>
              {t('shopOrders.saveEditsBtn')}
            </button>
          )}
          {bill.billState === 'submitted' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void handleVerify()}>
              {t('pos.verifyBtn')}
            </button>
          )}
          {(bill.billState === 'verified' || bill.billState === 'payment_pending') && (
            <button type="button" className="primary" disabled={busy} onClick={() => setShowPay(true)}>
              {t('pos.payQrBtn')}
            </button>
          )}
          {bill.billState === 'paid' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void handleCloseBill()}>
              {t('shopOrders.closeBillBtn')}
            </button>
          )}
          {isPaidOrClosed && (
            <button type="button" className="outline" onClick={() => setShowReceipt(true)}>
              {t('ledger.colReceipt')}
            </button>
          )}
        </div>

        {isEditable && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder={t('shopOrders.rejectPlaceholder')}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <button type="button" className="outline" disabled={busy} onClick={() => void handleReject()} style={{ color: '#a52f2f', borderColor: '#e5b8b8' }}>
              {t('shopOrders.rejectBtn')}
            </button>
          </div>
        )}
      </section>

      {isPaidOrClosed && bill.fulfillMode === 'delivery' && (
        <div style={{ marginTop: '14px' }}>
          <ShopkeeperDeliveryPanel realtimeTick={realtimeTick} notify={notify} />
        </div>
      )}

      {showPay && (
        <ShopkeeperPaymentModal
          bill={bill}
          onClose={() => setShowPay(false)}
          onPaid={(paidBill) => {
            setBill(paidBill);
            setShowPay(false);
            setShowReceipt(true);
          }}
        />
      )}

      {showReceipt && (
        <PaymentSuccessReceiptModal
          bill={bill}
          onClose={() => setShowReceipt(false)}
          notify={notify}
          showAdPlaceholder={false}
        />
      )}
    </div>
  );
}
