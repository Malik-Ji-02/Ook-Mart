import { useEffect, useMemo, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  createShopWalkInBillApi,
  previewBillApi,
  shopCustomerLookupApi,
  type BillDocDto,
  type CustomerLookupDto,
  type PreviewBillResult,
} from '../../../data/billingApi';
import {
  confirmInventoryTaxApi,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { QrScannerModal } from '../../../shared/QrScannerModal';

interface Props {
  shop: { id: string; storeName: string; billCat: 'local' | 'gst'; minDelivFeePaise: number; minOrderPaise: number };
  inventory: ShopInventoryItemDto[];
  onInventoryUpdated: () => void;
  onBillCreated: (bill: BillDocDto, openPaymentQr: boolean) => void;
}

export function ShopkeeperPosPanel({ shop, inventory, onInventoryUpdated, onBillCreated }: Props) {
  const { notify } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [search, setSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [fulfillMode, setFulfillMode] = useState<'pickup' | 'delivery'>('pickup');
  const [discMode, setDiscMode] = useState<'none' | 'amount' | 'pct'>('none');
  const [discVal, setDiscVal] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [attachedCustomer, setAttachedCustomer] = useState<CustomerLookupDto | null>(null);
  const [scanMode, setScanMode] = useState<'customer' | 'barcode' | null>(null);
  const [preview, setPreview] = useState<PreviewBillResult | null>(null);
  const [blockError, setBlockError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedItems = useMemo(
    () =>
      Object.entries(qtyMap)
        .filter(([, q]) => q > 0)
        .map(([invItemId, qty]) => ({ invItemId, qty })),
    [qtyMap],
  );

  const unconfirmedItems = useMemo(
    () =>
      selectedItems
        .map((sel) => inventory.find((it) => it.id === sel.invItemId))
        .filter((it): it is ShopInventoryItemDto => Boolean(it && !it.hsnConf)),
    [selectedItems, inventory],
  );

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inventory.slice(0, 10);
    return inventory
      .filter(
        (it) =>
          it.name.toLowerCase().includes(q) ||
          it.brand.toLowerCase().includes(q) ||
          (it.barcodeEan || '').toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [inventory, search]);

  const manualDiscount = useMemo(() => {
    const num = Number(discVal);
    if (discMode === 'none' || !Number.isFinite(num) || num <= 0) return null;
    return discMode === 'amount'
      ? { mode: 'amount' as const, value: Math.round(num * 100) }
      : { mode: 'pct' as const, value: Math.min(10000, Math.round(num * 100)) };
  }, [discMode, discVal]);

  useEffect(() => {
    if (selectedItems.length === 0) {
      setPreview(null);
      setBlockError(null);
      return;
    }
    if (shop.billCat === 'gst' && unconfirmedItems.length > 0) {
      setPreview(null);
      setBlockError({ code: 'HSN_NOT_CONFIRMED', message: t('pos.hsnBlockingMsg') });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      previewBillApi({
        shopId: shop.id,
        custUserId: attachedCustomer?.customerId ?? null,
        fulfillMode,
        manualDiscount,
        items: selectedItems,
      })
        .then((p) => {
          if (!cancelled) {
            setPreview(p);
            setBlockError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPreview(null);
            setBlockError({
              code: 'PREVIEW_BLOCKED',
              message: err instanceof Error ? err.message : 'Unable to compute bill preview',
            });
          }
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shop.id, attachedCustomer?.customerId, fulfillMode, manualDiscount, selectedItems, unconfirmedItems.length]);

  const lookupCustomer = async (payload: { qrToken?: string; phone?: string }) => {
    try {
      const res = await shopCustomerLookupApi(payload);
      setAttachedCustomer(res);
      notify(
        res.registered && res.firstName
          ? t('pos.custAttached', {
              name: res.firstName,
              tier: res.tierCode,
              pct: String((res.discBps / 100).toFixed(1).replace(/\.0$/, '')),
            })
          : t('pos.walkInGuest'),
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lookup failed');
    }
  };

  const quickConfirmHsn = async (item: ShopInventoryItemDto) => {
    setBusy(true);
    try {
      await confirmInventoryTaxApi(item.id, {
        hsnCode: item.hsnCode || '1001',
        gstBpsOvrd: item.effectiveGstBps ?? 500,
      });
      onInventoryUpdated();
      notify(`Confirmed HSN & GST for ${item.name}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to confirm HSN');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitBill = async (openQr: boolean) => {
    if (selectedItems.length === 0) return;
    setBusy(true);
    try {
      const bill = await createShopWalkInBillApi({
        custUserId: attachedCustomer?.customerId ?? null,
        custPhone: !attachedCustomer?.customerId && phoneInput.trim() ? phoneInput.trim() : null,
        fulfillMode,
        manualDiscount,
        items: selectedItems,
        verifyNow: true,
      });
      setQtyMap({});
      setDiscVal('');
      setDiscMode('none');
      onBillCreated(bill, openQr);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create bill');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '14px', marginTop: '14px' }}>
      <div style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <strong style={{ fontSize: '15px', color: '#1a492c' }}>{t('pos.title')}</strong>
          <span style={{ fontSize: '11px', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: '#eaf4e0', color: '#245836' }}>
            {shop.billCat === 'gst' ? t('pos.modeGst') : t('pos.modeLocal')}
          </span>
        </div>

        {/* Customer Attachment Bar */}
        <div style={{ background: '#f6f9f1', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <strong style={{ fontSize: '12px', color: '#274d33' }}>
              {t('pos.attachCustomerTitle')}:{' '}
              {attachedCustomer?.registered && attachedCustomer.firstName
                ? t('pos.custAttached', {
                    name: attachedCustomer.firstName,
                    tier: attachedCustomer.tierCode,
                    pct: String((attachedCustomer.discBps / 100).toFixed(1).replace(/\.0$/, '')),
                  })
                : t('pos.walkInGuest')}
            </strong>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" className="outline" onClick={() => setScanMode('customer')}>
                📷 {t('pos.scanCustomerBtn')}
              </button>
              {attachedCustomer && (
                <button type="button" className="outline" onClick={() => { setAttachedCustomer(null); setPhoneInput(''); }}>
                  {t('pos.clearCustBtn')}
                </button>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              className="field"
              style={{ margin: 0, padding: '7px 10px', flex: 1 }}
              placeholder={t('pos.phoneLookupPlaceholder')}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
            />
            <button
              type="button"
              className="outline"
              onClick={() => {
                if (phoneInput.trim()) void lookupCustomer({ phone: phoneInput.trim() });
              }}
            >
              {t('pos.lookupBtn')}
            </button>
          </div>
        </div>

        {/* Search & Barcode */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <input
            className="field"
            style={{ margin: 0, padding: '9px 12px', flex: 1 }}
            placeholder={t('pos.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="outline" onClick={() => setScanMode('barcode')}>
            📷 {t('pos.scanBarcodeBtn')}
          </button>
        </div>

        {/* Inventory Picker */}
        <div style={{ display: 'grid', gap: '6px', maxHeight: '240px', overflowY: 'auto', marginBottom: '12px' }}>
          {filteredInventory.map((item) => {
            const q = qtyMap[item.id] || 0;
            return (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: q > 0 ? '#eef7e7' : '#fafcf8', border: '1px solid #e1ead5', borderRadius: '8px' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1b472b' }}>{item.name}</div>
                  <small style={{ color: '#64755b' }}>
                    {formatPaise(item.sellPaise)} · {item.size} · Stock: {item.availableQty}
                    {shop.billCat === 'gst' && !item.hsnConf ? ' · ⚠️ HSN unconfirmed' : ''}
                  </small>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="outline"
                    aria-label={`Decrease ${item.name}`}
                    onClick={() => setQtyMap((prev) => ({ ...prev, [item.id]: Math.max(0, (prev[item.id] || 0) - 1) }))}
                  >
                    −
                  </button>
                  <strong style={{ minWidth: '20px', textAlign: 'center', fontSize: '12.5px' }}>{q}</strong>
                  <button
                    type="button"
                    className="primary"
                    aria-label={`Increase ${item.name}`}
                    onClick={() => setQtyMap((prev) => ({ ...prev, [item.id]: (prev[item.id] || 0) + 1 }))}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Fulfillment & Optional Discount */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
          <button type="button" className={fulfillMode === 'pickup' ? 'primary' : 'outline'} onClick={() => setFulfillMode('pickup')}>
            {t('pos.fulfillPickup')}
          </button>
          <button type="button" className={fulfillMode === 'delivery' ? 'primary' : 'outline'} onClick={() => setFulfillMode('delivery')}>
            {t('pos.fulfillDelivery')}
          </button>
          <select value={discMode} onChange={(e) => setDiscMode(e.target.value as 'none' | 'amount' | 'pct')} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}>
            <option value="none">{t('pos.discNone')}</option>
            <option value="amount">{t('pos.discAmount')}</option>
            <option value="pct">{t('pos.discPct')}</option>
          </select>
          {discMode !== 'none' && (
            <input
              type="number"
              aria-label="Shopkeeper discount value"
              value={discVal}
              onChange={(e) => setDiscVal(e.target.value)}
              style={{ width: '90px', padding: '7px 9px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
          )}
        </div>

        {/* Blocking Message (e.g. HSN unconfirmed / Min Order) */}
        {blockError && (
          <div role="alert" style={{ background: '#fff3e0', border: '1px solid #f0b36e', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '12px', color: '#7a4105' }}>
            <div>{blockError.message}</div>
            {shop.billCat === 'gst' && unconfirmedItems.length > 0 && (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                {unconfirmedItems.map((it) => (
                  <button key={it.id} type="button" className="outline" disabled={busy} onClick={() => { void quickConfirmHsn(it); }}>
                    {t('pos.confirmHsnQuickBtn')}: {it.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Server-Calculated Totals Preview */}
        {selectedItems.length === 0 ? (
          <p style={{ fontSize: '12px', color: '#6b7a62', margin: '6px 0 0' }}>{t('pos.emptyCart')}</p>
        ) : preview ? (
          <div style={{ background: '#f6f9f1', border: '1px solid #dce5cf', borderRadius: '10px', padding: '12px', display: 'grid', gap: '4px', fontSize: '12.5px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{t('pos.subtotal')}</span><strong>{formatPaise(preview.subtotalPaise)}</strong></div>
            {preview.tierDiscPaise > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#275d39' }}><span>{t('pos.tierDiscount')}</span><strong>−{formatPaise(preview.tierDiscPaise)}</strong></div>
            )}
            {preview.discPaise > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#275d39' }}><span>{t('pos.shopDiscount')}</span><strong>−{formatPaise(preview.discPaise)}</strong></div>
            )}
            {preview.delivFeePaise > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{t('pos.deliveryFee')}</span><strong>{formatPaise(preview.delivFeePaise)}</strong></div>
            )}
            {preview.billCat === 'gst' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5b6c52', fontSize: '11.5px' }}><span>{t('pos.taxable')}</span><span>{formatPaise(preview.taxablePaise)}</span></div>
                {preview.igstPaise > 0 ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5b6c52', fontSize: '11.5px' }}><span>{t('pos.igst')}</span><span>{formatPaise(preview.igstPaise)}</span></div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#5b6c52', fontSize: '11.5px' }}><span>{t('pos.cgstSgst')}</span><span>{formatPaise(preview.cgstPaise + preview.sgstPaise)}</span></div>
                )}
              </>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #d5e0c8', paddingTop: '6px', marginTop: '4px', fontSize: '14.5px', color: '#184429' }}>
              <strong>{t('pos.grandTotal')}</strong>
              <strong>{formatPaise(preview.totalPaise)}</strong>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
              <button type="button" className="outline" style={{ flex: 1 }} disabled={busy || Boolean(blockError)} onClick={() => { void handleSubmitBill(false); }}>
                {t('pos.createVerifyBtn')}
              </button>
              <button type="button" className="primary" style={{ flex: 1 }} disabled={busy || Boolean(blockError)} onClick={() => { void handleSubmitBill(true); }}>
                {t('pos.createPayQrBtn')}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {scanMode && (
        <QrScannerModal
          mode={scanMode}
          onClose={() => setScanMode(null)}
          onDetected={(val) => {
            if (scanMode === 'customer') {
              if (/^\d{10}$/.test(val.replace(/^\+91/, ''))) {
                setPhoneInput(val);
                void lookupCustomer({ phone: val });
              } else {
                void lookupCustomer({ qrToken: val });
              }
            } else {
              const matched = inventory.find((it) => it.barcodeEan === val);
              if (matched) {
                setQtyMap((prev) => ({ ...prev, [matched.id]: (prev[matched.id] || 0) + 1 }));
                notify(`Scanned ${matched.name}`);
              } else {
                setSearch(val);
              }
            }
          }}
        />
      )}
    </div>
  );
}
