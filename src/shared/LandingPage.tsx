import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

export function LandingPage() {
  const { go, setAuthMode } = useAppContext();
  const { locale, toggleLocale, t } = useI18n();

  return (
    <div className="landing-page" data-testid="landing-page">
      <div className="landing-top-nav">
        <div className="landing-brand">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" className="landing-brand-logo" />
          <span>Ook <strong>Mart</strong><i /></span>
        </div>
        <button
          type="button"
          className="landing-guest-link"
          aria-label={t('lang.toggleAria')}
          onClick={() => toggleLocale()}
          style={{ padding: '5px 10px' }}
        >
          {locale === 'en' ? 'हिन्दी' : 'EN'}
        </button>
      </div>

      <div className="landing-hero">
        <div className="landing-mascot-spotlight">
          <img src="/ook-mart-logo.svg" alt="Ook Mart Mascot" />
        </div>
        <div className="landing-kicker"><span /> {t('landing.kicker')}</div>
        <h1>
          {t('landing.heroTitlePrefix')}
          <br />
          {t('landing.heroTitleLine2')} <em>{t('landing.heroTitleEm')}</em>
        </h1>
        <p>{t('landing.heroSubtitle')}</p>
      </div>

      <div className="landing-actions">
        <button
          type="button"
          className="btn-landing-login"
          data-testid="landing-login-btn"
          onClick={() => {
            setAuthMode('login');
            go('Auth');
          }}
        >
          <Icon name="profile" size={18} />
          <span>{t('landing.loginBtn')}</span>
          <Icon name="arrow" size={16} />
        </button>
        <button
          type="button"
          className="btn-landing-signup"
          data-testid="landing-signup-btn"
          onClick={() => {
            setAuthMode('signup');
            go('Auth');
          }}
        >
          <Icon name="plus" size={18} />
          <span>{t('landing.signupBtn')}</span>
        </button>
      </div>
    </div>
  );
}
