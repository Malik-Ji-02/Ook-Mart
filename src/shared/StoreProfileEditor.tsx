import { useEffect, useState } from 'react';
import { getAccessToken } from '../app/authClient';
import { useAppContext } from '../app/AppContext';
import {
  getStoreProfileApi,
  updateStoreLocationApi,
  updateStoreProfileApi,
  type StoreProfileDto,
} from '../data/profilesApi';
import { useI18n } from '../i18n/I18nContext';
import { MapPinPicker } from './MapPinPicker';

export function StoreProfileEditor() {
  const { isAuthenticated, notify } = useAppContext();
  const { t } = useI18n();
  const [profile, setProfile] = useState<StoreProfileDto | null>(null);
  const [storeName, setStoreName] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [upiVpa, setUpiVpa] = useState('');
  const [delivRadM, setDelivRadM] = useState(5000);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!getAccessToken()) return;
    try {
      const p = await getStoreProfileApi();
      setProfile(p);
      setStoreName(p.storeName);
      setAddrLine(p.addrLine);
      setUpiVpa(p.upiVpa || '');
      setDelivRadM(p.delivRadM);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void load();
  }, [isAuthenticated]);

  if (!profile) return null;

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await updateStoreProfileApi({
        storeName,
        addrLine,
        upiVpa: upiVpa.trim() || null,
        delivRadM,
      });
      setProfile(updated);
      notify(t('profileEdit.storeSaved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('profileEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLocation = async (latDec: number, lngDec: number) => {
    setBusy(true);
    try {
      const updated = await updateStoreLocationApi({ latDec, lngDec });
      setProfile(updated);
      notify(t('profileEdit.locSaved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('profileEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="store-profile-editor" style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginTop: '14px', display: 'grid', gap: '12px' }}>
      <strong style={{ fontSize: '15px', color: '#1a492c' }}>{t('profileEdit.storeTitle')}</strong>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11.5px', color: '#465840' }}>
        <span className="status">{profile.billCat.toUpperCase()}</span>
        <span className="status">{profile.verifyState}</span>
        {profile.gstinCode && <span>GSTIN: {profile.gstinCode}</span>}
        {profile.fssaiCode && <span>FSSAI: {profile.fssaiCode}</span>}
      </div>

      <form onSubmit={(e) => void handleSaveDetails(e)} style={{ display: 'grid', gap: '8px' }}>
        <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
          {t('profileEdit.storeNameLabel')}
          <input type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} required style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }} />
        </label>
        <label style={{ fontSize: '12px', display: 'grid', gap: '4px' }}>
          {t('profileEdit.addrLabel')}
          <input type="text" value={addrLine} onChange={(e) => setAddrLine(e.target.value)} required style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }} />
        </label>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '12px', display: 'grid', gap: '4px', flex: '1 1 180px' }}>
            {t('profileEdit.upiLabel')}
            <input type="text" value={upiVpa} onChange={(e) => setUpiVpa(e.target.value)} placeholder="store@upi" style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }} />
          </label>
          <label style={{ fontSize: '12px', display: 'grid', gap: '4px', width: '140px' }}>
            {t('profileEdit.radiusLabel')}
            <input type="number" min={500} max={50000} step={500} value={delivRadM} onChange={(e) => setDelivRadM(Number(e.target.value))} style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }} />
          </label>
        </div>
        <div>
          <button type="submit" className="primary" disabled={busy} data-testid="save-store-profile-btn">
            {t('profileEdit.saveBtn')}
          </button>
        </div>
      </form>

      <MapPinPicker
        lat={profile.latDec}
        lng={profile.lngDec}
        remainingEdits={3 - profile.locChangesToday}
        busy={busy}
        onSaveLocation={handleSaveLocation}
      />
    </div>
  );
}
