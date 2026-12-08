import { useState } from 'react';
import { useAppContext } from '../app/AppContext';
import {
  requestOtpApi,
  updateMeApi,
  verifyOtpApi,
  type AuthSessionPayload,
  type CanonicalRole,
} from '../app/authClient';
import { Icon } from './Icon';

type AuthStep = 'phone' | 'otp' | 'name';

const ROLE_LABELS: Record<CanonicalRole, { emoji: string; title: string; desc: string }> = {
  customer: {
    emoji: '🛒',
    title: 'Customer',
    desc: 'Shop fresh daily essentials, compare prices with Smart Cart AI, and track live deliveries.',
  },
  shopkeeper: {
    emoji: '🏪',
    title: 'Shopkeeper',
    desc: 'Manage your store inventory, accept customer orders, and set live delivery radius.',
  },
  driver: {
    emoji: '🛵',
    title: 'Delivery Partner',
    desc: 'Receive delivery pickup requests, view distance & navigation route to shops, and earn per drop.',
  },
  wholesaler: {
    emoji: '📦',
    title: 'Wholesaler',
    desc: 'Supply bulk inventory to retail stores, manage B2B trade orders, and issue GST invoices.',
  },
  admin: {
    emoji: '🛡️',
    title: 'Admin',
    desc: 'Platform operations, catalog review, and merchant verification.',
  },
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

  const [step, setStep] = useState<AuthStep>('phone');
  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [pendingSession, setPendingSession] = useState<AuthSessionPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const digits = authPhone.replace(/\D/g, '').slice(-10);
  const roleInfo = ROLE_LABELS[authRole] ?? ROLE_LABELS.customer;

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (digits.length !== 10) {
      setErrorMsg('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setBusy(true);
    try {
      const challenge = await requestOtpApi(digits);
      setChallengeId(challenge.challengeId);
      setStep('otp');
      notify('OTP sent. Enter 6-digit verification code.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg('Enter the 6-digit OTP code.');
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
        notify('Mobile verified! Tell us your name to finish setup.');
      } else {
        applyAuthSession(session, 'Discover');
        notify(`Welcome back, ${session.user.fullName}!`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    const trimmed = authName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Enter your full name (at least 2 characters).');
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
      notify(`Account ready! Signed in as ${res.user.fullName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile name.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-top-bar">
        <button className="auth-back-btn" onClick={() => go('Landing')}>
          <Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} /> Back to Home
        </button>
        <div className="auth-brand-pill">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" />
          <span>Ook <strong>Mart</strong></span>
        </div>
      </div>

      <div className="auth-card">
        <div className="auth-mode-switch">
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'login' ? 'active' : ''}`}
            onClick={() => { setAuthMode('login'); setErrorMsg(''); }}
          >
            <Icon name="profile" size={15} /> Log In
          </button>
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'signup' ? 'active' : ''}`}
            onClick={() => { setAuthMode('signup'); setErrorMsg(''); }}
          >
            <Icon name="plus" size={15} /> Sign Up
          </button>
        </div>

        {step === 'phone' && (
          <form className="auth-form" onSubmit={(e) => { void handleRequestOtp(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-role-select">
                <strong>Select Account Role</strong>
                <small>Choose the role you are {authMode === 'login' ? 'logging in' : 'signing up'} for</small>
              </label>
              <div className="auth-select-wrapper">
                <select
                  id="auth-role-select"
                  value={authRole}
                  onChange={(e) => setAuthRole(e.target.value as CanonicalRole)}
                  className="auth-role-dropdown"
                >
                  <option value="customer">🛒 Customer</option>
                  <option value="shopkeeper">🏪 Shopkeeper</option>
                  <option value="driver">🛵 Delivery Partner</option>
                  <option value="wholesaler">📦 Wholesaler</option>
                </select>
                <Icon name="down" size={16} />
              </div>
            </div>

            <div className="auth-role-info-card">
              <span className="role-info-emoji">{roleInfo.emoji}</span>
              <div className="role-info-text">
                <strong>{roleInfo.title.toUpperCase()} ROLE</strong>
                <p>{roleInfo.desc}</p>
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-phone-input"><strong>Mobile Phone Number</strong></label>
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
              <span>{busy ? 'Sending OTP…' : 'Send OTP Verification Code'}</span>
              <Icon name="arrow" size={16} />
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form className="auth-form" onSubmit={(e) => { void handleVerifyOtp(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-otp-input">
                <strong>Enter 6-Digit OTP</strong>
                <small>Sent to +91 {digits}</small>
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
              <span>{busy ? 'Verifying…' : 'Verify & Continue'}</span>
              <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="auth-forgot-link" onClick={() => { setStep('phone'); setOtpCode(''); setErrorMsg(''); }}>
              Change mobile number
            </button>
          </form>
        )}

        {step === 'name' && (
          <form className="auth-form" onSubmit={(e) => { void handleSaveName(e); }}>
            <div className="auth-field">
              <label htmlFor="auth-name-input">
                <strong>Complete Your Profile</strong>
                <small>Enter your name to activate your Ook Mart account</small>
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
              <span>{busy ? 'Saving…' : 'Save Name & Enter App'}</span>
              <Icon name="arrow" size={16} />
            </button>
          </form>
        )}

        {import.meta.env.DEV && (
          <>
            <div className="auth-divider">
              <span>OR 1-CLICK DEMO ACCESS</span>
            </div>

            <div className="auth-demo-grid">
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('customer'); }}>
                <strong>🛒 Customer</strong>
                <small>Ananya Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('shopkeeper'); }}>
                <strong>🏪 Shopkeeper</strong>
                <small>Ramesh Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('driver'); }}>
                <strong>🛵 Delivery Partner</strong>
                <small>Vikas Driver Testuser</small>
              </button>
              <button type="button" className="auth-demo-btn" onClick={() => { void loginWithRole('wholesaler'); }}>
                <strong>📦 Wholesaler</strong>
                <small>Bharat Testuser</small>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
