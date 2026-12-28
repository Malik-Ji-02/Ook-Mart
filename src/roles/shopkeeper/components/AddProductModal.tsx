import React, { useState } from 'react';
import {
  attachFromCatalogApi,
  confirmInventoryTaxApi,
  createNewCatalogProductApi,
  fetchEnrichJobStatusApi,
  matchCatalogProductApi,
  type CatalogItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import {
  Badge,
  Button,
  ButtonRow,
  Card,
  FormGrid,
  Modal,
  NumberField,
  SelectField,
  TextField,
} from '../../../ui';

interface Props {
  onClose: () => void;
  onProductAdded: (newProduct: any) => void;
  notify: (msg: string) => void;
}

type ModalStep = 'form' | 'confirm' | 'tax';

export default function AddProductModal({ onClose, onProductAdded, notify }: Props) {
  const { t } = useI18n();
  const [step, setStep] = useState<ModalStep>('form');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcodeEan, setBarcodeEan] = useState('');
  const [packQty, setPackQty] = useState('1');
  const [packUnit, setPackUnit] = useState('kg');
  const [mrp, setMrp] = useState('');
  const [price, setPrice] = useState('');
  const [stockQty, setStockQty] = useState('15');
  const [category, setCategory] = useState('All essentials');
  const [loading, setLoading] = useState(false);

  const [candidates, setCandidates] = useState<CatalogItemDto[]>([]);
  const [activeInvId, setActiveInvId] = useState<string>('');
  const [activeCatalog, setActiveCatalog] = useState<CatalogItemDto | null>(null);
  const [hsnCode, setHsnCode] = useState('');
  const [gstBps, setGstBps] = useState('500');

  const mrpPaise = Math.max(100, Math.round((Number(mrp) || Number(price) || 100) * 100));
  const sellPaise = Math.min(mrpPaise, Math.max(100, Math.round((Number(price) || Number(mrp) || 95) * 100)));
  const stockNum = Math.max(0, Math.floor(Number(stockQty) || 0));

  const handleFindOrCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const match = await matchCatalogProductApi({
        barcodeEan: barcodeEan.trim() || undefined,
        brand: brand.trim() || 'Local Brand',
        itemName: name.trim(),
        packQty: packQty.trim() || '1',
        packUnit: packUnit.trim() || 'pcs',
      });
      if (match.candidates.length > 0) {
        setCandidates(match.candidates);
        setStep('confirm');
      } else {
        await handleCreateNewCatalog();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : t('addProduct.toastOffline', { name: name.trim() }));
    } finally {
      setLoading(false);
    }
  };

  const handleAttachExisting = async (cand: CatalogItemDto) => {
    setLoading(true);
    try {
      const attached = await attachFromCatalogApi({
        catItemId: cand.catItemId,
        mrpPaise,
        sellPaise,
        stockQty: stockNum,
      });
      setActiveInvId(attached.inventoryItemId);
      setActiveCatalog(attached.catalogItem);
      setHsnCode(attached.catalogItem.hsnCode || '');
      setGstBps(String(attached.catalogItem.gstBps ?? 500));
      setStep('tax');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to attach product');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateNewCatalog = async () => {
    setLoading(true);
    try {
      const res = await createNewCatalogProductApi({
        barcodeEan: barcodeEan.trim() || undefined,
        brand: brand.trim() || 'Local Brand',
        itemName: name.trim(),
        packQty: packQty.trim() || '1',
        packUnit: packUnit.trim() || 'pcs',
        categoryCode: category,
        mrpPaise,
        sellPaise,
        stockQty: stockNum,
      });

      let enrichedCat = res.catalogItem;
      if (res.job?.id) {
        for (let i = 0; i < 12; i++) {
          const poll = await fetchEnrichJobStatusApi(res.job.id);
          if (poll.job.jobState === 'succeeded' && poll.job.catalogItem) {
            enrichedCat = poll.job.catalogItem;
            break;
          }
          if (poll.job.jobState === 'failed') break;
          await new Promise((r) => setTimeout(r, 120));
        }
      }

      setActiveInvId(res.inventoryItemId);
      setActiveCatalog(enrichedCat);
      setHsnCode(enrichedCat.hsnCode || '');
      setGstBps(String(enrichedCat.gstBps ?? 500));
      setStep('tax');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create product');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmTax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvId) return;
    setLoading(true);
    try {
      const confirmed = await confirmInventoryTaxApi(activeInvId, {
        hsnCode: hsnCode.trim() || undefined,
        gstBpsOvrd: Number(gstBps),
      });
      const cat = confirmed.catalogItem || activeCatalog;
      notify(t('addProduct.toastSuccess', { name: cat?.itemName || name.trim() }));
      onProductAdded({
        id: activeInvId,
        name: cat?.itemName || name.trim(),
        brand: cat?.brandName || brand.trim() || 'Local Brand',
        size: cat ? `${cat.packQty} ${cat.packUnit}` : `${packQty} ${packUnit}`,
        price: Math.round(sellPaise / 100),
        original_price: Math.round(mrpPaise / 100),
        category: cat?.categoryCode || category,
        img: 'photo-1542838132-92c53300491e',
      });
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to confirm HSN/GST');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal onClose={onClose} title={t('addProduct.title')} testId="add-product-modal">
      <div className="ui-stack">
        <div>
          <Badge tone="info">{t('addProduct.badge')}</Badge>
        </div>

        {step === 'form' && (
          <form onSubmit={(e) => { void handleFindOrCreate(e); }} className="ui-stack">
            <p className="ui-page-sub">{t('addProduct.subtitle')}</p>
            <Card className="ui-stack-sm">
              <div className="ui-field-label">{t('addProduct.noticeTitle')}</div>
              <div className="ui-field-hint">{t('addProduct.noticeBody')}</div>
            </Card>

            <TextField
              label={t('addProduct.nameLabel').replace(/\s*\*$/, '')}
              placeholder={t('addProduct.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <FormGrid cols={2}>
              <TextField
                label={t('addProduct.brandLabel').replace(/\s*\*$/, '')}
                placeholder={t('addProduct.brandPlaceholder')}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
              />
              <TextField
                label={t('addProduct.barcodeLabel')}
                placeholder={t('addProduct.barcodePlaceholder')}
                value={barcodeEan}
                onChange={(e) => setBarcodeEan(e.target.value)}
              />
              <TextField
                label={t('addProduct.packQtyLabel')}
                value={packQty}
                onChange={(e) => setPackQty(e.target.value)}
                required
              />
              <SelectField
                label={t('addProduct.unitLabel')}
                value={packUnit}
                onChange={(e) => setPackUnit(e.target.value)}
                options={[
                  { value: 'kg', label: 'kg' },
                  { value: 'g', label: 'g' },
                  { value: 'L', label: 'L' },
                  { value: 'ml', label: 'ml' },
                  { value: 'pcs', label: 'pcs' },
                ]}
              />
              <NumberField
                label={t('addProduct.openingStockLabel')}
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                required
              />
              <SelectField
                label={t('addProduct.catLabel')}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                options={[
                  { value: 'All essentials', label: 'All essentials' },
                  { value: 'Dairy & eggs', label: 'Dairy & eggs' },
                  { value: 'Atta, rice & dal', label: 'Atta, rice & dal' },
                  { value: 'Fruits & vegetables', label: 'Fruits & vegetables' },
                  { value: 'Snacks & drinks', label: 'Snacks & drinks' },
                  { value: 'Home essentials', label: 'Home essentials' },
                  { value: 'Personal care', label: 'Personal care' },
                ]}
              />
              <NumberField
                label={t('addProduct.mrpLabel').replace(/\s*\*$/, '')}
                prefix="₹"
                decimal
                placeholder="e.g. 660"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                required
              />
              <NumberField
                label={t('addProduct.priceLabel').replace(/\s*\*$/, '')}
                prefix="₹"
                decimal
                placeholder="e.g. 630"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
              />
            </FormGrid>

            <Button type="submit" variant="primary" fullWidth loading={loading}>
              {loading ? t('addProduct.submittingBtn') : t('addProduct.submitBtn')}
            </Button>
          </form>
        )}

        {step === 'confirm' && (
          <div className="ui-stack">
            <p className="ui-field-label">{t('addProduct.confirmPrompt')}</p>
            <div className="ui-stack-sm">
              {candidates.map((c) => (
                <Card key={c.catItemId} className="ui-stack-sm">
                  <div>
                    <strong>{c.brandName} {c.itemName}</strong>
                    <div className="ui-field-hint">
                      {c.packQty} {c.packUnit} · HSN {c.hsnCode || 'Pending'} · GST {(c.gstBps / 100).toFixed(0)}% · {c.verifyState}
                    </div>
                  </div>
                  <Button variant="primary" loading={loading} onClick={() => { void handleAttachExisting(c); }}>
                    {t('addProduct.attachBtn')}
                  </Button>
                </Card>
              ))}
            </div>
            <ButtonRow>
              <Button variant="secondary" onClick={() => setStep('form')}>{t('addProduct.backBtn')}</Button>
              <Button variant="secondary" loading={loading} onClick={() => { void handleCreateNewCatalog(); }}>
                {t('addProduct.createNewBtn')}
              </Button>
            </ButtonRow>
          </div>
        )}

        {step === 'tax' && activeCatalog && (
          <form onSubmit={(e) => { void handleConfirmTax(e); }} className="ui-stack">
            <Card className="ui-stack-sm">
              <strong>{activeCatalog.brandName} {activeCatalog.itemName}</strong> ({activeCatalog.packQty} {activeCatalog.packUnit})
              <div className="ui-field-hint">
                {t('addProduct.provenanceNotice', { state: activeCatalog.verifyState })}
              </div>
            </Card>
            <TextField
              label={t('addProduct.confirmHsnLabel')}
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g. 04012000"
              required
            />
            <SelectField
              label={t('addProduct.confirmGstLabel')}
              value={gstBps}
              onChange={(e) => setGstBps(e.target.value)}
              options={[
                { value: '0', label: t('addProduct.gstExempt') },
                { value: '500', label: t('addProduct.gstRateOption', { pct: '5' }) },
                { value: '1200', label: t('addProduct.gstRateOption', { pct: '12' }) },
                { value: '1800', label: t('addProduct.gstRateOption', { pct: '18' }) },
                { value: '2800', label: t('addProduct.gstRateOption', { pct: '28' }) },
              ]}
            />
            <Button type="submit" variant="primary" fullWidth loading={loading}>
              {loading ? t('addProduct.confirmingBtn') : t('addProduct.confirmTaxBtn')}
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
