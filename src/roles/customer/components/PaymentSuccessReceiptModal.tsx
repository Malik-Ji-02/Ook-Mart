import { AdSlot } from '../../../components/ads/AdSlot';
import { getAdsConfig, type AllowedAdPlacement } from '../../../config/ads';
import type { BillDocDto } from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { Badge, Button, ButtonRow, Card, Modal } from '../../../ui';

interface Props {
  bill: BillDocDto;
  onClose: () => void;
  notify: (msg: string) => void;
  onReorder?: (items: { name: string; qty: number }[], bill?: BillDocDto) => void;
  showAdPlaceholder?: boolean;
}

export function PaymentSuccessReceiptModal({
  bill,
  onClose,
  notify,
  onReorder,
  showAdPlaceholder = false,
}: Props) {
  const { t, formatRupeesFromPaise, formatIstDate } = useI18n();
  const isGstBill = bill.billCat === 'gst';
  const payMethod = bill.activePayment?.payMethod === 'cash' ? 'Cash' : 'UPI';
  const utrRef = bill.activePayment?.utrRef;
  const invLabel = bill.billNo || `#${bill.id.slice(0, 8).toUpperCase()}`;

  function handlePrint() {
    notify(t('receipt.printingToast', { billNo: invLabel }));
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  function handleShare() {
    const text = `${bill.shopName} · ${invLabel} · ${formatRupeesFromPaise(bill.totalPaise)} (${formatIstDate(bill.paidUtc || bill.createdUtc)})`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({ title: `${bill.shopName} ${invLabel}`, text }).catch(() => {});
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    notify(t('receipt.shareCopiedToast'));
  }

  return (
    <Modal
      onClose={onClose}
      title={t('receipt.paidBadge')}
      testId="payment-success-receipt-modal"
      footer={(
        <ButtonRow className="no-print">
          <Button variant="primary" fullWidth onClick={handlePrint}>
            {t('receipt.printBtn')}
          </Button>
          <Button variant="secondary" onClick={handleShare}>
            {t('receipt.shareBtn')}
          </Button>
          {onReorder && (
            <Button
              variant="secondary"
              onClick={() => {
                onReorder(bill.lines.map((l) => ({ name: l.itemTitle, qty: l.qty })), bill);
                onClose();
              }}
            >
              {t('orders.reorderBtn')}
            </Button>
          )}
        </ButtonRow>
      )}
    >
      <div className="ui-stack ui-stack--md printable-receipt">
        <div className="ui-text-center ui-stack ui-stack--xs">
          <div>
            <Badge tone="success">✓ {t('receipt.paidBadge')} · {t('receipt.immutableNote')}</Badge>
          </div>
          <h3 className="ui-section-title">{bill.shopName}</h3>
          {bill.shopAddr && <p className="ui-text-muted">{bill.shopAddr}</p>}
          {isGstBill && bill.shopGstin && (
            <p className="ui-text-muted">
              {t('receipt.gstinLabel', { gstin: bill.shopGstin })}
              {bill.posStateCode ? ` · ${t('receipt.posLabel', { state: bill.posStateCode })}` : ''}
            </p>
          )}
          <div data-testid="receipt-title-badge">
            <Badge tone="info">{isGstBill ? t('receipt.titleTax') : t('receipt.titleLocal')} · {invLabel}</Badge>
          </div>
        </div>

        <div className="ui-row-between ui-text-muted">
          <span>{t('receipt.dateTimeLabel', { dt: formatIstDate(bill.paidUtc || bill.createdUtc) })}</span>
          <span>
            {t('receipt.paymentMethodLabel', { method: payMethod })}
            {utrRef ? ` (${t('receipt.utrLabel', { utr: utrRef })})` : ''}
          </span>
        </div>

        <Card>
          <strong>{t('receipt.fulfillmentLabel')}: </strong>
          {bill.fulfillMode === 'pickup'
            ? t('orders.fulfillmentPickup')
            : t('orders.fulfillmentDelivery', { addr: bill.dropAddr || '—' })}
        </Card>

        <div className="ui-stack ui-stack--xs">
          {bill.lines.map((line) => (
            <div key={line.id} className="ui-row-between">
              <div>
                <strong>
                  {line.itemTitle} × {line.qty}
                  {line.packLabel ? <small className="ui-text-muted"> ({line.packLabel})</small> : null}
                </strong>
                {isGstBill && line.hsnCode && (
                  <div className="ui-text-muted">
                    {t('receipt.hsnCol', { code: line.hsnCode, pct: (line.gstBps / 100).toFixed(1).replace(/\.0$/, '') })}
                  </div>
                )}
              </div>
              <strong>{formatRupeesFromPaise(line.lineTotPaise)}</strong>
            </div>
          ))}
        </div>

        <Card>
          <div className="ui-stack ui-stack--xs">
            <div className="ui-row-between">
              <span>{t('cart.subtotalLabel')}</span>
              <span>{formatRupeesFromPaise(bill.subtotalPaise)}</span>
            </div>
            {bill.tierDiscPaise > 0 && (
              <div className="ui-row-between">
                <span>{t('pos.tierDiscount')}</span>
                <span>−{formatRupeesFromPaise(bill.tierDiscPaise)}</span>
              </div>
            )}
            {bill.discPaise > 0 && (
              <div className="ui-row-between">
                <span>{t('pos.shopDiscount')}</span>
                <span>−{formatRupeesFromPaise(bill.discPaise)}</span>
              </div>
            )}
            {bill.delivFeePaise > 0 && (
              <div className="ui-row-between">
                <span>{t('cart.deliveryFeeLabel')}</span>
                <span>{formatRupeesFromPaise(bill.delivFeePaise)}</span>
              </div>
            )}
            {isGstBill && (
              <>
                <div className="ui-row-between">
                  <span>{t('receipt.taxableLabel')}</span>
                  <span>{formatRupeesFromPaise(bill.taxablePaise)}</span>
                </div>
                {bill.igstPaise > 0 ? (
                  <div className="ui-row-between">
                    <span>{t('receipt.igstLabel')}</span>
                    <span>{formatRupeesFromPaise(bill.igstPaise)}</span>
                  </div>
                ) : (
                  <>
                    <div className="ui-row-between">
                      <span>{t('receipt.cgstLabel')}</span>
                      <span>{formatRupeesFromPaise(bill.cgstPaise)}</span>
                    </div>
                    <div className="ui-row-between">
                      <span>{t('receipt.sgstLabel')}</span>
                      <span>{formatRupeesFromPaise(bill.sgstPaise)}</span>
                    </div>
                  </>
                )}
                {bill.delivTaxPaise > 0 && (
                  <div className="ui-row-between">
                    <span>{t('cart.delivTaxLabel')}</span>
                    <span>{formatRupeesFromPaise(bill.delivTaxPaise)}</span>
                  </div>
                )}
              </>
            )}
            <div className="ui-row-between">
              <strong>{t('cart.totalPayableLabel')}</strong>
              <strong data-testid="receipt-grand-total">{formatRupeesFromPaise(bill.totalPaise)}</strong>
            </div>
          </div>
        </Card>

        {/* WP-11 AdSlot placements (>=24px below receipt & action bar; renders null on web). */}
        {showAdPlaceholder && (
          <section data-ad-slot-placeholder="wp-11" aria-hidden="true">
            {Array.from({ length: getAdsConfig().paymentSuccessSlotCount }, (_, idx) => (
              <AdSlot
                key={idx}
                placement={`payment_success_${idx + 1}` as AllowedAdPlacement}
                role="customer"
                routePath="/customer/orders"
                insideReceiptModal
              />
            ))}
          </section>
        )}
      </div>
    </Modal>
  );
}
