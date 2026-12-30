import { useEffect, useState } from 'react';
import { fetchQrTokenApi, getAccessToken, rotateQrTokenApi } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { LocalQrCode } from '../../../shared/LocalQrCode';
import { Badge, Button, Card, Modal } from '../../../ui';

interface Props {
  customerName: string;
  onClose: () => void;
  onSimulateScanSuccess?: (message: string) => void;
}

export default function CustomerQrModal({ customerName, onClose }: Props) {
  const { t } = useI18n();
  const { notify } = useAppContext();
  const [qrToken, setQrToken] = useState('');
  const [rotating, setRotating] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) {
      setLoadFailed(true);
      return;
    }
    let cancelled = false;
    fetchQrTokenApi()
      .then((res) => {
        if (!cancelled && res.tokenCode) setQrToken(res.tokenCode);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    if (!getAccessToken()) {
      notify('Sign in to get your customer QR pass.');
      return;
    }
    setRotating(true);
    try {
      const res = await rotateQrTokenApi();
      setQrToken(res.tokenCode);
      setLoadFailed(false);
      notify(t('customerQr.rotatedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to rotate QR token');
    } finally {
      setRotating(false);
    }
  };

  return (
    <Modal onClose={onClose} title={customerName} testId="customer-qr-modal">
      <div className="ui-stack ui-stack--md ui-text-center">
        <div>
          <Badge tone="success">{t('customerQr.badge')}</Badge>
        </div>
        <p className="ui-text-muted">{t('customerQr.subtitle')}</p>

        {/* Local offline SVG QR Code Container (zero third-party host requests) */}
        <Card>
          <div className="ui-stack ui-stack--sm ui-text-center">
            {qrToken ? (
              <>
                <LocalQrCode value={`OOK-PASS:${qrToken}:CUSTOMER`} size={180} ariaLabel="Customer Privacy QR Code" />
                <code className="ui-code-pill">{qrToken}</code>
              </>
            ) : (
              <p className="ui-text-muted">
                {loadFailed ? 'A verified customer QR pass is unavailable. Sign in and try again.' : 'Loading your customer QR pass…'}
              </p>
            )}
          </div>
        </Card>

        {/* Privacy Assurance Banner */}
        <div className="ui-banner ui-banner--info ui-text-left">
          <div>
            <strong>🔒 {t('customerQr.privacyTitle')}</strong>
            <p className="ui-text-muted">{t('customerQr.privacyBody')}</p>
          </div>
        </div>

        <Button
          variant="secondary"
          fullWidth
          disabled={rotating}
          onClick={() => { void handleRefresh(); }}
        >
          {t('customerQr.refreshBtn')}
        </Button>
      </div>
    </Modal>
  );
}
