import { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { uploadInventoryPhotoApi } from '../../../data/shopDatabase';
import {
  fetchCatalogEnrichmentStatusApi,
  fetchWholesalerDashboardApi,
  updateWholesalerCatalogueItemApi,
  updateWholesalerSettingsApi,
  type WholesalerDashboardDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';
import { Button, ButtonRow, ErrorState, FormGrid, Modal, NumberField, SkeletonCard, Switch, TextField } from '../../../ui';

type InvItem = WholesalerDashboardDto['inventory'][number];

export function WholesalerCataloguePage() {
  const { notify, realtimeTick, isAuthenticated, setModal } = useAppContext();
  const { t, formatRupees } = useI18n();
  const [data, setData] = useState<WholesalerDashboardDto | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [enrich, setEnrich] = useState<{ pendingCount: number; completedCount: number; failedCount: number } | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'rows'>('cards');
  const [editing, setEditing] = useState<InvItem | null>(null);
  const [sellingUnit, setSellingUnit] = useState('case');
  const [retailUnits, setRetailUnits] = useState('1');
  const [minOrdQty, setMinOrdQty] = useState('1');
  const [sellRupees, setSellRupees] = useState('0');
  const [mrpRupees, setMrpRupees] = useState('0');
  const [stockQty, setStockQty] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error(t('wsCat.loadError'))), 15000);
      });
      const [d, e] = await Promise.race([
        Promise.all([
          fetchWholesalerDashboardApi(),
          fetchCatalogEnrichmentStatusApi().catch(() => null),
        ]),
        timeoutPromise,
      ]);
      setData(d);
      if (e) setEnrich(e);
    } catch (err) {
      setLoadError(err instanceof Error && err.message ? err.message : t('wsCat.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load, realtimeTick]);

  useLiveResource(load, [realtimeTick, isAuthenticated]);

  const openEdit = (item: InvItem) => {
    setEditing(item);
    setSellingUnit(item.sellingUnit || 'pack');
    setRetailUnits(String(item.retailUnitsPerUnit ?? 1));
    setMinOrdQty(String(item.minOrderQty ?? 1));
    setSellRupees((item.unitPaise / 100).toFixed(2));
    setMrpRupees((item.mrpPaise / 100).toFixed(2));
    setStockQty(String(item.stockQty));
    setIsActive(item.isActive !== false);
    setPhotoBase64(null);
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await updateWholesalerCatalogueItemApi(editing.id, {
        unitPaise: Math.round(Number(sellRupees) * 100),
        mrpPaise: Math.round(Number(mrpRupees) * 100),
        stockQty: Math.max(0, Math.floor(Number(stockQty) || 0)),
        isActive,
        sellingUnit: sellingUnit.trim() || 'pack',
        retailUnitsPerUnit: Math.max(1, Math.floor(Number(retailUnits) || 1)),
        minOrderQty: Math.max(1, Math.floor(Number(minOrdQty) || 1)),
      });
      if (photoBase64) {
        await uploadInventoryPhotoApi(editing.id, photoBase64);
      }
      notify('Wholesale catalogue item updated.');
      setEditing(null);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save item');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="ui-stack ui-stack--sm" data-testid="wholesaler-catalogue-loading">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div data-testid="wholesaler-catalogue-error">
        <ErrorState
          message={loadError}
          retryLabel={t('wsCat.retryBtn')}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div data-testid="wholesaler-catalogue-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('wsCat.heading')}</div>
          <h1>{data.shop.storeName}</h1>
          <p>
            {data.inventory.length} bulk SKUs
            {enrich ? ` · Enrichment: ${enrich.completedCount} done, ${enrich.pendingCount} pending` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="outline" onClick={() => setViewMode(viewMode === 'cards' ? 'rows' : 'cards')} data-testid="ws-cat-view-toggle">
            View: {viewMode === 'cards' ? 'Cards' : 'Table'}
          </button>
          <button
            type="button"
            className="outline"
            onClick={async () => {
              await updateWholesalerSettingsApi({ wsPriceInclTax: !data.shop.wsPriceInclTax });
              notify(data.shop.wsPriceInclTax ? 'Switched to GST-exclusive pricing' : 'Switched to GST-inclusive pricing');
              await load();
            }}
          >
            {data.shop.wsPriceInclTax ? 'Tax-Inclusive' : 'Tax-Exclusive'}
          </button>
          <button type="button" className="primary" onClick={() => setModal('Add product')}>
            + Add Bulk SKU
          </button>
        </div>
      </div>

      {viewMode === 'cards' ? (
        <div className="products" data-testid="ws-catalogue-grid">
          {data.inventory.map((item) => (
            <article className="product" key={item.id} data-testid={`ws-cat-card-${item.id}`}>
              {item.ownPreviewUrl && (
                <div className="product-image">
                  <img src={item.ownPreviewUrl} alt={item.itemName} />
                </div>
              )}
              <small>{item.brandName}</small>
              <h3>{item.itemName}</h3>
              <p>
                {item.packLabel} · Unit: {item.sellingUnit || 'pack'} ({item.retailUnitsPerUnit ?? 1} retail units)
              </p>
              <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>
                Min qty: {item.minOrderQty ?? 1} · Stock: {item.availableQty} · GST {item.gstBps / 100}%
              </div>
              <div className="product-bottom">
                <strong>{formatRupees(item.unitPaise / 100)}</strong>
                <button type="button" className="outline" onClick={() => openEdit(item)} data-testid={`ws-edit-item-${item.id}`}>
                  {t('catalogue.editBtn')}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <table className="adm-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Selling Unit</th>
                <th>Retail Units</th>
                <th>Min Qty</th>
                <th>Rate</th>
                <th>Stock</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.inventory.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.brandName}</strong> {item.itemName}</td>
                  <td>{item.sellingUnit || 'pack'}</td>
                  <td>{item.retailUnitsPerUnit ?? 1}</td>
                  <td>{item.minOrderQty ?? 1}</td>
                  <td>{formatRupees(item.unitPaise / 100)}</td>
                  <td>{item.availableQty}</td>
                  <td>
                    <button type="button" className="outline" onClick={() => openEdit(item)}>
                      {t('catalogue.editBtn')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal
          onClose={() => setEditing(null)}
          title={`${editing.brandName} ${editing.itemName}`}
          testId="ws-cat-edit-modal"
          footer={
            <ButtonRow>
              <Button variant="secondary" onClick={() => setEditing(null)}>{t('common.close')}</Button>
              <Button variant="primary" loading={saving} onClick={() => void handleSaveEdit()} data-testid="ws-save-cat-edit-btn">
                {t('profileEdit.saveBtn')}
              </Button>
            </ButtonRow>
          }
        >
          <div className="ui-stack">
            <TextField
              label={t('wsCat.sellingUnitLabel')}
              value={sellingUnit}
              onChange={(e) => setSellingUnit(e.target.value)}
              data-testid="ws-edit-selling-unit"
            />
            <FormGrid cols={2}>
              <NumberField
                label={t('wsCat.retailUnitsLabel')}
                min="1"
                value={retailUnits}
                onChange={(e) => setRetailUnits(e.target.value)}
                data-testid="ws-edit-retail-units"
              />
              <NumberField
                label={t('wsCat.minOrderQtyLabel')}
                min="1"
                value={minOrdQty}
                onChange={(e) => setMinOrdQty(e.target.value)}
                data-testid="ws-edit-min-ord-qty"
              />
              <NumberField
                label={t('catalogue.sellPriceLabel')}
                prefix="₹"
                decimal
                step="0.01"
                min="0.01"
                value={sellRupees}
                onChange={(e) => setSellRupees(e.target.value)}
              />
              <NumberField
                label={t('catalogue.mrpLabel')}
                prefix="₹"
                decimal
                step="0.01"
                min="0.01"
                value={mrpRupees}
                onChange={(e) => setMrpRupees(e.target.value)}
              />
              <NumberField
                label={t('catalogue.stockQtyLabel')}
                min="0"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
              />
            </FormGrid>
            <Switch label={t('catalogue.activeToggle')} checked={isActive} onChange={setIsActive} />
            <label className="ui-btn ui-btn-secondary">
              <span>{t('catalogue.photoUploadLabel')}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="ui-sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const rd = new FileReader();
                  rd.onload = () => { if (typeof rd.result === 'string') setPhotoBase64(rd.result); };
                  rd.readAsDataURL(f);
                }}
              />
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
