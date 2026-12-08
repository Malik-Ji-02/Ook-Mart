import type { CustomerAddressDto, PreviewBillResult } from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { AddressPickerSection } from './AddressPickerSection';

export function CheckoutSummaryCard({
  fulfillment,
  setFulfillment,
  addresses,
  selectedAddressId,
  onSelectAddress,
  onRefreshAddresses,
  userLocation,
  previews,
  eligibleShopCount,
  isPlacing,
  canSubmitAll,
  onCheckoutAll,
  notify,
}: {
  fulfillment: 'Delivery' | 'Pickup';
  setFulfillment: (f: 'Delivery' | 'Pickup') => void;
  addresses: CustomerAddressDto[];
  selectedAddressId: string | null;
  onSelectAddress: (id: string) => void;
  onRefreshAddresses: () => Promise<void>;
  userLocation?: { lat: number; lng: number } | null;
  previews: PreviewBillResult[];
  eligibleShopCount: number;
  isPlacing: boolean;
  canSubmitAll: boolean;
  onCheckoutAll: () => void;
  notify: (msg: string) => void;
}) {
  const { t, formatRupeesFromPaise } = useI18n();

  const subtotalPaise = previews.reduce((s, p) => s + p.subtotalPaise, 0);
  const tierDiscPaise = previews.reduce((s, p) => s + p.tierDiscPaise, 0);
  const delivFeePaise = previews.reduce((s, p) => s + p.delivFeePaise, 0);
  const delivTaxPaise = previews.reduce((s, p) => s + p.delivTaxPaise, 0);
  const gstIncludedPaise = previews.reduce((s, p) => s + (p.billCat === 'gst' ? p.cgstPaise + p.sgstPaise + p.igstPaise : 0), 0);
  const grandTotalPaise = previews.reduce((s, p) => s + p.totalPaise, 0);

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '22px',
        boxShadow: '0 3px 14px rgba(36, 75, 45, 0.05)',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ fontSize: '14px', fontWeight: 800, color: '#1b4a2d', marginBottom: '14px' }}>
        {t('cart.checkoutHeading')}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
        <button
          type="button"
          data-testid="fulfill-delivery-btn"
          style={{
            padding: '11px',
            fontSize: '12.5px',
            fontWeight: 700,
            borderRadius: '9px',
            cursor: 'pointer',
            border: fulfillment === 'Delivery' ? '2px solid #285e3c' : '1.5px solid #d5e2ca',
            background: fulfillment === 'Delivery' ? '#285e3c' : '#ffffff',
            color: fulfillment === 'Delivery' ? '#ffffff' : '#334c32',
          }}
          onClick={() => setFulfillment('Delivery')}
        >
          🚚 {t('cart.fulfillDelivery')}
        </button>
        <button
          type="button"
          data-testid="fulfill-pickup-btn"
          style={{
            padding: '11px',
            fontSize: '12.5px',
            fontWeight: 700,
            borderRadius: '9px',
            cursor: 'pointer',
            border: fulfillment === 'Pickup' ? '2px solid #285e3c' : '1.5px solid #d5e2ca',
            background: fulfillment === 'Pickup' ? '#285e3c' : '#ffffff',
            color: fulfillment === 'Pickup' ? '#ffffff' : '#334c32',
          }}
          onClick={() => setFulfillment('Pickup')}
        >
          🏪 {t('cart.fulfillPickup')}
        </button>
      </div>

      {fulfillment === 'Delivery' ? (
        <AddressPickerSection
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          onSelect={onSelectAddress}
          onRefresh={onRefreshAddresses}
          userLocation={userLocation}
          notify={notify}
        />
      ) : (
        <div style={{ background: '#f5f8f2', borderRadius: '9px', padding: '10px 12px', fontSize: '12px', color: '#2b5539', marginBottom: '16px' }}>
          {t('cart.pickupSummary')}
        </div>
      )}

      {previews.length > 0 && (
        <div style={{ borderTop: '1px solid #e4ebdb', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px', color: '#394f37' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>{t('cart.subtotalLabel')}</span>
            <strong>{formatRupeesFromPaise(subtotalPaise)}</strong>
          </div>
          {tierDiscPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#1b6d3c' }}>
              <span>{t('cart.tierDiscLabel', { tier: previews[0]?.tierCode ?? 'bronze' })}</span>
              <strong>−{formatRupeesFromPaise(tierDiscPaise)}</strong>
            </div>
          )}
          {fulfillment === 'Delivery' && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('cart.deliveryFeeLabel')}</span>
              <strong>{delivFeePaise === 0 ? t('shopCard.freeDelivery') : formatRupeesFromPaise(delivFeePaise)}</strong>
            </div>
          )}
          {delivTaxPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
              <span>{t('cart.delivTaxLabel')}</span>
              <span>{formatRupeesFromPaise(delivTaxPaise)}</span>
            </div>
          )}
          {gstIncludedPaise > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
              <span>{t('cart.taxIncludedLabel')}</span>
              <span>{formatRupeesFromPaise(gstIncludedPaise)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1.5px solid #d5e2ca', paddingTop: '10px', marginTop: '4px', fontSize: '15px', color: '#164226', fontWeight: 800 }}>
            <span>{t('cart.totalPayableLabel')}</span>
            <span data-testid="cart-server-grand-total">{formatRupeesFromPaise(grandTotalPaise)}</span>
          </div>
        </div>
      )}

      {fulfillment === 'Delivery' && !selectedAddressId && eligibleShopCount > 0 && (
        <div style={{ marginTop: '10px', fontSize: '11.5px', color: '#9c281c', fontWeight: 600 }}>
          {t('cart.needAddressHint')}
        </div>
      )}

      <button
        type="button"
        className="primary wide"
        disabled={!canSubmitAll || isPlacing || eligibleShopCount === 0}
        onClick={onCheckoutAll}
        data-testid="submit-all-orders-btn"
        style={{ marginTop: '16px', padding: '12px', borderRadius: '10px', fontSize: '13.5px', fontWeight: 700 }}
      >
        {isPlacing ? t('cart.placingBtn') : t('cart.placeAllBtn', { count: eligibleShopCount })}
      </button>
    </div>
  );
}
