import { useEffect, useState } from 'react';
import { Button, Checkbox, SelectField } from '../../../ui';
import { useI18n } from '../../../i18n/I18nContext';
import { getShoppingPreferences, saveShoppingPreferences, type ShoppingPreferences } from '../../../data/customerPreferencesApi';

export function ShoppingPreferencesPanel() {
  const { t } = useI18n();
  const [prefs, setPrefs] = useState<ShoppingPreferences | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    getShoppingPreferences().then(p => { if (alive) setPrefs(p); }).catch(() => { if (alive) setError(t('profileEdit.loadError')); });
    return () => { alive = false; };
  }, [reload]);
  async function save() {
    if (!prefs) return;
    setBusy(true); setError(''); setSaved(false);
    try { setPrefs(await saveShoppingPreferences(prefs)); setSaved(true); }
    catch (e) { setError(e instanceof Error ? e.message : t('profileEdit.saveError')); }
    finally { setBusy(false); }
  }
  if (!prefs) return <div>{error ? <><p role="alert">{error}</p><Button onClick={() => { setError(''); setReload(n => n + 1); }}>{t('profileEdit.retry')}</Button></> : <p role="status">{t('profileEdit.loading')}</p>}</div>;
  return <div className="ui-stack ui-stack--md">
    <SelectField label={t('profileEdit.smartMode')} value={prefs.mode} options={[
      { value: 'balanced', label: t('smart.modeBalanced') }, { value: 'cheapest', label: t('smart.modeCheapest') },
      { value: 'nearest', label: t('smart.modeNearest') },
    ]} onChange={e => { setPrefs({ ...prefs, mode: e.target.value as ShoppingPreferences['mode'] }); setSaved(false); }} />
    <SelectField label={t('profileEdit.fulfillment')} value={prefs.fulfillment} options={[
      { value: 'delivery', label: t('profileEdit.delivery') }, { value: 'pickup', label: t('profileEdit.pickup') },
    ]} onChange={e => { setPrefs({ ...prefs, fulfillment: e.target.value as ShoppingPreferences['fulfillment'] }); setSaved(false); }} />
    <Checkbox label={t('profileEdit.verifiedQuality')} checked={prefs.verifiedQuality} onChange={v => { setPrefs({ ...prefs, verifiedQuality: v }); setSaved(false); }} />
    {error && <p role="alert">{error}</p>}{saved && <p role="status">{t('profileEdit.preferencesSaved')}</p>}
    <Button loading={busy} onClick={() => { void save(); }}>{t('profileEdit.saveBtn')}</Button>
  </div>;
}
