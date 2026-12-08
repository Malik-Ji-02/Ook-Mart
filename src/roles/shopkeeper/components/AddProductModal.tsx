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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
        <button className="close" onClick={onClose} aria-label={t('common.close')}>×</button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <span style={{ background: '#eaf4e0', color: '#275d39', padding: '4px 10px', borderRadius: '12px', fontSize: '10.5px', fontWeight: 800 }}>
            {t('addProduct.badge')}
          </span>
        </div>

        <h2 style={{ fontSize: '19px', color: '#1a492c', margin: '0 0 6px 0' }}>{t('addProduct.title')}</h2>

        {step === 'form' && (
          <>
            <p style={{ color: '#74836c', fontSize: '11px', margin: '0 0 14px 0' }}>{t('addProduct.subtitle')}</p>
            <div style={{ background: '#f6f9f1', border: '1px solid #dce8ce', borderRadius: '10px', padding: '12px', fontSize: '11px', color: '#445f40', marginBottom: '14px', lineHeight: '1.5' }}>
              <div style={{ fontWeight: 700, color: '#245534', marginBottom: '4px' }}>{t('addProduct.noticeTitle')}</div>
              {t('addProduct.noticeBody')}
            </div>

            <form onSubmit={(e) => { void handleFindOrCreate(e); }} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                  {t('addProduct.nameLabel')}
                </label>
                <input className="field" style={{ margin: 0, padding: '9px 12px' }} placeholder={t('addProduct.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} required />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.brandLabel')}</label>
                  <input className="field" style={{ margin: 0, padding: '9px 12px' }} placeholder={t('addProduct.brandPlaceholder')} value={brand} onChange={(e) => setBrand(e.target.value)} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.barcodeLabel')}</label>
                  <input className="field" style={{ margin: 0, padding: '9px 12px' }} placeholder={t('addProduct.barcodePlaceholder')} value={barcodeEan} onChange={(e) => setBarcodeEan(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.packQtyLabel')}</label>
                  <input className="field" style={{ margin: 0, padding: '9px 10px' }} value={packQty} onChange={(e) => setPackQty(e.target.value)} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.unitLabel')}</label>
                  <select className="field" style={{ margin: 0, padding: '9px 10px' }} value={packUnit} onChange={(e) => setPackUnit(e.target.value)}>
                    <option value="kg">kg</option><option value="g">g</option><option value="L">L</option><option value="ml">ml</option><option value="pcs">pcs</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.openingStockLabel')}</label>
                  <input type="number" className="field" style={{ margin: 0, padding: '9px 10px' }} value={stockQty} onChange={(e) => setStockQty(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.mrpLabel')}</label>
                  <input type="number" className="field" style={{ margin: 0, padding: '9px 12px' }} placeholder="e.g. 660" value={mrp} onChange={(e) => setMrp(e.target.value)} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.priceLabel')}</label>
                  <input type="number" className="field" style={{ margin: 0, padding: '9px 12px' }} placeholder="e.g. 630" value={price} onChange={(e) => setPrice(e.target.value)} required />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.catLabel')}</label>
                <select className="field" style={{ margin: 0, padding: '9px 10px' }} value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="All essentials">All essentials</option><option value="Dairy & eggs">Dairy & eggs</option><option value="Atta, rice & dal">Atta, rice & dal</option>
                  <option value="Fruits & vegetables">Fruits & vegetables</option><option value="Snacks & drinks">Snacks & drinks</option><option value="Home essentials">Home essentials</option><option value="Personal care">Personal care</option>
                </select>
              </div>

              <button type="submit" className="primary" style={{ width: '100%', padding: '12px', marginTop: '6px', fontSize: '12px' }} disabled={loading}>
                {loading ? t('addProduct.submittingBtn') : t('addProduct.submitBtn')}
              </button>
            </form>
          </>
        )}

        {step === 'confirm' && (
          <div>
            <p style={{ fontSize: '12px', color: '#2b4d32', fontWeight: 700, marginBottom: '10px' }}>
              {t('addProduct.confirmPrompt')}
            </p>
            <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
              {candidates.map((c) => (
                <div key={c.catItemId} style={{ background: '#f6f9f1', border: '1px solid #d5e2c6', borderRadius: '10px', padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div>
                    <strong style={{ fontSize: '12.5px', color: '#1a492c' }}>{c.brandName} {c.itemName}</strong>
                    <div style={{ fontSize: '11px', color: '#5d6e54' }}>
                      {c.packQty} {c.packUnit} · HSN {c.hsnCode || 'Pending'} · GST {(c.gstBps / 100).toFixed(0)}% · {c.verifyState}
                    </div>
                  </div>
                  <button type="button" className="primary" disabled={loading} onClick={() => { void handleAttachExisting(c); }}>
                    {t('addProduct.attachBtn')}
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="outline" style={{ flex: 1 }} disabled={loading} onClick={() => { void handleCreateNewCatalog(); }}>
                {t('addProduct.createNewBtn')}
              </button>
              <button type="button" className="outline" onClick={() => setStep('form')}>{t('addProduct.backBtn')}</button>
            </div>
          </div>
        )}

        {step === 'tax' && activeCatalog && (
          <form onSubmit={(e) => { void handleConfirmTax(e); }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#f6f9f1', border: '1px solid #d5e2c6', borderRadius: '10px', padding: '12px', fontSize: '11.5px' }}>
              <strong>{activeCatalog.brandName} {activeCatalog.itemName}</strong> ({activeCatalog.packQty} {activeCatalog.packUnit})
              <div style={{ color: '#64765b', marginTop: '4px' }}>
                {t('addProduct.provenanceNotice', { state: activeCatalog.verifyState })}
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.confirmHsnLabel')}</label>
              <input className="field" style={{ margin: 0, padding: '9px 12px' }} value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} placeholder="e.g. 04012000" required />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>{t('addProduct.confirmGstLabel')}</label>
              <select className="field" style={{ margin: 0, padding: '9px 12px' }} value={gstBps} onChange={(e) => setGstBps(e.target.value)}>
                <option value="0">{t('addProduct.gstExempt')}</option>
                <option value="500">{t('addProduct.gstRateOption', { pct: '5' })}</option>
                <option value="1200">{t('addProduct.gstRateOption', { pct: '12' })}</option>
                <option value="1800">{t('addProduct.gstRateOption', { pct: '18' })}</option>
                <option value="2800">{t('addProduct.gstRateOption', { pct: '28' })}</option>
              </select>
            </div>
            <button type="submit" className="primary" style={{ padding: '12px' }} disabled={loading}>
              {loading ? t('addProduct.confirmingBtn') : t('addProduct.confirmTaxBtn')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
