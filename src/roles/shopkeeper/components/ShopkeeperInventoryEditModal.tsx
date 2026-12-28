import React, { useState } from 'react';
import {
  confirmInventoryTaxApi,
  patchShopInventoryItemApi,
  uploadInventoryPhotoApi,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import {
  Badge,
  Button,
  ButtonRow,
  Card,
  ConfirmDialog,
  FormGrid,
  Modal,
  NumberField,
  Switch,
  TextField,
} from '../../../ui';

interface Props {
  item: ShopInventoryItemDto;
  onClose: () => void;
  onSaved: () => void;
  notify: (msg: string) => void;
}

export function ShopkeeperInventoryEditModal({ item, onClose, onSaved, notify }: Props) {
  const { t } = useI18n();
  const initialSell = (item.sellPaise / 100).toFixed(2);
  const initialMrp = (item.mrpPaise / 100).toFixed(2);
  const initialStock = String(item.stockQty);
  const initialLow = String(item.lowThresh);
  const initialHsn = item.hsnCode || '';
  const initialGstPct = String(Number((item.effectiveGstBps / 100).toFixed(2)));

  const [sellRupees, setSellRupees] = useState(initialSell);
  const [mrpRupees, setMrpRupees] = useState(initialMrp);
  const [stockQty, setStockQty] = useState(initialStock);
  const [lowThresh, setLowThresh] = useState(initialLow);
  const [isActive, setIsActive] = useState(item.isActive);
  const [hsnCode, setHsnCode] = useState(initialHsn);
  const [gstPercent, setGstPercent] = useState(initialGstPct);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(item.ownPreviewUrl || item.thumbUrl || null);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isDirty =
    sellRupees !== initialSell ||
    mrpRupees !== initialMrp ||
    stockQty !== initialStock ||
    lowThresh !== initialLow ||
    isActive !== item.isActive ||
    hsnCode !== initialHsn ||
    gstPercent !== initialGstPct ||
    photoBase64 !== null ||
    photoRemoved;

  const nextMrpPaise = Math.round(Number(mrpRupees) * 100);
  const nextSellPaise = Math.round(Number(sellRupees) * 100);
  const nextStock = Math.floor(Number(stockQty));
  const nextLow = Math.floor(Number(lowThresh));

  const mrpError = !Number.isFinite(nextMrpPaise) || nextMrpPaise <= 0 ? 'MRP must be greater than ₹0.' : null;
  const sellError =
    !Number.isFinite(nextSellPaise) || nextSellPaise <= 0
      ? 'Selling price must be greater than ₹0.'
      : !mrpError && nextSellPaise > nextMrpPaise
        ? 'Selling price cannot exceed MRP.'
        : null;
  const stockError = !Number.isFinite(nextStock) || nextStock < 0 ? 'Stock cannot be negative.' : null;

  const handleRequestClose = () => {
    if (isDirty && !saving) setConfirmDiscard(true);
    else onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setPhotoErr('Photo must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoBase64(reader.result);
        setPhotoPreview(reader.result);
        setPhotoRemoved(false);
        setPhotoErr(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (mrpError || sellError || stockError) {
      setErr(mrpError || sellError || stockError);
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
      const cleanGstBps = Math.round(Number(gstPercent) * 100);
      if (cleanHsn || (Number.isInteger(cleanGstBps) && cleanGstBps !== item.effectiveGstBps)) {
        await confirmInventoryTaxApi(item.id, {
          hsnCode: cleanHsn || undefined,
          gstBpsOvrd: Number.isInteger(cleanGstBps) ? Math.min(2800, Math.max(0, cleanGstBps)) : undefined,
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
    <>
      <Modal
        onClose={handleRequestClose}
        title="Edit product"
        testId="inventory-edit-modal"
        footer={
          <ButtonRow>
            <Button variant="secondary" onClick={handleRequestClose}>{t('common.close')}</Button>
            <Button type="submit" form="edit-inventory-form" variant="primary" loading={saving} data-testid="save-inv-edit-btn">
              {t('profileEdit.saveBtn')}
            </Button>
          </ButtonRow>
        }
      >
        <form id="edit-inventory-form" onSubmit={handleSubmit} className="ui-stack">
          <Card className="ui-stack-sm">
            <div className="ui-field-label">{item.brand} — {item.name} ({item.size})</div>
            <div className="ui-field-hint">Name, brand and pack size are shared across shops.</div>
          </Card>

          <Card className="ui-stack-sm">
            <div className="ui-btn-row ui-btn-row-start">
              <div className="ui-product-media" style={{ width: '96px', height: '96px' }}>
                {photoPreview && !photoRemoved ? (
                  <img src={photoPreview} alt={item.name} width={96} height={96} />
                ) : (
                  <span className="ui-product-placeholder" aria-hidden="true">
                    {item.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="ui-stack-sm">
                <label className="ui-btn ui-btn-secondary">
                  <span>Change photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="ui-sr-only"
                    onChange={handleFileChange}
                    data-testid="inv-photo-file"
                  />
                </label>
                {photoPreview && !photoRemoved && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setPhotoBase64(null);
                      setPhotoPreview(null);
                      setPhotoRemoved(true);
                    }}
                  >
                    Remove photo
                  </Button>
                )}
              </div>
            </div>
            {item.ownImgStatus && item.ownImgStatus !== 'none' && (
              <Badge tone={item.ownImgStatus === 'rejected' ? 'danger' : item.ownImgStatus === 'approved' ? 'success' : 'warning'}>
                Photo: {item.ownImgStatus}{item.ownImgRejectReason ? ` — ${item.ownImgRejectReason}` : ''}
              </Badge>
            )}
            {photoErr && <div className="ui-field-error">{photoErr}</div>}
          </Card>

          <FormGrid cols={2}>
            <NumberField
              label={t('catalogue.sellPriceLabel')}
              prefix="₹"
              decimal
              step="0.01"
              min="0.01"
              value={sellRupees}
              onChange={(e) => setSellRupees(e.target.value)}
              error={sellError}
              required
              data-testid="edit-sell-input"
            />
            <NumberField
              label={t('catalogue.mrpLabel')}
              prefix="₹"
              decimal
              step="0.01"
              min="0.01"
              value={mrpRupees}
              onChange={(e) => setMrpRupees(e.target.value)}
              error={mrpError}
              required
              data-testid="edit-mrp-input"
            />
            <NumberField
              label={t('catalogue.stockQtyLabel')}
              min="0"
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
              error={stockError}
              required
              data-testid="edit-stock-input"
            />
            <NumberField
              label={t('catalogue.lowThreshLabel')}
              min="0"
              value={lowThresh}
              onChange={(e) => setLowThresh(e.target.value)}
              required
            />
            <TextField
              label="HSN code"
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
              placeholder="e.g. 1006"
            />
            <NumberField
              label="GST rate"
              suffix="%"
              decimal
              min="0"
              max="28"
              step="0.5"
              value={gstPercent}
              onChange={(e) => setGstPercent(e.target.value)}
            />
          </FormGrid>

          <Switch
            label={t('catalogue.activeToggle')}
            hint="Customers can see and order this item when enabled."
            checked={isActive}
            onChange={setIsActive}
            testId="edit-active-checkbox"
          />

          {err && <div className="ui-field-error" role="alert">{err}</div>}
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDiscard}
        title="Discard unsaved changes?"
        message="You have edited product details that have not been saved yet."
        confirmLabel="Discard"
        danger
        onConfirm={onClose}
        onCancel={() => setConfirmDiscard(false)}
      />
    </>
  );
}
