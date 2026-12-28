import { useEffect, useState } from 'react';
import { getCustomerBillApi, type BillDocDto } from '../../../data/billingApi';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';
import { Badge, Button, ButtonRow, Card, Modal } from '../../../ui';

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
    <Modal onClose={onClose} title={t('payment.customerTitle')} testId="customer-payment-modal">
      <div className="ui-stack ui-stack--md">
        <p className="ui-text-muted ui-text-center">
          {t('payment.customerSub', { shop: bill.shopName })}
        </p>

        <div className="ui-kpi-value ui-text-center">
          {formatRupeesFromPaise(bill.totalPaise)}
        </div>

        {qrPayload ? (
          <Card data-testid="customer-payment-qr">
            <div className="ui-stack ui-stack--sm ui-text-center">
              <LocalQrCode value={qrPayload} size={185} ariaLabel={t('payment.qrAria')} />
              {expiresMs && (
                <div>
                  <Badge tone={isExpired ? 'danger' : 'success'}>
                    {isExpired ? t('payment.qrExpired') : t('payment.expiresIn', { mins, secs })}
                  </Badge>
                </div>
              )}
              <ButtonRow>
                <a
                  href={qrPayload}
                  className="ui-btn ui-btn--primary ui-btn--full"
                  data-testid="customer-upi-deeplink"
                >
                  {t('payment.payWithUpiBtn', { amount: formatRupeesFromPaise(bill.totalPaise) })}
                </a>
                <Button variant="secondary" onClick={() => void handleCopyUpi()}>
                  {t('payment.copyUpiBtn')}
                </Button>
              </ButtonRow>
            </div>
          </Card>
        ) : (
          <Card>
            <p className="ui-text-muted">{t('payment.noQrYet')}</p>
          </Card>
        )}

        <div data-testid="customer-payment-waiting-note" className="ui-banner ui-banner--warning">
          ⏳ {t('payment.waitingVerify')}
        </div>
      </div>
    </Modal>
  );
}
