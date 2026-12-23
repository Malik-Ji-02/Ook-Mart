import { useI18n } from '../../i18n/I18nContext';
import { setAdConsentStatus, type AdConsentStatus } from './adConsent';

interface Props {
  open: boolean;
  currentStatus: AdConsentStatus;
  onClose: () => void;
  onSaved?: (status: AdConsentStatus) => void;
}

/** UMP / India DPDP consent dialog for optional native-only customer AdMob placements. */
export function ConsentModal({ open, currentStatus, onClose, onSaved }: Props) {
  const { t } = useI18n();
  if (!open) return null;

  function choose(next: AdConsentStatus) {
    setAdConsentStatus(next);
    onSaved?.(next);
    onClose();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('ads.consentTitle')} data-testid="ad-consent-modal">
      <div className="modal-card" style={{ maxWidth: '420px' }}>
        <h3 style={{ marginTop: 0, color: '#174026' }}>{t('ads.consentTitle')}</h3>
        <p style={{ fontSize: '12.5px', color: '#4d6149', lineHeight: 1.55 }}>{t('ads.consentBody')}</p>
        <p style={{ fontSize: '11px', color: '#6b7e64' }}>
          Current choice: <strong>{currentStatus}</strong>
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
          <button type="button" className="primary" onClick={() => choose('granted')}>
            {t('ads.consentAllowPersonalized')}
          </button>
          <button type="button" className="outline" onClick={() => choose('non_personalized')}>
            {t('ads.consentAllowNonPersonalized')}
          </button>
          <button type="button" className="outline" onClick={() => choose('denied')}>
            {t('ads.consentDecline')}
          </button>
          <button type="button" className="text-button" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
