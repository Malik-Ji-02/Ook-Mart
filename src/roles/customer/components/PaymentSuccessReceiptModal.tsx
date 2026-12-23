import { AdSlot } from '../../../components/ads/AdSlot';
import { getAdsConfig, type AllowedAdPlacement } from '../../../config/ads';
import type { BillDocDto } from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  bill: BillDocDto;
  onClose: () => void;
  notify: (msg: string) => void;
  onReorder?: (items: { name: string; qty: number }[]) => void;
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
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal invoice-modal printable-receipt"
        data-testid="payment-success-receipt-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '500px' }}
      >
        <button type="button" className="close no-print" onClick={onClose} aria-label={t('common.close')}>×</button>

        <div style={{ textAlign: 'center', borderBottom: '1px dashed #d5e0cb', paddingBottom: '14px', marginBottom: '14px' }}>
          <div style={{ display: 'inline-block', background: '#e0f3e1', color: '#1b5d31', padding: '3px 10px', borderRadius: '99px', fontSize: '10.5px', fontWeight: 800, marginBottom: '6px' }}>
            ✓ {t('receipt.paidBadge')} · {t('receipt.immutableNote')}
          </div>
          <div style={{ fontSize: '18px', fontWeight: 800, color: '#1d4c30' }}>{bill.shopName}</div>
          {bill.shopAddr && (
            <div style={{ fontSize: '11px', color: '#6b7964', marginTop: '3px' }}>{bill.shopAddr}</div>
          )}
          {isGstBill && bill.shopGstin && (
            <div style={{ fontSize: '10.5px', color: '#586952', marginTop: '3px' }}>
              {t('receipt.gstinLabel', { gstin: bill.shopGstin })}
              {bill.posStateCode ? ` · ${t('receipt.posLabel', { state: bill.posStateCode })}` : ''}
            </div>
          )}
          <div
            data-testid="receipt-title-badge"
            style={{
              display: 'inline-block',
              marginTop: '10px',
              background: '#f2f6ee',
              padding: '4px 12px',
              borderRadius: '6px',
              fontSize: '11.5px',
              fontWeight: 800,
              color: '#2a5f3d',
            }}
          >
            {isGstBill ? t('receipt.titleTax') : t('receipt.titleLocal')} · {invLabel}
          </div>
        </div>

        <div style={{ fontSize: '11px', color: '#586952', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
          <span>{t('receipt.dateTimeLabel', { dt: formatIstDate(bill.paidUtc || bill.createdUtc) })}</span>
          <span>
            {t('receipt.paymentMethodLabel', { method: payMethod })}
            {utrRef ? ` (${t('receipt.utrLabel', { utr: utrRef })})` : ''}
          </span>
        </div>

        <div style={{ fontSize: '11.5px', background: '#f7faf4', border: '1px solid #e2ead7', borderRadius: '8px', padding: '8px 10px', marginBottom: '12px', color: '#394f37' }}>
          <strong>{t('receipt.fulfillmentLabel')}: </strong>
          {bill.fulfillMode === 'pickup'
            ? t('orders.fulfillmentPickup')
            : t('orders.fulfillmentDelivery', { addr: bill.dropAddr || '—' })}
        </div>

        <div style={{ borderTop: '1px solid #e2e9d8', borderBottom: '1px solid #e2e9d8', padding: '10px 0', marginBottom: '12px' }}>
          {bill.lines.map((line) => (
            <div key={line.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', fontSize: '12px', padding: '4px 0' }}>
              <div>
                <div style={{ fontWeight: 600, color: '#20452d' }}>
                  {line.itemTitle} × {line.qty}
                  {line.packLabel ? <small style={{ color: '#788773' }}> ({line.packLabel})</small> : null}
                </div>
                {isGstBill && line.hsnCode && (
                  <div style={{ fontSize: '10px', color: '#6b7a64' }}>
                    {t('receipt.hsnCol', { code: line.hsnCode, pct: (line.gstBps / 100).toFixed(1).replace(/\.0$/, '') })}
                  </div>
                )}
              </div>
              <strong style={{ color: '#1b472b' }}>{formatRupeesFromPaise(line.lineTotPaise)}</strong>
            </div>
          ))}
        </div>

        <div style={{ fontSize: '11.5px', color: '#4f624c', display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('cart.subtotalLabel')}</span>
            <span>{formatRupeesFromPaise(bill.subtotalPaise)}</span>
          </div>
          {bill.tierDiscPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#1e6e3c' }}>
              <span>{t('pos.tierDiscount')}</span>
              <span>−{formatRupeesFromPaise(bill.tierDiscPaise)}</span>
            </div>
          )}
          {bill.discPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#1e6e3c' }}>
              <span>{t('pos.shopDiscount')}</span>
              <span>−{formatRupeesFromPaise(bill.discPaise)}</span>
            </div>
          )}
          {bill.delivFeePaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('cart.deliveryFeeLabel')}</span>
              <span>{formatRupeesFromPaise(bill.delivFeePaise)}</span>
            </div>
          )}
          {isGstBill && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5c6f58' }}>
                <span>{t('receipt.taxableLabel')}</span>
                <span>{formatRupeesFromPaise(bill.taxablePaise)}</span>
              </div>
              {bill.igstPaise > 0 ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5c6f58' }}>
                  <span>{t('receipt.igstLabel')}</span>
                  <span>{formatRupeesFromPaise(bill.igstPaise)}</span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5c6f58' }}>
                    <span>{t('receipt.cgstLabel')}</span>
                    <span>{formatRupeesFromPaise(bill.cgstPaise)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5c6f58' }}>
                    <span>{t('receipt.sgstLabel')}</span>
                    <span>{formatRupeesFromPaise(bill.sgstPaise)}</span>
                  </div>
                </>
              )}
              {bill.delivTaxPaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5c6f58' }}>
                  <span>{t('cart.delivTaxLabel')}</span>
                  <span>{formatRupeesFromPaise(bill.delivTaxPaise)}</span>
                </div>
              )}
            </>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1.5px solid #285e3c', paddingTop: '8px', fontSize: '15px', fontWeight: 800, color: '#1d4a2f' }}>
            <span>{t('cart.totalPayableLabel')}</span>
            <span data-testid="receipt-grand-total">{formatRupeesFromPaise(bill.totalPaise)}</span>
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="primary" style={{ flex: 1, padding: '10px' }} onClick={handlePrint}>
            {t('receipt.printBtn')}
          </button>
          <button type="button" className="outline" style={{ padding: '10px 14px' }} onClick={handleShare}>
            {t('receipt.shareBtn')}
          </button>
          {onReorder && (
            <button
              type="button"
              className="outline"
              style={{ padding: '10px 14px' }}
              onClick={() => {
                onReorder(bill.lines.map((l) => ({ name: l.itemTitle, qty: l.qty })));
                onClose();
              }}
            >
              {t('orders.reorderBtn')}
            </button>
          )}
        </div>

        {/* WP-11 AdSlot placements (>=24px below receipt & action bar; renders null on web). */}
        {showAdPlaceholder && (
          <section data-ad-slot-placeholder="wp-11" aria-hidden="true" style={{ marginTop: '24px' }}>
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
    </div>
  );
}
