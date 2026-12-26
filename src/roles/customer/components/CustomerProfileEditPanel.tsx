import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { getCustomerProfileApi, updateCustomerProfileApi } from '../../../data/profilesApi';
import { useI18n } from '../../../i18n/I18nContext';

export function CustomerProfileEditPanel() {
  const { isAuthenticated, notify } = useAppContext();
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    getCustomerProfileApi()
      .then((p) => {
        setFullName(p.fullName);
        setEmail(p.email || '');
        setPhone(p.phone);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await updateCustomerProfileApi({
        fullName: fullName.trim(),
        email: email.trim() || null,
      });
      setFullName(updated.fullName);
      setEmail(updated.email || '');
      notify(t('profileEdit.custSaved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('profileEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  if (!phone) return null;

  return (
    <div data-testid="customer-profile-edit-panel" style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginBottom: '12px' }}>
      <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '8px' }}>
        {t('profileEdit.custTitle')}
      </strong>
      <form onSubmit={(e) => void handleSave(e)} style={{ display: 'grid', gap: '8px' }}>
        <div style={{ fontSize: '12px', color: '#5c6e53' }}>{phone}</div>
        <input
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder={t('profileEdit.fullNameLabel')}
          required
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('profileEdit.emailLabel')}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <div>
          <button type="submit" className="primary" disabled={busy} data-testid="save-cust-profile-btn">
            {t('profileEdit.saveBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
