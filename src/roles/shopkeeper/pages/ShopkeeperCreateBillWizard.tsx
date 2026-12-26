import { useEffect, useMemo, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  confirmShopPaymentApi,
  createShopPaymentQrApi,
  createShopWalkInBillApi,
  previewBillApi,
  shopCustomerLookupApi,
  type BillDocDto,
  type CustomerLookupDto,
  type PreviewBillResult,
} from '../../../data/billingApi';
import {
  confirmInventoryTaxApi,
  fetchShopInventoryApi,
  fetchShopMeApi,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { QrScannerModal } from '../../../shared/QrScannerModal';
import { ShopkeeperPaymentModal } from '../components/ShopkeeperPaymentModal';
import { PaymentSuccessReceiptModal } from '../../customer/components/PaymentSuccessReceiptModal';

export function ShopkeeperCreateBillWizard() {
  const { isAuthenticated, realtimeTick, notify } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [shop, setShop] = useState<{ id: string; storeName: string; billCat: 'local' | 'gst'; minDelivFeePaise: number; minOrderPaise: number } | null>(null);
  const [inventory, setInventory] = useState<ShopInventoryItemDto[]>([]);
  const [phoneInput, setPhoneInput] = useState('');
  const [attachedCustomer, setAttachedCustomer] = useState<CustomerLookupDto | null>(null);
  const [walkInPhone, setWalkInPhone] = useState('');
  const [scanMode, setScanMode] = useState<'customer' | 'barcode' | null>(null);
  const [search, setSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [fulfillMode, setFulfillMode] = useState<'pickup' | 'delivery'>('pickup');
  const [discMode, setDiscMode] = useState<'none' | 'amount' | 'pct'>('none');
  const [discVal, setDiscVal] = useState('');
  const [preview, setPreview] = useState<PreviewBillResult | null>(null);
  const [blockError, setBlockError] = useState<string>('');
  const [cashTenderRupees, setCashTenderRupees] = useState('');
  const [busy, setBusy] = useState(false);
  const [paymentBill, setPaymentBill] = useState<BillDocDto | null>(null);
  const [receiptBill, setReceiptBill] = useState<BillDocDto | null>(null);

  const loadShop = async () => {
    if (!getAccessToken()) return;
    try {
      const [me, inv] = await Promise.all([fetchShopMeApi(), fetchShopInventoryApi()]);
      if (me.shop) setShop(me.shop);
      setInventory(inv.items || []);
    } catch {
      // keep state
    }
  };

  useEffect(() => {
    void loadShop();
  }, [isAuthenticated, realtimeTick]);

  const selectedItems = useMemo(
    () => Object.entries(qtyMap).filter(([, q]) => q > 0).map(([invItemId, qty]) => ({ invItemId, qty })),
    [qtyMap],
  );

  const unconfirmedItems = useMemo(
    () => selectedItems.map((s) => inventory.find((it) => it.id === s.invItemId)).filter((it): it is ShopInventoryItemDto => Boolean(it && !it.hsnConf)),
    [selectedItems, inventory],
  );

  const manualDiscount = useMemo(() => {
    const num = Number(discVal);
    if (discMode === 'none' || !Number.isFinite(num) || num <= 0) return null;
    return discMode === 'amount'
      ? { mode: 'amount' as const, value: Math.round(num * 100) }
      : { mode: 'pct' as const, value: Math.min(10000, Math.round(num * 100)) };
  }, [discMode, discVal]);

  useEffect(() => {
    if (!shop || selectedItems.length === 0) {
      setPreview(null);
      setBlockError('');
      return;
    }
    if (shop.billCat === 'gst' && unconfirmedItems.length > 0) {
      setPreview(null);
      setBlockError(t('pos.hsnBlockingMsg'));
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
            setBlockError('');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setPreview(null);
            setBlockError(err instanceof Error ? err.message : t('pos.previewError'));
          }
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shop, selectedItems, attachedCustomer?.customerId, fulfillMode, manualDiscount, unconfirmedItems.length, t]);

  const filteredInv = useMemo(() => {
    const q = search.trim().toLowerCase();
    const active = inventory.filter((it) => it.isActive);
    if (!q) return active.slice(0, 12);
    return active.filter((it) => it.name.toLowerCase().includes(q) || it.brand.toLowerCase().includes(q) || (it.barcodeEan || '').includes(q)).slice(0, 15);
  }, [inventory, search]);

  const handleLookupPhone = async () => {
    if (!phoneInput.trim()) return;
    setBusy(true);
    try {
      const res = await shopCustomerLookupApi({ phone: phoneInput.trim() });
      setAttachedCustomer(res);
      notify(res.registered ? `${res.firstName || 'Customer'} (${res.tierCode})` : t('wizard.unregisteredPhone'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('wizard.lookupFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmHsn = async (item: ShopInventoryItemDto) => {
    setBusy(true);
    try {
      await confirmInventoryTaxApi(item.id, { hsnCode: item.hsnCode || '2106' });
      await loadShop();
      notify(t('pos.hsnConfirmedToast', { name: item.name }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('wizard.hsnFailed'));
    } finally {
      setBusy(false);
    }
  };

  const resetWizard = () => {
    setQtyMap({});
    setDiscMode('none');
    setDiscVal('');
    setCashTenderRupees('');
    setAttachedCustomer(null);
    setWalkInPhone('');
    setStep(1);
  };

  const handlePayCash = async () => {
    if (!shop || selectedItems.length === 0) return;
    setBusy(true);
    try {
      const bill = await createShopWalkInBillApi({
        custUserId: attachedCustomer?.customerId ?? null,
        custPhone: attachedCustomer ? null : (walkInPhone.trim() || null),
        fulfillMode,
        manualDiscount,
        items: selectedItems,
        verifyNow: true,
      });
      const paid = await confirmShopPaymentApi(bill.id, { amountPaise: bill.totalPaise, method: 'cash' });
      setReceiptBill(paid);
      resetWizard();
      notify(t('wizard.cashPaidToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('wizard.createFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handlePayOnlineQr = async () => {
    if (!shop || selectedItems.length === 0) return;
    setBusy(true);
    try {
      const bill = await createShopWalkInBillApi({
        custUserId: attachedCustomer?.customerId ?? null,
        custPhone: attachedCustomer ? null : (walkInPhone.trim() || null),
        fulfillMode,
        manualDiscount,
        items: selectedItems,
        verifyNow: true,
      });
      const pending = await createShopPaymentQrApi(bill.id);
      setPaymentBill(pending);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('wizard.createFailed'));
    } finally {
      setBusy(false);
    }
  };

  const totalPaise = preview?.totalPaise ?? 0;
  const tenderPaise = Math.round((Number(cashTenderRupees) || 0) * 100);
  const changePaise = Math.max(0, tenderPaise - totalPaise);

  return (
    <div data-testid="shopkeeper-create-bill-wizard">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('wizard.eyebrow')}</div>
          <h1>{t('wizard.title')}</h1>
          <p>{t('wizard.subtitle')}</p>
        </div>
      </div>

      {/* Step Indicator */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
        {([1, 2, 3] as const).map((n) => (
          <button
            key={n}
            type="button"
            className={step === n ? 'primary' : 'outline'}
            onClick={() => {
              if (n === 1 || (n === 2) || (n === 3 && selectedItems.length > 0 && !blockError)) setStep(n as 1 | 2 | 3);
            }}
            data-testid={`wizard-step-btn-${n}`}
          >
            {n}. {t(`wizard.step${n}Title`)}
          </button>
        ))}
      </div>

      {step === 1 && (
        <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '12px' }}>
          <strong style={{ fontSize: '15px', color: '#1a492c' }}>{t('wizard.step1Heading')}</strong>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder={t('wizard.phonePlaceholder')}
              style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <button type="button" className="outline" disabled={busy} onClick={() => void handleLookupPhone()}>
              {t('wizard.lookupBtn')}
            </button>
            <button type="button" className="outline" onClick={() => setScanMode('customer')}>
              {t('wizard.scanQrBtn')}
            </button>
          </div>
          {attachedCustomer && (
            <div style={{ background: '#f2f8ef', border: '1px solid #cfe3c4', borderRadius: '10px', padding: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', color: '#1a492c' }}>
                <strong>{attachedCustomer.firstName || 'Customer'}</strong> · {attachedCustomer.tierCode} ({(attachedCustomer.discBps / 100).toFixed(1)}% off)
              </span>
              <button type="button" className="text-button" onClick={() => setAttachedCustomer(null)}>{t('wizard.clearCustomer')}</button>
            </div>
          )}
          {!attachedCustomer && (
            <label style={{ fontSize: '12.5px', color: '#465840', display: 'grid', gap: '4px' }}>
              {t('wizard.walkInPhoneLabel')}
              <input
                type="tel"
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="+91..."
                style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf', maxWidth: '280px' }}
              />
            </label>
          )}
          <div>
            <button type="button" className="primary" onClick={() => setStep(2)} data-testid="wizard-next-step2">
              {t('wizard.nextItemsBtn')} →
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('wizard.searchItemsPlaceholder')}
              style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <button type="button" className="outline" onClick={() => setScanMode('barcode')}>
              {t('wizard.scanBarcodeBtn')}
            </button>
          </div>
          <div style={{ display: 'grid', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
            {filteredInv.map((it) => {
              const qty = qtyMap[it.id] || 0;
              return (
                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #eef3e8', paddingBottom: '6px' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '13px' }}>{it.name}</div>
                    <div style={{ fontSize: '11.5px', color: '#5c6e53' }}>{formatPaise(it.sellPaise)} · {it.availableQty} avail</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button type="button" className="outline" onClick={() => setQtyMap((p) => ({ ...p, [it.id]: Math.max(0, qty - 1) }))}>-</button>
                    <strong style={{ minWidth: '22px', textAlign: 'center' }}>{qty}</strong>
                    <button type="button" className="outline" onClick={() => setQtyMap((p) => ({ ...p, [it.id]: qty + 1 }))}>+</button>
                  </div>
                </div>
              );
            })}
          </div>
          {shop?.billCat === 'gst' && unconfirmedItems.length > 0 && (
            <div style={{ background: '#fff7e6', border: '1px solid #e6c67b', borderRadius: '10px', padding: '10px', display: 'grid', gap: '6px' }}>
              <strong style={{ fontSize: '12.5px', color: '#6b4d08' }}>{t('pos.hsnBlockingMsg')}</strong>
              {unconfirmedItems.map((it) => (
                <button key={it.id} type="button" className="outline" disabled={busy} onClick={() => void handleConfirmHsn(it)}>
                  {t('pos.confirmHsnBtn')} — {it.name}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={fulfillMode} onChange={(e) => setFulfillMode(e.target.value as 'pickup' | 'delivery')} style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}>
              <option value="pickup">Pickup</option>
              <option value="delivery">Delivery</option>
            </select>
            <select value={discMode} onChange={(e) => setDiscMode(e.target.value as 'none' | 'amount' | 'pct')} style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}>
              <option value="none">{t('wizard.noDiscount')}</option>
              <option value="amount">{t('wizard.discountRupees')}</option>
              <option value="pct">{t('wizard.discountPct')}</option>
            </select>
            {discMode !== 'none' && (
              <input type="number" min={0} value={discVal} onChange={(e) => setDiscVal(e.target.value)} style={{ width: '90px', padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }} />
            )}
          </div>
          {blockError && <p style={{ color: '#a52f2f', fontSize: '12.5px', margin: 0 }}>{blockError}</p>}
          {preview && (
            <div style={{ background: '#f5f9f0', borderRadius: '10px', padding: '10px', fontSize: '13px', display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('pos.totalLabel')}</span>
              <strong>{formatPaise(preview.totalPaise)}</strong>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" className="outline" onClick={() => setStep(1)}>← {t('wizard.backBtn')}</button>
            <button type="button" className="primary" disabled={selectedItems.length === 0 || Boolean(blockError)} onClick={() => setStep(3)} data-testid="wizard-next-step3">
              {t('wizard.nextPayBtn')} →
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '12px' }}>
          <strong style={{ fontSize: '15px', color: '#1a492c' }}>{t('wizard.step3Heading')}</strong>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#1a492c' }}>{formatPaise(totalPaise)}</div>
          <div style={{ display: 'grid', gap: '8px', background: '#f7faf4', padding: '12px', borderRadius: '10px' }}>
            <label style={{ fontSize: '12.5px', color: '#394f37' }}>
              {t('wizard.cashTenderLabel')}
              <input
                type="number"
                min={0}
                value={cashTenderRupees}
                onChange={(e) => setCashTenderRupees(e.target.value)}
                placeholder={String((totalPaise / 100).toFixed(0))}
                style={{ marginLeft: '8px', width: '110px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cdd9bf' }}
              />
            </label>
            {tenderPaise > 0 && (
              <div style={{ fontSize: '13px', color: '#1a492c' }}>
                {t('wizard.changeDue')}: <strong>{formatPaise(changePaise)}</strong>
              </div>
            )}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="primary" disabled={busy} onClick={() => void handlePayCash()} data-testid="wizard-pay-cash">
                {t('wizard.collectCashBtn')}
              </button>
              <button type="button" className="outline" disabled={busy} onClick={() => void handlePayOnlineQr()} data-testid="wizard-pay-qr">
                {t('wizard.collectQrBtn')}
              </button>
            </div>
          </div>
          <div>
            <button type="button" className="outline" onClick={() => setStep(2)}>← {t('wizard.backBtn')}</button>
          </div>
        </section>
      )}

      {scanMode && (
        <QrScannerModal
          mode={scanMode}
          onClose={() => setScanMode(null)}
          onDetected={async (raw) => {
            setScanMode(null);
            if (scanMode === 'customer') {
              try {
                const res = await shopCustomerLookupApi({ qrToken: raw });
                setAttachedCustomer(res);
              } catch (err) {
                notify(err instanceof Error ? err.message : t('wizard.lookupFailed'));
              }
            } else {
              const hit = inventory.find((it) => it.barcodeEan === raw.trim());
              if (hit) setQtyMap((p) => ({ ...p, [hit.id]: (p[hit.id] || 0) + 1 }));
            }
          }}
        />
      )}

      {paymentBill && (
        <ShopkeeperPaymentModal
          bill={paymentBill}
          onClose={() => setPaymentBill(null)}
          onPaid={(paidBill) => {
            setPaymentBill(null);
            setReceiptBill(paidBill);
            resetWizard();
          }}
        />
      )}

      {receiptBill && (
        <PaymentSuccessReceiptModal
          bill={receiptBill}
          onClose={() => setReceiptBill(null)}
          notify={notify}
          showAdPlaceholder={false}
        />
      )}
    </div>
  );
}
