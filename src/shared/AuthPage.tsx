import { useState } from 'react';
import { useAppContext } from '../app/AppContext';
import {
  requestOtpApi,
  updateMeApi,
  verifyOtpApi,
  type AuthSessionPayload,
  type CanonicalRole,
} from '../app/authClient';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

type AuthStep = 'phone' | 'otp' | 'name';

const ROLE_DESC_KEYS: Record<
  CanonicalRole,
  { emoji: string; titleKey: 'role.customer' | 'role.shopkeeper' | 'role.driver' | 'role.wholesaler' | 'role.admin'; descKey: 'auth.roleDescCustomer' | 'auth.roleDescShopkeeper' | 'auth.roleDescDriver' | 'auth.roleDescWholesaler' | 'auth.roleDescAdmin' }
> = {
  customer: { emoji: '🛒', titleKey: 'role.customer', descKey: 'auth.roleDescCustomer' },
  shopkeeper: { emoji: '🏪', titleKey: 'role.shopkeeper', descKey: 'auth.roleDescShopkeeper' },
  driver: { emoji: '🛵', titleKey: 'role.driver', descKey: 'auth.roleDescDriver' },
  wholesaler: { emoji: '📦', titleKey: 'role.wholesaler', descKey: 'auth.roleDescWholesaler' },
  admin: { emoji: '🛡️', titleKey: 'role.admin', descKey: 'auth.roleDescAdmin' },
};

