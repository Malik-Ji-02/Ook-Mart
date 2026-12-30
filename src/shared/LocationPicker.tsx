import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { useAppContext } from '../app/AppContext';
import { getCities, resolveCity, saveLocation, type ServiceCity } from '../data/serviceCities';
import { useI18n } from '../i18n/I18nContext';
import { Button, SelectField, TextField } from '../ui';

export function LocationPicker({ onDone }: { onDone?: () => void }) {
  const { authUser, isAuthenticated, setSelectedCity, updateLocationAndShops } = useAppContext();
  const { locale } = useI18n();
  const tr = (en: string, hi: string) => locale === 'hi' ? hi : en;
  const [cities, setCities] = useState<ServiceCity[]>([]);
  const [query, setQuery] = useState('');
  const [code, setCode] = useState(authUser?.cityCode || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getCities().then(setCities).catch(() => setError('Unable to load available cities.')); }, []);
  async function commit(city: ServiceCity, source: 'manual' | 'gps', coords?: { lat: number; lng: number }) {
    if (!isAuthenticated) { setError(tr('Please sign in first.', 'कृपया पहले लॉग इन करें।')); return; }
    const saved = await saveLocation(city.code, source, coords);
    updateLocationAndShops(coords || { lat: saved.lat, lng: saved.lng }, saved.name + ', ' + saved.state, undefined, source === 'gps');
    setSelectedCity(saved.code); onDone?.();
  }
  async function detect() {
    setBusy(true); setError('');
    try {
      let coords: { lat: number; lng: number };
      if (Capacitor.isNativePlatform()) {
        const permission = await Geolocation.requestPermissions();
        if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') throw new Error(tr('Location permission denied. Select a city manually.', 'स्थान की अनुमति नहीं मिली। शहर स्वयं चुनें।'));
        const p = await Geolocation.getCurrentPosition({ timeout: 10000 });
        coords = { lat: p.coords.latitude, lng: p.coords.longitude };
      } else {
        if (!navigator.geolocation) throw new Error(tr('Location is unavailable. Select a city manually.', 'स्थान उपलब्ध नहीं है। शहर स्वयं चुनें।'));
        const p = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 }));
        coords = { lat: p.coords.latitude, lng: p.coords.longitude };
      }
      const city = await resolveCity(coords.lat, coords.lng);
      await commit(city, 'gps', coords);
    } catch (e) { setError(e instanceof Error ? e.message : tr('Location permission denied or unavailable. Select a city manually.', 'स्थान उपलब्ध नहीं है। शहर स्वयं चुनें।')); }
    finally { setBusy(false); }
  }
  const filtered = cities.filter(c => (c.name + ' ' + c.state).toLowerCase().includes(query.toLowerCase()));
  return <div className="ui-stack ui-stack--md">
    <h2>{tr('Choose your location', 'अपना स्थान चुनें')}</h2>
    <p>{tr('Choose an available city or allow GPS to find your service area.', 'उपलब्ध शहर चुनें या GPS की अनुमति दें।')}</p>
    <Button loading={busy} onClick={() => { void detect(); }}>{tr('Use live location', 'लाइव स्थान उपयोग करें')}</Button>
    <TextField label={tr('Search city', 'शहर खोजें')} value={query} onChange={e => { setQuery(e.target.value); setCode(''); }} />
    <SelectField label={tr('Available cities', 'उपलब्ध शहर')} value={code} onChange={e => setCode(e.target.value)}
      options={[{ value: '', label: tr('Select city', 'शहर चुनें') }, ...filtered.map(c => ({ value: c.code, label: c.name + ', ' + c.state }))]} />
    {!filtered.length && <p>{tr('No available cities found.', 'कोई उपलब्ध शहर नहीं मिला।')}</p>}
    {error && <p role="alert">{error}</p>}
    <Button disabled={!code || busy} onClick={() => {
      const city = cities.find(c => c.code === code); if (!city) return;
      setBusy(true); setError(''); void commit(city, 'manual').catch(e => setError(e.message)).finally(() => setBusy(false));
    }}>{tr('Confirm city', 'शहर की पुष्टि करें')}</Button>
  </div>;
}
