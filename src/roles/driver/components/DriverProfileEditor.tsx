import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { getDriverProfileApi, updateDriverProfileApi, type DriverProfileDto } from '../../../data/profilesApi';
import { useI18n } from '../../../i18n/I18nContext';

export function DriverProfileEditor() {
  const { isAuthenticated, notify } = useAppContext();
  const { t } = useI18n();
  const [profile, setProfile] = useState<DriverProfileDto | null>(null);
  const [vehicleKind, setVehicleKind] = useState('two_wheeler');
  const [vehicleReg, setVehicleReg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    getDriverProfileApi()
      .then((p) => {
        setProfile(p);
        setVehicleKind(p.vehicleKind);
        setVehicleReg(p.vehicleReg || '');
      })
      .catch(() => {});
  }, [isAuthenticated]);

  if (!profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await updateDriverProfileApi({
        vehicleKind,
        vehicleReg: vehicleReg.trim() || null,
      });
      setProfile(updated);
      notify(t('profileEdit.driverSaved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('profileEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="driver-profile-editor" style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginTop: '14px' }}>
      <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '6px' }}>
        {t('profileEdit.driverTitle')}
      </strong>
      <div style={{ fontSize: '12px', color: '#5c6e53', marginBottom: '8px' }}>
        {profile.verifyState} {profile.dlNo ? `· DL: ${profile.dlNo}` : ''}
      </div>
      <form onSubmit={(e) => void handleSave(e)} style={{ display: 'grid', gap: '8px' }}>
        <select value={vehicleKind} onChange={(e) => setVehicleKind(e.target.value)} style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}>
          <option value="two_wheeler">Two Wheeler</option>
          <option value="three_wheeler">Three Wheeler</option>
          <option value="mini_van">Mini Van</option>
        </select>
        <input
          type="text"
          value={vehicleReg}
          onChange={(e) => setVehicleReg(e.target.value)}
          placeholder={t('profileEdit.vehicleRegPlaceholder')}
          style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <div>
          <button type="submit" className="primary" disabled={busy} data-testid="save-driver-profile-btn">
            {t('profileEdit.saveBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
