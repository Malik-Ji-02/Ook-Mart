import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { getCustomerProfileApi, updateCustomerProfileApi } from '../../../data/profilesApi';
import { Button, TextField } from '../../../ui';
import { useI18n } from '../../../i18n/I18nContext';

export function CustomerProfileEditPanel({ onSaved }: { onSaved?: (profile: import('../../../data/profilesApi').CustomerProfileDto) => void }) {
  const { isAuthenticated, notify, updateAccountIdentity, setModal } = useAppContext();
  const { t } = useI18n();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!getAccessToken()) return;
    getCustomerProfileApi()
      .then((p) => {
        setFullName(p.fullName);
        setEmail(p.email || '');
        setPhone(p.phone);
        setLoaded(true);
      })
      .catch(() => setError(t('profileEdit.loadError')));
  }, [isAuthenticated, reload]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const updated = await updateCustomerProfileApi({
        fullName: fullName.trim(),
        email: email.trim() || null,
      });
      setFullName(updated.fullName);
      setEmail(updated.email || '');
      updateAccountIdentity(updated.fullName, updated.email);
      onSaved?.(updated);
      notify(t('profileEdit.custSaved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profileEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) return <div>{error ? <><p role="alert">{error}</p><Button variant="secondary" onClick={() => { setError(''); setReload(n => n + 1); }}>{t('profileEdit.retry')}</Button></> : <p role="status">{t('profileEdit.loading')}</p>}</div>;

  return (
    <div data-testid="customer-profile-edit-panel" style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginBottom: '12px' }}>
      <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '8px' }}>
        {t('profileEdit.custTitle')}
      </strong>
      <form onSubmit={(e) => void handleSave(e)} style={{ display: 'grid', gap: '8px' }}>
        <div style={{ fontSize: '12px', color: '#5c6e53' }}>{phone}</div>
        <TextField label={t('profileEdit.fullNameLabel')} value={fullName} onChange={e => setFullName(e.target.value)} required minLength={2} maxLength={100} />
        <TextField label={t('profileEdit.emailLabel')} type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" loading={busy} data-testid="save-cust-profile-btn">{t('profileEdit.saveBtn')}</Button>
        <Button variant="secondary" onClick={() => setModal('Delivery location')}>{t('profileEdit.changeLocation')}</Button>
      </form>
    </div>
  );
}
