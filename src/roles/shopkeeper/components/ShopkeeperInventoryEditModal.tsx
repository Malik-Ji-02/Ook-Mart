import React, { useState } from 'react';
import {
  confirmInventoryTaxApi,
  patchShopInventoryItemApi,
  uploadInventoryPhotoApi,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { resolveProductPhotoSrc } from '../../../shared/media';

interface Props {
  item: ShopInventoryItemDto;
  onClose: () => void;
  onSaved: () => void;
  notify: (msg: string) => void;
}

export function ShopkeeperInventoryEditModal({ item, onClose, onSaved, notify }: Props) {
  const { t } = useI18n();
  const [sellRupees, setSellRupees] = useState((item.sellPaise / 100).toFixed(2));
  const [mrpRupees, setMrpRupees] = useState((item.mrpPaise / 100).toFixed(2));
  const [stockQty, setStockQty] = useState(String(item.stockQty));
  const [lowThresh, setLowThresh] = useState(String(item.lowThresh));
  const [isActive, setIsActive] = useState(item.isActive);
  const [hsnCode, setHsnCode] = useState(item.hsnCode || '');
  const [gstBps, setGstBps] = useState(String(item.effectiveGstBps));
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>(
    item.ownPreviewUrl || resolveProductPhotoSrc(item, 350),
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErr('Photo must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoBase64(reader.result);
        setPhotoPreview(reader.result);
        setErr(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const nextMrpPaise = Math.round(Number(mrpRupees) * 100);
    const nextSellPaise = Math.round(Number(sellRupees) * 100);
    const nextStock = Math.floor(Number(stockQty));
    const nextLow = Math.floor(Number(lowThresh));

    if (!Number.isInteger(nextMrpPaise) || nextMrpPaise <= 0) {
      setErr('MRP must be greater than 0.');
      return;
    }
    if (!Number.isInteger(nextSellPaise) || nextSellPaise <= 0 || nextSellPaise > nextMrpPaise) {
      setErr('Selling price must be > 0 and <= MRP.');
      return;
    }
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      setErr('Stock quantity must be 0 or more.');
      return;
    }

    setSaving(true);
    try {
      await patchShopInventoryItemApi(item.id, {
        mrpPaise: nextMrpPaise,
        sellPaise: nextSellPaise,
        stockQty: nextStock,
        lowThresh: Math.max(0, nextLow),
        isActive,
      });

      const cleanHsn = hsnCode.replace(/\D/g, '');
      const cleanGst = Math.round(Number(gstBps));
      if (cleanHsn || (Number.isInteger(cleanGst) && cleanGst !== item.effectiveGstBps)) {
        await confirmInventoryTaxApi(item.id, {
          hsnCode: cleanHsn || undefined,
          gstBpsOvrd: Number.isInteger(cleanGst) ? cleanGst : undefined,
        });
      }

      if (photoBase64) {
        await uploadInventoryPhotoApi(item.id, photoBase64);
        notify(t('catalogue.photoUploaded'));
      } else {
        notify(t('catalogue.savedToast'));
      }

      onSaved();
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save inventory item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="inventory-edit-modal">
      <div className="modal-card" style={{ maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="modal-head">
          <h2>{t('catalogue.editModalTitle')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div style={{ marginBottom: '12px', padding: '10px', borderRadius: '8px', background: '#f8fafc' }}>
          <div style={{ fontWeight: 700 }}>{item.brand} — {item.name} ({item.size})</div>
          <small style={{ color: '#64748b' }}>{t('catalogue.catalogReadOnlyNote')}</small>
        </div>

        <form onSubmit={handleSubmit} className="stack" style={{ gap: '10px' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <img
              src={photoPreview}
              alt={item.name}
              style={{ width: '72px', height: '72px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #e2e8f0' }}
            />
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                {t('catalogue.photoUploadLabel')}
              </label>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} data-testid="inv-photo-file" />
              {item.ownImgStatus && item.ownImgStatus !== 'none' && (
                <div style={{ fontSize: '12px', marginTop: '4px', color: item.ownImgStatus === 'rejected' ? '#b91c1c' : '#334155' }}>
                  {t('catalogue.photoStatusLabel', { status: item.ownImgStatus })}
                  {item.ownImgRejectReason ? ` — ${item.ownImgRejectReason}` : ''}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <label>
              <span>{t('catalogue.sellPriceLabel')}</span>
              <input type="number" step="0.01" min="0.01" value={sellRupees} onChange={(e) => setSellRupees(e.target.value)} required data-testid="edit-sell-input" />
            </label>
            <label>
              <span>{t('catalogue.mrpLabel')}</span>
              <input type="number" step="0.01" min="0.01" value={mrpRupees} onChange={(e) => setMrpRupees(e.target.value)} required data-testid="edit-mrp-input" />
            </label>
            <label>
              <span>{t('catalogue.stockQtyLabel')}</span>
              <input type="number" min="0" value={stockQty} onChange={(e) => setStockQty(e.target.value)} required data-testid="edit-stock-input" />
            </label>
            <label>
              <span>{t('catalogue.lowThreshLabel')}</span>
              <input type="number" min="0" value={lowThresh} onChange={(e) => setLowThresh(e.target.value)} required />
            </label>
            <label>
              <span>HSN</span>
              <input type="text" value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} placeholder="e.g. 1006" />
            </label>
            <label>
              <span>GST (bps)</span>
              <input type="number" min="0" max="2800" step="100" value={gstBps} onChange={(e) => setGstBps(e.target.value)} />
            </label>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} data-testid="edit-active-checkbox" />
            <span>{t('catalogue.activeToggle')}</span>
          </label>

          {err && <div style={{ color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>{err}</div>}

          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '6px' }}>
            <button type="button" className="outline" onClick={onClose}>{t('common.close')}</button>
            <button type="submit" className="primary" disabled={saving} data-testid="save-inv-edit-btn">
              {t('profileEdit.saveBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
