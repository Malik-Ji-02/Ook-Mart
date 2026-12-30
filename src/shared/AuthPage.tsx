import { useEffect, useState } from 'react';
import { useAppContext } from '../app/AppContext';
import {
  loginWithPasswordApi,
  requestOtpApi,
  resetPasswordApi,
  signupWithPasswordApi,
  switchRoleApi,
  verifyOtpApi,
} from '../app/authClient';
import { useI18n } from '../i18n/I18nContext';
import { SelectField } from '../ui';
import { Icon } from './Icon';

type OtpStage = 'phone' | 'otp' | 'complete' | 'already_registered';
type SignupRole = 'customer' | 'shopkeeper' | 'driver' | 'wholesaler';

function getStrengthHint(pw: string): 'weak' | 'fair' | 'strong' {
  if (pw.length < 8) return 'weak';
  let variety = 0;
  if (/[a-z]/.test(pw)) variety++;
  if (/[A-Z]/.test(pw)) variety++;
  if (/\d/.test(pw)) variety++;
  if (/[^A-Za-z0-9]/.test(pw)) variety++;
  return pw.length >= 12 && variety >= 3 ? 'strong' : pw.length >= 10 || variety >= 2 ? 'fair' : 'weak';
}

export function AuthPage() {
  const { go, authMode, setAuthMode, authPhone, setAuthPhone, applyAuthSession, notify } = useAppContext();
  const { locale, toggleLocale, t } = useI18n();

  const [otpStage, setOtpStage] = useState<OtpStage>('phone');
  const [selectedRole, setSelectedRole] = useState<SignupRole>('customer');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [proofToken, setProofToken] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = authPhone.replace(/\D/g, '').slice(-10);
  const strength = getStrengthHint(password);

  function switchMode(next: 'login' | 'signup' | 'reset') {
    setAuthMode(next);
    setSelectedRole('customer');
    setOtpStage('phone');
    setAuthPhone('');
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setProofToken('');
    setErrorMsg('');
  }

  function renderRolePicker() {
    return (
      <>
        <SelectField
          id="auth-account-role"
          label={t('auth.selectRoleTitle')}
          className="auth-role-dropdown"
          value={selectedRole}
          onChange={(e) => setSelectedRole(e.target.value as SignupRole)}
          options={[
            { value: 'customer', label: t('role.customer') },
            { value: 'shopkeeper', label: t('role.shopkeeper') },
            { value: 'driver', label: t('role.driver') },
            { value: 'wholesaler', label: t('role.wholesaler') },
          ]}
        />
        <div className="auth-role-info-card" role="status" aria-live="polite">
          <span className="role-info-emoji" aria-hidden="true">{selectedRole === 'customer' ? '🛍️' : selectedRole === 'shopkeeper' ? '🏪' : selectedRole === 'driver' ? '🛵' : '📦'}</span>
          <div className="role-info-text">
            <strong>{t(`role.${selectedRole}` as const)}</strong>
            <p>{t(selectedRole === 'customer' ? 'auth.roleDescCustomer' : selectedRole === 'shopkeeper' ? 'auth.roleDescShopkeeper' : selectedRole === 'driver' ? 'auth.roleDescDriver' : 'auth.roleDescWholesaler')}</p>
          </div>
        </div>
        {selectedRole !== 'customer' && <p className="auth-role-approval-note">{t('auth.roleApprovalNote')}</p>}
      </>
    );
  }

  useEffect(() => {
    setAuthPhone('');
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
  }, [setAuthPhone]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (digits.length !== 10 || !password) {
      setErrorMsg(t('auth.errInvalidPhone'));
      return;
    }
    setBusy(true);
    try {
      const session = await loginWithPasswordApi({ phone: digits, password });
      if (session.roles.includes(selectedRole)) {
        const activated = await switchRoleApi(selectedRole);
        applyAuthSession({ ...session, accessToken: activated.accessToken, activeRole: activated.activeRole, roles: activated.roles }, 'Discover');
      } else {
        try { sessionStorage.setItem('ook_signup_role_intent', selectedRole); } catch { /* onboarding portal still offers every application type */ }
        applyAuthSession(session, 'Onboarding');
      }
      notify(t('auth.toastWelcomeBack', { name: session.user.fullName }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errLoginFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (digits.length !== 10) {
      setErrorMsg(t('auth.errInvalidPhone'));
      return;
    }
    setBusy(true);
    try {
      const purpose = authMode === 'reset' ? 'reset' : 'signup';
      const challenge = await requestOtpApi(digits, purpose);
      setChallengeId(challenge.challengeId);
      setOtpStage('otp');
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
      const purpose = authMode === 'reset' ? 'reset' : 'signup';
      const res = await verifyOtpApi({
        phone: digits,
        code: otpCode.trim(),
        challengeId: challengeId || undefined,
        purpose,
      });
      if (res.alreadyRegistered) {
        setOtpStage('already_registered');
      } else if (res.proofToken) {
        setProofToken(res.proofToken);
        setOtpStage('complete');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errVerifyOtp'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteSignupOrReset(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (password.length < 8) {
      setErrorMsg(t('auth.errShortPassword'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(t('auth.errPasswordMismatch'));
      return;
    }
    setBusy(true);
    try {
      if (authMode === 'signup') {
        if (fullName.trim().length < 2) {
          setErrorMsg(t('auth.errShortName'));
          setBusy(false);
          return;
        }
        const session = await signupWithPasswordApi({
          phone: digits,
          name: fullName.trim(),
          password,
          proofToken,
          requestedRole: selectedRole,
        });
        if (selectedRole !== 'customer') {
          try { sessionStorage.setItem('ook_signup_role_intent', selectedRole); } catch { /* onboarding portal still offers every application type */ }
        }
        applyAuthSession(session, selectedRole === 'customer' ? 'Discover' : 'Onboarding');
        notify(t('auth.toastAccountReady', { name: session.user.fullName }));
      } else {
        await resetPasswordApi({ phone: digits, newPassword: password, proofToken });
        notify(t('auth.toastPasswordReset'));
        switchMode('login');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('auth.errVerifyOtp'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page" data-testid="auth-page">
      <div className="auth-top-bar">
        <button type="button" className="auth-back-btn" onClick={() => go('Landing')}>
          <Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} /> {t('common.backHome')}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button type="button" className="auth-back-btn" aria-label={t('lang.toggleAria')} onClick={() => toggleLocale()}>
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
          <button type="button" className={`auth-mode-tab ${authMode === 'login' ? 'active' : ''}`} onClick={() => switchMode('login')}>
            <Icon name="profile" size={15} /> {t('auth.loginTab')}
          </button>
          <button type="button" className={`auth-mode-tab ${authMode === 'signup' ? 'active' : ''}`} onClick={() => switchMode('signup')}>
            <Icon name="plus" size={15} /> {t('auth.signupTab')}
          </button>
        </div>

        {authMode === 'login' && (
          <form className="auth-form" onSubmit={(e) => { void handleLogin(e); }}>
            {renderRolePicker()}
            <div className="auth-field">
              <label htmlFor="auth-phone-input"><strong>{t('auth.mobileLabel')}</strong></label>
              <div className="auth-input-wrapper">
                <span className="auth-input-prefix">+91</span>
                <input
                  id="auth-phone-input"
                  data-testid="auth-phone-input"
                  type="tel"
                  autoComplete="tel"
                  className="auth-input with-prefix"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  placeholder="98123 45678"
                  maxLength={14}
                  required
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password-input"><strong>{t('auth.passwordLabel')}</strong></label>
              <input
                id="auth-password-input"
                data-testid="auth-password-input"
                type="password"
                autoComplete="current-password"
                className="auth-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            {errorMsg && <p className="muted" role="alert" style={{ color: '#b42318' }}>{errorMsg}</p>}

            <button type="submit" className="auth-submit-btn" data-testid="auth-login-submit" disabled={busy}>
              <span>{busy ? t('auth.loggingInBtn') : t('auth.loginTab')}</span>
              <Icon name="arrow" size={16} />
            </button>

            <button type="button" className="auth-forgot-link" data-testid="auth-forgot-link" onClick={() => switchMode('reset')}>
              {t('auth.forgotPasswordLink')}
            </button>
            <p className="muted" style={{ fontSize: '11px', margin: '4px 0 0', textAlign: 'center' }}>
              {t('auth.legacyHint')}
            </p>
          </form>
        )}

        {authMode !== 'login' && otpStage === 'phone' && (
          <form className="auth-form" onSubmit={(e) => { void handleRequestOtp(e); }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '15px', color: '#174026' }}>
              {authMode === 'reset' ? t('auth.resetTitle') : t('auth.signupTab')}
            </h3>
            {authMode === 'signup' && renderRolePicker()}
            <div className="auth-field">
              <label htmlFor="auth-phone-input"><strong>{t('auth.mobileLabel')}</strong></label>
              <div className="auth-input-wrapper">
                <span className="auth-input-prefix">+91</span>
                <input
                  id="auth-phone-input"
                  data-testid="auth-phone-input"
                  type="tel"
                  autoComplete="tel"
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

        {authMode !== 'login' && otpStage === 'otp' && (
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
                autoComplete="one-time-code"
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
            <button type="button" className="auth-forgot-link" onClick={() => { setOtpStage('phone'); setOtpCode(''); setErrorMsg(''); }}>
              {t('auth.changePhone')}
            </button>
          </form>
        )}

        {authMode !== 'login' && otpStage === 'already_registered' && (
          <div className="auth-form">
            <p style={{ fontSize: '13px', color: '#174026', margin: 0 }}>{t('auth.alreadyRegisteredMsg')}</p>
            <button type="button" className="auth-submit-btn" onClick={() => switchMode('login')}>
              <span>{t('auth.loginTab')}</span>
            </button>
            <button type="button" className="auth-forgot-link" onClick={() => switchMode('reset')}>
              {t('auth.forgotPasswordLink')}
            </button>
          </div>
        )}

        {authMode !== 'login' && otpStage === 'complete' && (
          <form className="auth-form" onSubmit={(e) => { void handleCompleteSignupOrReset(e); }}>
            {authMode === 'signup' && (
              <div className="auth-field">
                <label htmlFor="auth-name-input"><strong>{t('auth.completeProfileLabel')}</strong></label>
                <input
                  id="auth-name-input"
                  type="text"
                  className="auth-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ananya Sharma"
                  required
                />
              </div>
            )}
            <div className="auth-field">
              <label htmlFor="auth-newpw-input">
                <strong>{authMode === 'reset' ? t('auth.newPasswordLabel') : t('auth.passwordLabel')}</strong>
                <small>{t(`auth.strength_${strength}` as const)}</small>
              </label>
              <input
                id="auth-newpw-input"
                type="password"
                autoComplete="new-password"
                className="auth-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
              />
            </div>
            <div className="auth-field">
              <label htmlFor="auth-confirmpw-input"><strong>{t('auth.confirmPasswordLabel')}</strong></label>
              <input
                id="auth-confirmpw-input"
                type="password"
                autoComplete="new-password"
                className="auth-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
              />
            </div>
            {errorMsg && <p className="muted" role="alert" style={{ color: '#b42318' }}>{errorMsg}</p>}
            <button type="submit" className="auth-submit-btn" disabled={busy}>
              <span>{busy ? t('auth.savingBtn') : authMode === 'reset' ? t('auth.resetSubmitBtn') : t('auth.createAccountBtn')}</span>
              <Icon name="arrow" size={16} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
