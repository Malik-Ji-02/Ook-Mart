import { useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { patchShopMeApi } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';

function maskUpi(vpa: string | null | undefined): string | null {
  if (!vpa) return null;
  const parts = vpa.split('@');
  if (parts.length !== 2) return '***';
  return `${parts[0].slice(0, Math.min(2, parts[0].length))}***@${parts[1]}`;
}

export function ShopkeeperUpiSettings({
  initialUpiVpa,
  initialDelivGstBps,
  onUpdated,
}: {
  initialUpiVpa: string | null;
  initialDelivGstBps: number;
  onUpdated: () => void;
}) {
  const { notify } = useAppContext();
  const { t } = useI18n();
  const [upiVpa, setUpiVpa] = useState(initialUpiVpa || '');
  const [delivGstBps, setDelivGstBps] = useState(String(initialDelivGstBps || 0));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setUpiVpa(initialUpiVpa || '');
    setDelivGstBps(String(initialDelivGstBps || 0));
  }, [initialUpiVpa, initialDelivGstBps]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await patchShopMeApi({
        upiVpa: upiVpa.trim() || null,
        delivGstBps: Number(delivGstBps),
      } as Record<string, unknown>);
      onUpdated();
      notify(t('pos.upiSavedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save UPI settings');
    } finally {
      setBusy(false);
    }
  };

  const masked = maskUpi(initialUpiVpa);

  return (
    <form
      onSubmit={(e) => {
        void handleSave(e);
      }}
      style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '10px' }}
    >
      <strong style={{ fontSize: '14px', color: '#1a492c' }}>{t('pos.upiHeading')}</strong>
      <div style={{ background: '#fff7e6', border: '1px solid #f2c97d', borderRadius: '8px', padding: '10px', fontSize: '11.5px', color: '#704407', lineHeight: 1.45 }}>
        {t('pos.upiNote')}
      </div>
      <div style={{ fontSize: '12px', color: '#455a3e' }}>
        {masked ? t('pos.upiCurrentMasked', { masked }) : t('pos.upiNotSet')}
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <input
          className="field"
          style={{ margin: 0, padding: '8px 10px', flex: 1, minWidth: '180px' }}
          placeholder={t('pos.upiPlaceholder')}
          value={upiVpa}
          onChange={(e) => setUpiVpa(e.target.value)}
        />
        <select
          aria-label={t('pos.delivGstLabel')}
          value={delivGstBps}
          onChange={(e) => setDelivGstBps(e.target.value)}
          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        >
          <option value="0">Delivery GST: 0% (CA review required)</option>
          <option value="500">Delivery GST: 5%</option>
          <option value="1800">Delivery GST: 18%</option>
        </select>
        <button type="submit" className="primary" disabled={busy}>
          {t('pos.saveUpiBtn')}
        </button>
      </div>
    </form>
  );
}
