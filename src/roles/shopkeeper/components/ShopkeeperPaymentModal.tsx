import { useEffect, useRef, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  confirmShopPaymentApi,
  createShopPaymentQrApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';
import { Badge, Button, ButtonRow, Card, Modal, TextField } from '../../../ui';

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
    <Modal
      onClose={onClose}
      title={t('payment.collectTitle', { amount: formatPaise(bill.totalPaise) })}
      testId="shopkeeper-payment-modal"
    >
      <div className="ui-stack">
        <p className="ui-page-sub">{t('pos.upiNote')}</p>

        {bill.billState === 'payment_pending' && qrPayload ? (
          <Card className="ui-stack-sm">
            <LocalQrCode value={qrPayload} size={180} ariaLabel={t('payment.qrAria')} />
            <Badge tone={isExpired ? 'danger' : 'success'}>
              {isExpired ? t('payment.qrExpired') : t('payment.expiresIn', { mins, secs })}
            </Badge>
            <ButtonRow align="start">
              <Button variant="secondary" onClick={() => { void handleCopyUpi(); }}>
                {t('payment.copyUpiBtn')}
              </Button>
              {isExpired && (
                <Button variant="secondary" loading={busy} onClick={() => { void handleGenerateQr(); }} data-testid="shop-regenerate-qr-btn">
                  {t('payment.regenerateQrBtn')}
                </Button>
              )}
            </ButtonRow>
          </Card>
        ) : (
          <Button variant="primary" fullWidth loading={busy} onClick={() => { void handleGenerateQr(); }} data-testid="shop-generate-qr-btn">
            {t('payment.generateQrBtn', { amount: formatPaise(bill.totalPaise) })}
          </Button>
        )}

        {confirmDialogOpen ? (
          <Card className="ui-stack-sm">
            <div className="ui-field-label">
              {t('payment.confirmStepPrompt', { amount: formatPaise(bill.totalPaise) })}
            </div>
            <TextField
              label={t('payment.utrPlaceholder')}
              placeholder={t('payment.utrPlaceholder')}
              value={utrRef}
              onChange={(e) => setUtrRef(e.target.value)}
              data-testid="shop-utr-input"
            />
            <ButtonRow>
              <Button variant="secondary" onClick={() => setConfirmDialogOpen(false)}>
                {t('payment.cancelBtn')}
              </Button>
              <Button variant="primary" loading={busy} onClick={() => { void handleConfirm('upi_qr'); }} data-testid="shop-confirm-upi-btn">
                {t('payment.confirmUpiBtn')}
              </Button>
            </ButtonRow>
          </Card>
        ) : (
          <ButtonRow>
            {bill.billState === 'payment_pending' && (
              <Button variant="primary" disabled={busy || isExpired} onClick={() => setConfirmDialogOpen(true)} data-testid="shop-payment-received-btn">
                {t('payment.receivedBtn')}
              </Button>
            )}
            <Button variant="secondary" loading={busy} onClick={() => { void handleConfirm('cash'); }} data-testid="shop-confirm-cash-btn">
              {t('pos.cashPaidBtn')}
            </Button>
          </ButtonRow>
        )}
      </div>
    </Modal>
  );
}
