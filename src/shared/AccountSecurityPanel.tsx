import { useState, type FormEvent } from 'react';
import { changePasswordApi, type CanonicalRole } from '../app/authClient';
import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

const ROLE_LABELS = {
  customer: 'role.customer',
  shopkeeper: 'role.shopkeeper',
  driver: 'role.driver',
  wholesaler: 'role.wholesaler',
  admin: 'role.admin',
} as const;

export function AccountSecurityPanel() {
  const { authRoles, role, switchHeldRole, isAuthenticated, notify } = useAppContext();
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!isAuthenticated) return null;

  const activeRoles = authRoles.filter((r): r is CanonicalRole => r in ROLE_LABELS);
  const canSwitchRole = activeRoles.length >= 2;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (newPassword.length < 8) {
      setErr(t('auth.errShortPassword'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr(t('auth.errPasswordMismatch'));
      return;
    }
    setBusy(true);
    try {
      await changePasswordApi({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify(t('security.passwordChangedToast'));
    } catch (error) {
      setErr(error instanceof Error ? error.message : t('security.errChangePassword'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="account-security-panel" data-testid="account-security-panel" style={{ marginTop: '18px' }}>
      {canSwitchRole && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #dce5cf',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '14px',
          }}
        >
          <strong style={{ display: 'block', fontSize: '14px', color: '#1b482b', marginBottom: '4px' }}>
            {t('security.roleSwitcherTitle')}
          </strong>
          <small style={{ display: 'block', fontSize: '11.5px', color: '#6b7962', marginBottom: '10px' }}>
            {t('security.roleSwitcherSub')}
          </small>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {activeRoles.map((r) => (
              <button
                key={r}
                type="button"
                className={r === role ? 'primary' : 'outline'}
                disabled={r === role}
                data-testid={`profile-role-switch-${r}`}
                onClick={() => void switchHeldRole(r)}
                style={{ padding: '7px 14px', fontSize: '12px' }}
              >
                {t(ROLE_LABELS[r])}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce5cf',
          borderRadius: '14px',
          padding: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <Icon name="shield" size={17} />
          <strong style={{ fontSize: '14px', color: '#1b482b' }}>{t('security.title')}</strong>
        </div>
        <small style={{ display: 'block', fontSize: '11.5px', color: '#6b7962', marginBottom: '12px' }}>
          {t('security.sub')}
        </small>

        <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '420px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#394b34' }}>
            <span>{t('security.currentPasswordLabel')}</span>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0' }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#394b34' }}>
            <span>{t('auth.newPasswordLabel')}</span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0' }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#394b34' }}>
            <span>{t('auth.confirmPasswordLabel')}</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0' }}
            />
          </label>
          {err && <p role="alert" style={{ margin: 0, color: '#b42318', fontSize: '12px' }}>{err}</p>}
          <button
            type="submit"
            className="primary"
            disabled={busy}
            data-testid="change-password-submit"
            style={{ alignSelf: 'flex-start', padding: '8px 16px', fontSize: '12.5px' }}
          >
            {busy ? t('auth.savingBtn') : t('security.changePasswordBtn')}
          </button>
        </form>
      </div>
    </div>
  );
}
