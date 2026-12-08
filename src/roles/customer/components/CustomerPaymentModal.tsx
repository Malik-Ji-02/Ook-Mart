import { useEffect, useState } from 'react';
import { getCustomerBillApi, type BillDocDto } from '../../../data/billingApi';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';

export function CustomerPaymentModal({
  bill: initialBill,
  onClose,
  onPaid,
}: {
  bill: BillDocDto;
  onClose: () => void;
  onPaid: (paidBill: BillDocDto) => void;
}) {
  const { notify, realtimeTick } = useAppContext();
  const { t, formatRupeesFromPaise } = useI18n();
  const [bill, setBill] = useState<BillDocDto>(initialBill);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setBill(initialBill);
  }, [initialBill]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Poll / react to SSE bill:paid & bill:updated events
  useEffect(() => {
    let cancelled = false;
    async function refreshBill() {
      try {
        const fresh = await getCustomerBillApi(bill.id);
        if (cancelled) return;
        setBill(fresh);
        if (fresh.billState === 'paid' || fresh.billState === 'closed') {
          onPaid(fresh);
        }
      } catch {
        // ignore transient polling failure
      }
    }
    void refreshBill();
    const timer = setInterval(() => {
      void refreshBill();
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [bill.id, realtimeTick]);

  const qrPayload = bill.activePayment?.qrPayload ?? null;
  const expiresMs = bill.activePayment?.expiresUtc ? Date.parse(bill.activePayment.expiresUtc) : null;
  const secLeft = expiresMs ? Math.max(0, Math.floor((expiresMs - nowMs) / 1000)) : 0;
  const isExpired = Boolean(expiresMs && secLeft === 0);
  const mins = String(Math.floor(secLeft / 60));
  const secs = String(secLeft % 60).padStart(2, '0');

  async function handleCopyUpi() {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      notify(t('payment.upiCopiedToast'));
    } catch {
      notify(t('payment.upiCopiedToast'));
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        data-testid="customer-payment-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '430px', textAlign: 'center' }}
      >
        <button type="button" className="close" onClick={onClose} aria-label={t('common.close')}>×</button>
        <h2 style={{ fontSize: '20px', color: '#1a492c', margin: '0 0 6px 0' }}>{t('payment.customerTitle')}</h2>
        <p style={{ fontSize: '12px', color: '#5c6e55', margin: '0 0 12px 0' }}>
          {t('payment.customerSub', { shop: bill.shopName })}
        </p>

        <div style={{ fontSize: '24px', fontWeight: 800, color: '#184a2a', marginBottom: '12px' }}>
          {formatRupeesFromPaise(bill.totalPaise)}
        </div>

        {qrPayload ? (
          <div data-testid="customer-payment-qr" style={{ background: '#ffffff', border: '1.5px solid #d5e2c6', borderRadius: '14px', padding: '16px', marginBottom: '12px' }}>
            <LocalQrCode value={qrPayload} size={185} ariaLabel={t('payment.qrAria')} />
            {expiresMs && (
              <div style={{ marginTop: '10px', fontSize: '12px', fontWeight: 700, color: isExpired ? '#b42318' : '#245836' }}>
                {isExpired ? t('payment.qrExpired') : t('payment.expiresIn', { mins, secs })}
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
              <a
                href={qrPayload}
                className="primary"
                data-testid="customer-upi-deeplink"
                style={{
                  flex: 1,
                  textDecoration: 'none',
                  padding: '9px 12px',
                  borderRadius: '9px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {t('payment.payWithUpiBtn', { amount: formatRupeesFromPaise(bill.totalPaise) })}
              </a>
              <button
                type="button"
                className="outline"
                onClick={() => void handleCopyUpi()}
                style={{ padding: '9px 12px', borderRadius: '9px', fontSize: '12px' }}
              >
                {t('payment.copyUpiBtn')}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ background: '#f7faf3', border: '1px solid #d9e5cc', borderRadius: '12px', padding: '14px', fontSize: '12px', color: '#586952', marginBottom: '12px' }}>
            {t('payment.noQrYet')}
          </div>
        )}

        <div
          data-testid="customer-payment-waiting-note"
          style={{
            background: '#fff8ea',
            border: '1px solid #eed295',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '11.5px',
            fontWeight: 600,
            color: '#7a510c',
          }}
        >
          ⏳ {t('payment.waitingVerify')}
        </div>
      </div>
    </div>
  );
}
