import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import {
  createWholesaleCounterBillApi,
  fetchWholesalerDashboardApi,
  lookupWholesaleBuyerApi,
  type WholesaleBuyerLookupDto,
  type WholesalerDashboardDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { QrScannerModal } from '../../../shared/QrScannerModal';
import {
  Badge,
  Button,
  ButtonRow,
  Card,
  EmptyState,
  ErrorState,
  FormGrid,
  NumberField,
  PageHeader,
  RadioCards,
  SkeletonCard,
  Stepper,
  StickyActionBar,
  TextField,
} from '../../../ui';

export function WholesalerCreateBillPage() {
  const { notify } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [inv, setInv] = useState<WholesalerDashboardDto['inventory']>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [skuSearch, setSkuSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const [lookupInput, setLookupInput] = useState('');
  const [buyer, setBuyer] = useState<WholesaleBuyerLookupDto | null>(null);
  const [showQrScan, setShowQrScan] = useState(false);
  const [rawBuyerName, setRawBuyerName] = useState('');
  const [rawBuyerPhone, setRawBuyerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'pay_later'>('cash');
  const [busy, setBusy] = useState(false);

  const loadInv = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const dash = await fetchWholesalerDashboardApi();
      setInv(dash.inventory || []);
    } catch (err) {
      setLoadErr(err instanceof Error ? err.message : 'Failed to load wholesale catalogue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInv();
  }, [loadInv]);

  const filteredInv = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return inv;
    return inv.filter((i) => `${i.brandName} ${i.itemName} ${i.packLabel}`.toLowerCase().includes(q));
  }, [inv, skuSearch]);

  const selectedItems = useMemo(
    () =>
      Object.entries(qtyMap)
        .filter(([, q]) => q > 0)
        .map(([invItemId, qty]) => ({ invItemId, qty })),
    [qtyMap],
  );

  const estTotalPaise = selectedItems.reduce((sum, line) => {
    const found = inv.find((i) => i.id === line.invItemId);
    return sum + (found ? found.unitPaise * line.qty : 0);
  }, 0);

  const runLookup = async (raw: string) => {
    const val = raw.trim();
    if (!val) return;
    setBusy(true);
    try {
      const token = val.startsWith('OOKBIZ:') ? val : val.length > 18 ? val : '';
      const res = await lookupWholesaleBuyerApi(token ? { qrToken: token } : { phone: val });
      setBuyer(res);
      notify(`Matched buyer: ${res.storeName}`);
    } catch (err) {
      setBuyer(null);
      notify(err instanceof Error ? err.message : 'Buyer not found');
    } finally {
      setBusy(false);
    }
  };

  const orderKind: 'counter' | 'raw' = buyer ? 'counter' : 'raw';

  const handleSubmit = async () => {
    if (selectedItems.length === 0) {
      notify('Add at least one SKU to the bill.');
      return;
    }
    setBusy(true);
    try {
      const out = await createWholesaleCounterBillApi({
        buyerShopId: buyer?.buyerShopId || null,
        rawBuyerName: !buyer && rawBuyerName ? rawBuyerName : null,
        rawBuyerPhone: !buyer && rawBuyerPhone ? rawBuyerPhone : null,
        orderKind,
        paymentMethod,
        items: selectedItems,
      });
      notify(`Created ${out.orderKind} bill ${out.invNo || out.orderNo}`);
      navigate(`/wholesaler/orders/${encodeURIComponent(out.orderId)}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create wholesale bill');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ui-stack ui-stack--md" data-testid="wholesaler-create-bill-page">
      <PageHeader
        title={t('wsBill.heading')}
        subtitle={t('wsBill.eyebrow')}
        actions={
          <Button variant="secondary" onClick={() => navigate('/wholesaler/orders')}>
            {t('wsOrders.heading')}
          </Button>
        }
      />

      <Stepper
        step={step}
        steps={[t('wsBill.step1'), t('wsBill.step2'), t('wsBill.step3')]}
      />

      {step === 1 && (
        <div className="ui-stack ui-stack--sm">
          <TextField
            label={t('wsBill.step1')}
            placeholder={t('wsBill.searchSku')}
            value={skuSearch}
            onChange={(e) => setSkuSearch(e.target.value)}
          />
          {loading ? (
            <div className="ui-stack ui-stack--sm">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : loadErr ? (
            <ErrorState message={loadErr} onRetry={() => void loadInv()} />
          ) : filteredInv.length === 0 ? (
            <EmptyState title={t('wsBill.emptySku')} />
          ) : (
            <div className="ui-stack ui-stack--sm">
              {filteredInv.map((item) => {
                const qty = qtyMap[item.id] ?? 0;
                return (
                  <Card key={item.id}>
                    <div className="ui-row-between">
                      <div style={{ flex: 1, minWidth: '170px' }}>
                        <strong>{item.brandName} {item.itemName}</strong>
                        <div className="ui-text-muted">
                          {item.packLabel} · {formatRupees(item.unitPaise / 100)} · Stock {item.availableQty}
                        </div>
                      </div>
                      <div style={{ width: '96px' }}>
                        <NumberField
                          label="Qty"
                          aria-label={`${item.itemName} quantity`}
                          min={0}
                          max={item.availableQty}
                          value={qty}
                          onChange={(e) => {
                            const next = Math.max(0, Math.min(item.availableQty, Math.floor(Number(e.target.value) || 0)));
                            setQtyMap((prev) => ({ ...prev, [item.id]: next }));
                          }}
                          data-testid={`ws-bill-qty-${item.id}`}
                        />
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          <StickyActionBar
            left={
              <div>
                <div className="ui-text-muted">{t('wsBill.estSubtotal')}</div>
                <strong>{formatRupees(estTotalPaise / 100)}</strong>
              </div>
            }
          >
            <Button
              variant="primary"
              disabled={selectedItems.length === 0}
              onClick={() => setStep(2)}
              data-testid="ws-wizard-next-buyer"
            >
              {t('wsBill.nextBuyer')}
            </Button>
          </StickyActionBar>
        </div>
      )}

      {step === 2 && (
        <div className="ui-stack ui-stack--md">
          <Card>
            <div className="ui-stack ui-stack--sm">
              <TextField
                label={t('wsBill.lookupLabel')}
                placeholder={t('wsBill.lookupPlaceholder')}
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                data-testid="ws-buyer-lookup-input"
              />
              <ButtonRow>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setShowQrScan(true)}
                >
                  {t('wsBill.scanQrBtn')}
                </Button>
                <Button
                  variant="primary"
                  disabled={busy || !lookupInput.trim()}
                  onClick={() => void runLookup(lookupInput)}
                  data-testid="ws-buyer-lookup-btn"
                >
                  {t('wsBill.lookupBtn')}
                </Button>
              </ButtonRow>

              {buyer ? (
                <div className="ui-banner ui-banner--success" data-testid="ws-buyer-matched">
                  <div>
                    <strong>{buyer.storeName}</strong> ({buyer.ownerName} · {buyer.phone})
                    <div className="ui-text-muted">
                      GSTIN: {buyer.gstinCode || 'Unregistered'} · Prior orders: {buyer.totalOrders} · Unpaid: {formatRupees(buyer.unpaidPaise / 100)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="ui-stack ui-stack--sm">
                  <div className="ui-text-muted">{t('wsBill.walkInHeading')}</div>
                  <FormGrid cols={2}>
                    <TextField
                      label={t('wsBill.walkInNameLabel')}
                      value={rawBuyerName}
                      onChange={(e) => setRawBuyerName(e.target.value)}
                    />
                    <TextField
                      label={t('wsBill.walkInPhoneLabel')}
                      value={rawBuyerPhone}
                      onChange={(e) => setRawBuyerPhone(e.target.value)}
                    />
                  </FormGrid>
                </div>
              )}
            </div>
          </Card>

          <StickyActionBar
            left={
              <Button variant="secondary" onClick={() => setStep(1)}>
                {t('wsBill.back')}
              </Button>
            }
          >
            <Button
              variant="primary"
              onClick={() => setStep(3)}
              data-testid="ws-wizard-next-payment"
            >
              {t('wsBill.nextPayment')}
            </Button>
          </StickyActionBar>
        </div>
      )}

      {step === 3 && (
        <div className="ui-stack ui-stack--md">
          <Card>
            <div className="ui-stack ui-stack--sm">
              <div className="ui-row-between">
                <strong>{buyer ? buyer.storeName : rawBuyerName || 'Walk-in Buyer'}</strong>
                <Badge tone={buyer ? 'success' : 'neutral'}>
                  {buyer ? t('wsBill.counterBadge') : t('wsBill.memoBadge')}
                </Badge>
              </div>
              <div className="ui-text-muted">
                {selectedItems.length} SKU(s) · {t('wsBill.estSubtotal')}: <strong>{formatRupees(estTotalPaise / 100)}</strong>
              </div>
            </div>
          </Card>

          <div className="ui-stack ui-stack--xs">
            <strong>{t('wsBill.payMethodLabel')}</strong>
            <RadioCards
              value={paymentMethod}
              onChange={setPaymentMethod}
              options={[
                { value: 'cash', title: t('wsBill.payCash') },
                { value: 'upi', title: t('wsBill.payUpi') },
                { value: 'pay_later', title: t('wsBill.payLater') },
              ]}
            />
          </div>

          <StickyActionBar
            left={
              <Button variant="secondary" onClick={() => setStep(2)}>
                {t('wsBill.back')}
              </Button>
            }
          >
            <Button
              variant="primary"
              disabled={busy || selectedItems.length === 0}
              onClick={() => void handleSubmit()}
              data-testid="ws-create-bill-submit"
            >
              {t('wsBill.createBtn')}
            </Button>
          </StickyActionBar>
        </div>
      )}

      {showQrScan && (
        <QrScannerModal
          mode="customer"
          onClose={() => setShowQrScan(false)}
          onDetected={(val) => {
            setLookupInput(val);
            setShowQrScan(false);
            void runLookup(val);
          }}
        />
      )}
    </div>
  );
}
