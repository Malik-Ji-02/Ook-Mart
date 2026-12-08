import { useEffect, useRef, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  confirmShopPaymentApi,
  createShopPaymentQrApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';

export function ShopkeeperPaymentModal({
  bill: initialBill,
  onClose,
  onPaid,
}: {
  bill: BillDocDto;
  onClose: () => void;
  onPaid: (paidBill: BillDocDto) => void;
}) {
  const { notify } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [bill, setBill] = useState<BillDocDto>(initialBill);
  const [utrRef, setUtrRef] = useState('');
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setBill(initialBill);
  }, [initialBill]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const qrPayload = bill.activePayment?.qrPayload ?? null;
  const expiresMs = bill.activePayment?.expiresUtc ? Date.parse(bill.activePayment.expiresUtc) : null;
  const secLeft = expiresMs ? Math.max(0, Math.floor((expiresMs - nowMs) / 1000)) : 0;
  const isExpired = Boolean(expiresMs && secLeft === 0);
  const mins = String(Math.floor(secLeft / 60));
  const secs = String(secLeft % 60).padStart(2, '0');

  const handleGenerateQr = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      const updated = await createShopPaymentQrApi(bill.id);
      setBill(updated);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
    } catch {
      // ignore clipboard restrictions
    }
    notify(t('payment.upiCopiedToast'));
  };

  const handleConfirm = async (method: 'upi_qr' | 'cash') => {
    if (inFlightRef.current || busy) return;
    inFlightRef.current = true;
    setBusy(true);
    try {
      const paid = await confirmShopPaymentApi(bill.id, {
        amountPaise: bill.totalPaise,
        method,
        utrRef: method === 'upi_qr' ? (utrRef.trim() || null) : null,
      });
      notify(t('payment.confirmedToast', { billNo: paid.billNo || paid.id.slice(0, 8) }));
      onPaid(paid);
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        data-testid="shopkeeper-payment-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '430px', textAlign: 'center' }}
      >
        <button type="button" className="close" onClick={onClose} aria-label={t('common.close')}>×</button>
        <h2 style={{ fontSize: '19px', color: '#1a492c', margin: '0 0 6px 0' }}>
          {t('payment.collectTitle', { amount: formatPaise(bill.totalPaise) })}
        </h2>
        <p style={{ fontSize: '11.5px', color: '#617257', margin: '0 0 12px 0' }}>
          {t('pos.upiNote')}
        </p>

        {bill.billState === 'payment_pending' && qrPayload ? (
          <div style={{ background: '#fff', border: '1.5px solid #d5e2c6', borderRadius: '14px', padding: '16px', marginBottom: '12px' }}>
            <LocalQrCode value={qrPayload} size={180} ariaLabel={t('payment.qrAria')} />
            <div style={{ marginTop: '10px', fontSize: '12px', fontWeight: 700, color: isExpired ? '#b42318' : '#245836' }}>
              {isExpired ? t('payment.qrExpired') : t('payment.expiresIn', { mins, secs })}
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="outline"
                onClick={() => { void handleCopyUpi(); }}
                style={{ fontSize: '11.5px', padding: '6px 10px' }}
              >
                {t('payment.copyUpiBtn')}
              </button>
              {isExpired && (
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => { void handleGenerateQr(); }}
                  data-testid="shop-regenerate-qr-btn"
                  style={{ fontSize: '11.5px', padding: '6px 10px' }}
                >
                  {t('payment.regenerateQrBtn')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="primary wide"
            style={{ marginBottom: '12px' }}
            disabled={busy}
            onClick={() => { void handleGenerateQr(); }}
            data-testid="shop-generate-qr-btn"
          >
            {t('payment.generateQrBtn', { amount: formatPaise(bill.totalPaise) })}
          </button>
        )}

        {confirmDialogOpen ? (
          <div style={{ background: '#f6f9f1', border: '1px solid #d5e2c6', borderRadius: '10px', padding: '12px', textAlign: 'left', marginBottom: '10px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#1a492c', marginBottom: '6px' }}>
              {t('payment.confirmStepPrompt', { amount: formatPaise(bill.totalPaise) })}
            </div>
            <input
              className="field"
              style={{ margin: '0 0 8px 0', padding: '8px 10px' }}
              placeholder={t('payment.utrPlaceholder')}
              value={utrRef}
              onChange={(e) => setUtrRef(e.target.value)}
              data-testid="shop-utr-input"
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="primary"
                style={{ flex: 1 }}
                disabled={busy}
                onClick={() => { void handleConfirm('upi_qr'); }}
                data-testid="shop-confirm-upi-btn"
              >
                {t('payment.confirmUpiBtn')}
              </button>
              <button type="button" className="outline" onClick={() => setConfirmDialogOpen(false)}>
                {t('payment.cancelBtn')}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '8px' }}>
            {bill.billState === 'payment_pending' && (
              <button
                type="button"
                className="primary"
                style={{ flex: 1 }}
                disabled={busy || isExpired}
                onClick={() => setConfirmDialogOpen(true)}
                data-testid="shop-payment-received-btn"
              >
                {t('payment.receivedBtn')}
              </button>
            )}
            <button
              type="button"
              className="outline"
              style={{ flex: 1 }}
              disabled={busy}
              onClick={() => { void handleConfirm('cash'); }}
              data-testid="shop-confirm-cash-btn"
            >
              {t('pos.cashPaidBtn')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
