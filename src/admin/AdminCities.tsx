import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonRow, Card, Checkbox, TextField } from '../ui';
import type { ServiceCity } from '../data/serviceCities';
import { adminReq } from './adminApi';

const blank = { code: '', name: '', state: '', lat: '', lng: '', radiusKm: '25', active: true };
export function AdminCities() {
  const [cities, setCities] = useState<ServiceCity[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => adminReq<ServiceCity[]>('/api/admin/cities').then(setCities).catch(e => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  function edit(c: ServiceCity) {
    setForm({ ...c, lat: String(c.lat), lng: String(c.lng), radiusKm: String(c.radiusKm) }); setEditing(true); setError('');
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { ...form, lat: Number(form.lat), lng: Number(form.lng), radiusKm: Number(form.radiusKm) };
      await adminReq('/api/admin/cities' + (editing ? '/' + encodeURIComponent(form.code) : ''), {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload),
      });
      setForm(blank); setEditing(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save city.'); }
    finally { setBusy(false); }
  }
  return <div className="ui-stack ui-stack--md">
    <h2>Service cities</h2>
    <p>Enabled cities can sign in and use Ook Mart. Set a centre and service radius for GPS matching.</p>
    {error && <p role="alert">{error}</p>}
    {cities.map(c => <Card key={c.code}>
      <strong>{c.name}, {c.state}</strong> · {c.active ? 'Enabled' : 'Disabled'}
      <p>{c.lat}, {c.lng} · {c.radiusKm} km</p>
      <Button variant="secondary" onClick={() => edit(c)}>Edit city</Button>
    </Card>)}
    <Card><form className="ui-stack ui-stack--md" onSubmit={e => { void save(e); }}>
      <h3>{editing ? 'Edit city' : 'Add city'}</h3>
      <TextField label="City code" required disabled={editing} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} />
      <TextField label="City name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
      <TextField label="State" required value={form.state} onChange={e => setForm({ ...form, state: e.target.value })} />
      {(['lat', 'lng', 'radiusKm'] as const).map((key, i) => <TextField key={key} required type="number" step="any"
        label={['Centre latitude', 'Centre longitude', 'Service radius (km)'][i]} value={form[key]}
        onChange={e => setForm({ ...form, [key]: e.target.value })} />)}
      <Checkbox label="Enabled" checked={form.active} onChange={active => setForm({ ...form, active })} />
      <ButtonRow><Button variant="secondary" onClick={() => { setForm(blank); setEditing(false); setError(''); }}>Clear</Button>
        <Button type="submit" loading={busy}>Save city</Button></ButtonRow>
    </form></Card>
  </div>;
}
