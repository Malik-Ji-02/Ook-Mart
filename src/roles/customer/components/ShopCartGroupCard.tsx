import type { PreviewBillResult } from '../../../data/billingApi';
import type { Product, Shop } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';

export interface ShopCartGroup {
  shop: Shop;
  items: {
    product: Product;
    qty: number;
  }[];
  preview: PreviewBillResult | null;
  blockReason: string | null;
}

export function ShopCartGroupCard({
  group,
  fulfillMode,
  isSubmitting,
  canSubmit,
  onUpdateQty,
  onSubmitShop,
}: {
  group: ShopCartGroup;
  fulfillMode: 'Delivery' | 'Pickup';
  isSubmitting: boolean;
  canSubmit: boolean;
  onUpdateQty: (productName: string, delta: number) => void;
  onSubmitShop: () => void;
}) {
  const { t, formatRupeesFromPaise } = useI18n();
  const minOrderPaise = (group.shop.min || 199) * 100;
  const preview = group.preview;
  const hasFreeDeliv = Boolean(preview && fulfillMode === 'Delivery' && preview.delivFeePaise === 0);
  const shortfallPaise = preview && fulfillMode === 'Delivery' && preview.delivFeePaise > 0 ? Math.max(0, minOrderPaise - preview.subtotalPaise) : 0;

  return (
    <div
      data-testid={`shop-cart-group-${group.shop.id}`}
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '20px',
        boxShadow: '0 2px 10px rgba(36, 75, 45, 0.04)',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
        <div>
          <strong style={{ fontSize: '15px', color: '#1a492b' }}>{group.shop.name}</strong>
          <div style={{ fontSize: '11px', color: '#7a8972', marginTop: '2px' }}>
            {group.shop.distance || '0.8'} km · {group.shop.time} mins
          </div>
        </div>
        <span
          style={{
            background: '#edf4e7',
            color: '#285e3c',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '11.5px',
            fontWeight: 750,
          }}
        >
          {preview ? formatRupeesFromPaise(preview.totalPaise) : group.blockReason ? t('cart.totalUnavailable') : t('cart.calculating')}
        </span>
      </div>

      {group.blockReason && (
        <div
          data-testid={`shop-cart-blocker-${group.shop.id}`}
          style={{
            background: '#fff2ef',
            border: '1px solid #f2b7ae',
            borderRadius: '8px',
            padding: '9px 12px',
            fontSize: '11.5px',
            fontWeight: 700,
            color: '#9c281c',
            marginBottom: '12px',
          }}
        >
          ⚠️ {group.blockReason}
        </div>
      )}

      {!group.blockReason && fulfillMode === 'Delivery' && preview && (
        hasFreeDeliv ? (
          <div style={{ background: '#eff7eb', border: '1px solid #d4eac9', borderRadius: '7px', padding: '8px 12px', fontSize: '11px', color: '#2b653c', marginBottom: '12px', fontWeight: 600 }}>
            ✓ {t('cart.freeDeliveryUnlocked', { shop: group.shop.name })}
          </div>
        ) : (
          <div style={{ background: '#fff9eb', border: '1px solid #fae8c3', borderRadius: '7px', padding: '8px 12px', fontSize: '11px', color: '#8f6314', marginBottom: '12px' }}>
            {shortfallPaise > 0
              ? t('cart.addMoreForFreeDeliv', { diff: formatRupeesFromPaise(shortfallPaise) })
              : `${t('cart.deliveryFeeLabel')}: ${formatRupeesFromPaise(preview.delivFeePaise)}`}
          </div>
        )
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {group.items.map((it) => {
          const unitPaise = it.product.sellPaise ?? Math.round(it.product.price * 100);
          const previewLine = preview?.lines.find((l) => l.invItemId === it.product.id);
          return (
            <div
              key={it.product.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #edf1e6',
                paddingBottom: '10px',
                gap: '12px',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#244d32' }}>{it.product.name}</div>
                <div style={{ fontSize: '11px', color: '#7a8873', marginTop: '2px' }}>
                  {it.product.size} · {formatRupeesFromPaise(unitPaise)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', background: '#f2f6ee', border: '1px solid #d4e2ca', borderRadius: '20px', padding: '3px', gap: '4px' }}>
                  <button
                    type="button"
                    style={{ width: '26px', height: '26px', borderRadius: '50%', border: '1px solid #c7d8bd', background: '#ffffff', color: '#285e3c', fontWeight: 800, fontSize: '14px', cursor: 'pointer', padding: 0 }}
                    onClick={() => onUpdateQty(it.product.name, -1)}
                    aria-label={`Decrease ${it.product.name}`}
                  >
                    −
                  </button>
                  <strong style={{ fontSize: '13px', minWidth: '22px', textAlign: 'center', color: '#1a492c' }}>{it.qty}</strong>
                  <button
                    type="button"
                    style={{ width: '26px', height: '26px', borderRadius: '50%', border: '1px solid #c7d8bd', background: '#ffffff', color: '#285e3c', fontWeight: 800, fontSize: '14px', cursor: 'pointer', padding: 0 }}
                    onClick={() => onUpdateQty(it.product.name, 1)}
                    aria-label={`Increase ${it.product.name}`}
                  >
                    +
                  </button>
                </div>
                <strong style={{ fontSize: '13.5px', color: '#1e4b2d', minWidth: '64px', textAlign: 'right' }}>
                  {previewLine ? formatRupeesFromPaise(previewLine.lineTotPaise) : '—'}
                </strong>
              </div>
            </div>
          );
        })}
      </div>

      {preview && (
        <div style={{ marginTop: '12px', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', fontSize: '11.5px', color: '#455a44' }}>
          <div>
            {preview.tierDiscPaise > 0 && (
              <span style={{ marginRight: '10px', color: '#1d6938', fontWeight: 700 }}>
                {t('cart.tierDiscLabel', { tier: preview.tierCode })}: −{formatRupeesFromPaise(preview.tierDiscPaise)}
              </span>
            )}
            {preview.billCat === 'gst' && (preview.cgstPaise + preview.sgstPaise + preview.igstPaise) > 0 && (
              <span>
                {t('cart.taxIncludedLabel')}: {formatRupeesFromPaise(preview.cgstPaise + preview.sgstPaise + preview.igstPaise)}
              </span>
            )}
          </div>
          <button
            type="button"
            className="primary"
            disabled={!canSubmit || isSubmitting || Boolean(group.blockReason)}
            onClick={onSubmitShop}
            data-testid={`submit-shop-cart-${group.shop.id}`}
            style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12px', fontWeight: 700 }}
          >
            {isSubmitting ? t('cart.placingBtn') : t('cart.placeOrderBtn', { shop: group.shop.name })}
          </button>
        </div>
      )}
    </div>
  );
}
