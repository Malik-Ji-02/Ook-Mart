import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

export function LandingPage() {
  const { go, setAuthMode, loginWithRole } = useAppContext();
  const { locale, toggleLocale, t } = useI18n();

  return (
    <div className="landing-page">
      <div className="landing-top-nav">
        <div className="landing-brand">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" className="landing-brand-logo" />
          <span>Ook <strong>Mart</strong><i /></span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="landing-guest-link"
            aria-label={t('lang.toggleAria')}
            onClick={() => toggleLocale()}
            style={{ padding: '5px 10px' }}
          >
            {locale === 'en' ? 'हिन्दी' : 'EN'}
          </button>
          <button className="landing-guest-link" onClick={() => go('Discover')}>
            {t('landing.browseGuest')}
          </button>
        </div>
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

      <div className="landing-perks-grid">
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="shop" size={18} /></div>
          <strong>{t('landing.perkLocalTitle')}</strong>
          <span>{t('landing.perkLocalDesc')}</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="spark" size={18} /></div>
          <strong>{t('landing.perkAiTitle')}</strong>
          <span>{t('landing.perkAiDesc')}</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="ruler" size={18} /></div>
          <strong>{t('landing.perkDistTitle')}</strong>
          <span>{t('landing.perkDistDesc')}</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="truck" size={18} /></div>
          <strong>{t('landing.perkFastTitle')}</strong>
          <span>{t('landing.perkFastDesc')}</span>
        </div>
      </div>

      <div className="landing-actions">
        <button className="btn-landing-login" onClick={() => { setAuthMode('login'); go('Auth'); }}>
          <Icon name="profile" size={18} />
          <span>{t('landing.loginBtn')}</span>
          <Icon name="arrow" size={16} />
        </button>
        <button className="btn-landing-signup" onClick={() => { setAuthMode('signup'); go('Auth'); }}>
          <Icon name="plus" size={18} />
          <span>{t('landing.signupBtn')}</span>
        </button>
        <button className="btn-landing-browse" onClick={() => go('Discover')}>
          <span>{t('landing.exploreGuestBtn')}</span>
          <Icon name="arrow" size={14} />
        </button>
      </div>

      {import.meta.env.DEV && (
        <div className="landing-role-portal-box">
          <div className="role-portal-header">
            <strong>{t('landing.rolePortalHeader')}</strong>
            <small>{t('landing.rolePortalSub')}</small>
          </div>
          <div className="landing-role-chips">
            <button className="role-chip-btn" onClick={() => loginWithRole('customer')}>
              <span className="role-chip-icon">🛒</span>
              <span>{t('role.customer')}</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('shopkeeper')}>
              <span className="role-chip-icon">🏪</span>
              <span>{t('role.shopkeeper')}</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('driver')}>
              <span className="role-chip-icon">🛵</span>
              <span>{t('role.driver')}</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('wholesaler')}>
              <span className="role-chip-icon">📦</span>
              <span>{t('role.wholesaler')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