export function AuthPage() {
  const {
    go,
    authMode,
    setAuthMode,
    authRole,
    setAuthRole,
    authPhone,
    setAuthPhone,
    authName,
    setAuthName,
    applyAuthSession,
    loginWithRole,
    notify,
  } = useAppContext();
  const { locale, toggleLocale, t } = useI18n();

  const [step, setStep] = useState<AuthStep>('phone');
  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [pendingSession, setPendingSession] = useState<AuthSessionPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = authPhone.replace(/\D/g, '').slice(-10);
  const roleMeta = ROLE_DESC_KEYS[authRole] ?? ROLE_DESC_KEYS.customer;

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (digits.length !== 10) {
      setErrorMsg(t('auth.errInvalidPhone'));
      return;
    }
    setBusy(true);
    try {
      const challenge = await requestOtpApi(digits);
      setChallengeId(challenge.challengeId);
      setStep('otp');
      notify(t('auth.toastOtpSent'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errSendOtp'));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg(t('auth.errInvalidOtpFormat'));
      return;
    }
    setBusy(true);
    try {
      const session = await verifyOtpApi({
        phone: digits,
        code: otpCode.trim(),
        challengeId: challengeId || undefined,
      });
      if (session.needsName) {
        applyAuthSession(session);
        setPendingSession(session);
        setAuthName('');
        setStep('name');
        notify(t('auth.toastVerifiedNeedName'));
      } else {
        applyAuthSession(session, 'Discover');
        notify(t('auth.toastWelcomeBack', { name: session.user.fullName }));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errVerifyOtp'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    const trimmed = authName.trim();
    if (trimmed.length < 2) {
      setErrorMsg(t('auth.errShortName'));
      return;
    }
    setBusy(true);
    try {
      const res = await updateMeApi({ fullName: trimmed });
      if (pendingSession) {
        applyAuthSession({ ...pendingSession, needsName: false, user: res.user }, 'Discover');
      } else {
        go('Discover', authRole);
      }
      notify(t('auth.toastAccountReady', { name: res.user.fullName }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errSaveName'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-top-bar">
        <button className="auth-back-btn" onClick={() => go('Landing')}>
          <Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} /> {t('common.backHome')}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="auth-back-btn"
            aria-label={t('lang.toggleAria')}
            onClick={() => toggleLocale()}
          >
            {locale === 'en' ? 'हिन्दी' : 'EN'}
          </button>
          <div className="auth-brand-pill">
            <img src="/ook-mart-logo.svg" alt="Ook Mart" />
            <span>Ook <strong>Mart</strong></span>
          </div>
        </div>
      </div>

      <div className="auth-card">
        <div className="auth-mode-switch">
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'login' ? 'active' : ''}`}
            onClick={() => { setAuthMode('login'); setErrorMsg(''); }}
          >
            <Icon name="profile" size={15} /> {t('auth.loginTab')}
          </button>
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'signup' ? 'active' : ''}`}
            onClick={() => { setAuthMode('signup'); setErrorMsg(''); }}
          >
            <Icon name="plus" size={15} /> {t('auth.signupTab')}
          </button>
        </div>

        {step === 'phone' && (
          <form className="auth-form" onSubmit={(e) => { void handleRequestOtp(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-role-select">
                <strong>{t('auth.selectRoleTitle')}</strong>
                <small>{authMode === 'login' ? t('auth.selectRoleLoginSub') : t('auth.selectRoleSignupSub')}</small>
              </label>
              <div className="auth-select-wrapper">
                <select
                  id="auth-role-select"
                  value={authRole}
                  onChange={(e) => setAuthRole(e.target.value as CanonicalRole)}
                  className="auth-role-dropdown"
                >
                  <option value="customer">🛒 {t('role.customer')}</option>
                  <option value="shopkeeper">🏪 {t('role.shopkeeper')}</option>
                  <option value="driver">🛵 {t('role.driver')}</option>
                  <option value="wholesaler">📦 {t('role.wholesaler')}</option>
                </select>
                <Icon name="down" size={16} />
              </div>
            </div>

            <div className="auth-role-info-card">
              <span className="role-info-emoji">{roleMeta.emoji}</span>
              <div className="role-info-text">
                <strong>{t('auth.roleBadge', { role: t(roleMeta.titleKey).toUpperCase() })}</strong>
                <p>{t(roleMeta.descKey)}</p>
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-phone-input"><strong>{t('auth.mobileLabel')}</strong></label>
              <div className="auth-input-wrapper">
                <span className="auth-input-prefix">+91</span>
                <input
                  id="auth-phone-input"
                  type="tel"
                  className="auth-input with-prefix"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  placeholder="98123 45678"
                  maxLength={14}
                  required
                />
              </div>
            </div>

            {errorMsg && <p className="muted" role="alert" style={{ color: '#b42318' }}>{errorMsg}</p>}

            <button type="submit" className="auth-submit-btn" disabled={busy}>
              <span>{busy ? t('auth.sendingOtpBtn') : t('auth.sendOtpBtn')}</span>
              <Icon name="arrow" size={16} />
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form className="auth-form" onSubmit={(e) => { void handleVerifyOtp(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-otp-input">
                <strong>{t('auth.enterOtpLabel')}</strong>
                <small>{t('auth.sentToPhone', { digits })}</small>
              </label>
              <input
                id="auth-otp-input"
                type="text"
                inputMode="numeric"
                className="auth-input"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                maxLength={6}
                required
              />
            </div>

            {errorMsg && <p className="muted" role="alert" style={{ color: '#b42318' }}>{errorMsg}</p>}

            <button type="submit" className="auth-submit-btn" disabled={busy}>
              <span>{busy ? t('auth.verifyingBtn') : t('auth.verifyOtpBtn')}</span>
              <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="auth-forgot-link" onClick={() => { setStep('phone'); setOtpCode(''); setErrorMsg(''); }}>
              {t('auth.changePhone')}
            </button>
          </form>
        )}

        {step === 'name' && (
          <form className="auth-form" onSubmit={(e) => { void handleSaveName(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-name-input">
                <strong>{t('auth.completeProfileLabel')}</strong>
                <small>{t('auth.completeProfileSub')}</small>
              </label>
              <input
                id="auth-name-input"
                type="text"
                className="auth-input"
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                required
              />
            </div>

            {errorMsg && <p className="muted" role="alert" style={{ color: '#b42318' }}>{errorMsg}</p>}

            <button type="submit" className="auth-submit-btn" disabled={busy}>
              <span>{busy ? t('auth.savingBtn') : t('auth.saveNameBtn')}</span>
              <Icon name="arrow" size={16} />
            </button>
          </form>
        )}

        {import.meta.env.DEV && (
          <>
            <div className="auth-divider">
              <span>{t('auth.demoDivider')}</span>
            </div>

            <div className="auth-demo-grid">
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('customer'); }}>
                <strong>🛒 {t('role.customer')}</strong>
                <small>Ananya Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('shopkeeper'); }}>
                <strong>🏪 {t('role.shopkeeper')}</strong>
                <small>Ramesh Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('driver'); }}>
                <strong>🛵 {t('role.driver')}</strong>
                <small>Vikas Driver Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('wholesaler'); }}>
                <strong>📦 {t('role.wholesaler')}</strong>
                <small>Bharat Testuser</small>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
