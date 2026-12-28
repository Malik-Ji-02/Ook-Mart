import { useI18n } from '../../i18n/I18nContext';
import { Button, Modal } from '../../ui';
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

  function choose(next: AdConsentStatus) {
    setAdConsentStatus(next);
    onSaved?.(next);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('ads.consentTitle')}
      testId="ad-consent-modal"
      footer={
        <Button variant="ghost" fullWidth onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <div className="ui-stack">
        <p className="ui-page-sub">{t('ads.consentBody')}</p>
        <div className="ui-field-hint">
          Current choice: <strong>{currentStatus}</strong>
        </div>
        <div className="ui-stack-sm">
          <Button variant="primary" fullWidth onClick={() => choose('granted')}>
            {t('ads.consentAllowPersonalized')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => choose('non_personalized')}>
            {t('ads.consentAllowNonPersonalized')}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => choose('denied')}>
            {t('ads.consentDecline')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
