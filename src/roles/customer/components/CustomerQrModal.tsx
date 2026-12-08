import { useEffect, useState } from 'react';
import { fetchQrTokenApi, getAccessToken, rotateQrTokenApi } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { customerStore } from '../../../data/customerStore';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';

interface Props {
  customerName: string;
  onClose: () => void;
  onSimulateScanSuccess?: (message: string) => void;
}

export default function CustomerQrModal({ customerName, onClose }: Props) {
  const { t } = useI18n();
  const { notify } = useAppContext();
  const [qrToken, setQrToken] = useState(customerStore.getQrToken());
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    fetchQrTokenApi()
      .then((res) => {
        if (!cancelled && res.tokenCode) setQrToken(res.tokenCode);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setRotating(true);
    try {
      if (getAccessToken()) {
        const res = await rotateQrTokenApi();
        setQrToken(res.tokenCode);
      } else {
        setQrToken(customerStore.refreshQrToken());
      }
      notify(t('customerQr.rotatedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to rotate QR token');
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal qr-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px', textAlign: 'center' }}>
        <button className="close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>

        <div style={{ display: 'inline-flex', padding: '10px 16px', background: '#eaf4e1', borderRadius: '20px', color: '#275d3a', fontWeight: 700, fontSize: '11px', marginBottom: '14px' }}>
          {t('customerQr.badge')}
        </div>

        <h2 style={{ fontSize: '20px', color: '#1a472d', margin: '0 0 6px 0' }}>{customerName}</h2>
        <p style={{ color: '#7e8a74', fontSize: '11px', margin: '0 0 16px 0' }}>
          {t('customerQr.subtitle')}
        </p>

        {/* Local offline SVG QR Code Container (zero third-party host requests) */}
        <div
          style={{
            background: '#ffffff',
            border: '2px solid #d9e5cf',
            borderRadius: '16px',
            padding: '22px',
            display: 'inline-block',
            boxShadow: '0 8px 30px rgba(36, 75, 45, 0.08)',
            marginBottom: '16px',
          }}
        >
          <LocalQrCode value={`OOK-PASS:${qrToken}:CUSTOMER`} size={180} ariaLabel="Customer Privacy QR Code" />
          <div
            style={{
              marginTop: '12px',
              fontFamily: 'monospace',
              fontSize: '13px',
              fontWeight: 700,
              color: '#265a39',
              background: '#f2f6ee',
              padding: '6px 12px',
              borderRadius: '6px',
              letterSpacing: '1px',
            }}
          >
            {qrToken}
          </div>
        </div>

        {/* Privacy Assurance Banner */}
        <div
          style={{
            background: '#f5f7ee',
            border: '1px solid #dce4d1',
            borderRadius: '10px',
            padding: '12px',
            textAlign: 'left',
            fontSize: '10.5px',
            color: '#55694c',
            lineHeight: '1.6',
            marginBottom: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#285e3c', fontWeight: 700, marginBottom: '4px' }}>
            <span>🔒</span> {t('customerQr.privacyTitle')}
          </div>
          {t('customerQr.privacyBody')}
        </div>

        <button className="outline" style={{ width: '100%', padding: '11px' }} disabled={rotating} onClick={() => { void handleRefresh(); }}>
          {t('customerQr.refreshBtn')}
        </button>
      </div>
    </div>
  );
}
