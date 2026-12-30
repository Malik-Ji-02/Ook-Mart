import { useEffect, useState, type FormEvent } from 'react';
import { Button, ButtonRow, Checkbox, FormSection, Modal, NumberField, SelectField, TextArea, TextField } from '../../ui';
import type { AdminBanner } from '../../data/homeBannersApi';
import { getCities, type ServiceCity } from '../../data/serviceCities';
import { capturePoster, initialFields, uploadBanner, utcInput } from './bannerAdminHelpers';

type RequestFn = <T>(url: string, init?: RequestInit) => Promise<T>;
type Option = { value: string; label: string };

export function AdminBannerForm({ banner, request, close }: { banner?: AdminBanner; request: RequestFn; close: (saved: boolean) => void }) {
  const [fields, setFields] = useState(() => initialFields(banner));
  const [kind, setKind] = useState<'image' | 'video'>(banner?.kind || 'image');
  const [media, setMedia] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [info, setInfo] = useState('');
  const [cities, setCities] = useState<ServiceCity[]>([]);
  useEffect(() => { getCities().then(setCities).catch(() => {}); }, []);
  const [fileKey, setFileKey] = useState(0);
  const update = (patch: Partial<typeof fields>) => { setFields(f => ({ ...f, ...patch })); setDirty(true); };
  useEffect(() => {
    if (!media) { setPreview(''); return; }
    const url = URL.createObjectURL(media); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [media]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let active = true;
    if (fields.clickKind !== 'shop' && fields.clickKind !== 'service_category') { setOptions([]); return; }
    const timer = window.setTimeout(() => {
      const url = fields.clickKind === 'shop' ? '/api/public/shops?q=' + encodeURIComponent(query) : '/api/public/service-categories';
      fetch(url).then(r => r.json()).then(body => {
        if (!active) return;
        const rows = fields.clickKind === 'shop' ? body.data?.shops : body.data?.categories;
        setOptions((Array.isArray(rows) ? rows : []).map((r: { id: string; name?: string; nameEn?: string }) => ({ value: r.id, label: r.name || r.nameEn || r.id })));
      }).catch(() => { if (active) setOptions([]); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [fields.clickKind, query]);
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    if (((!banner || kind !== banner.kind) && !media) || (media && kind === 'video' && !poster)) { setError('Choose media and, for video, a poster image.'); return; }
    if (media && media.size > (kind === 'image' ? 5 : 20) * 1024 * 1024) { setError('The selected file exceeds the size limit.'); return; }
    const details = { ...fields, startUtc: utcInput(fields.startUtc), endUtc: utcInput(fields.endUtc) };
    if (details.startUtc && details.endUtc && details.endUtc <= details.startUtc) { setError('End must be after start.'); return; }
    setProgress(0);
    try {
      if (media) {
        const form = new FormData();
        form.append('details', JSON.stringify(details)); form.append('media', media);
        if (kind === 'video' && poster) form.append('poster', poster);
        await uploadBanner(banner ? '/api/admin/banners/' + banner.id + '/media' : '/api/admin/banners', form, setProgress);
      } else await request('/api/admin/banners/' + banner!.id, { method: 'PATCH', body: JSON.stringify(details) });
      close(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save banner.'); }
    finally { setProgress(null); }
  }
  return <>
    <Modal title={banner ? 'Edit banner' : 'Add banner'} onClose={() => dirty ? setDiscard(true) : close(false)}>
      <form className="ui-stack ui-stack--md" onSubmit={e => { void save(e); }}>
        <FormSection title="Media">
          <SelectField label="Media type" value={kind} options={[{ value: 'image', label: 'Image' }, { value: 'video', label: 'Video' }]}
            onChange={e => { setKind(e.target.value as typeof kind); setMedia(null); setPoster(null); setFileKey(n => n + 1); setDirty(true); }} />
          <TextField key={fileKey} type="file" label={banner ? 'Replace media (optional)' : 'Upload media'} required={!banner}
            accept={kind === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm'}
            hint={kind === 'image' ? 'JPG, PNG or WebP, 800–5000 px wide, up to 5 MB. A 2:1 image works best.' : 'H.264 MP4 or WebM, up to 20 MB and 30 seconds.'}
            onChange={e => { setMedia(e.target.files?.[0] || null); setPoster(null); setDirty(true); setInfo(''); }} />
          {preview && (kind === 'video' ? <video className="banner-admin-preview" src={preview} controls
            onLoadedMetadata={e => setInfo(e.currentTarget.duration.toFixed(1) + ' s · ' + e.currentTarget.videoWidth + ' × ' + e.currentTarget.videoHeight)} />
            : <img className="banner-admin-preview" src={preview} alt="Selected image preview"
              onLoad={e => setInfo(e.currentTarget.naturalWidth + ' × ' + e.currentTarget.naturalHeight +
                (Math.abs(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight - 2) > 0.3 ? ' · Image may be cropped.' : ''))} />)}
          {info && <p>{info}</p>}
          {kind === 'video' && media && <>
            <TextField type="file" label="Poster image" accept="image/jpeg,image/png,image/webp" required={!poster}
              onChange={e => { setPoster(e.target.files?.[0] || null); setDirty(true); }} />
            <Button variant="secondary" onClick={() => { void capturePoster(media).then(p => { setPoster(p); setDirty(true); setInfo('First frame captured.'); }).catch(e => setError(e.message)); }}>Use first frame</Button>
            {poster && <p>{poster.name}</p>}
          </>}
        </FormSection>
        <FormSection title="Details">
          <SelectField label="Target city" value={fields.cityCode} options={[
            { value: '', label: 'All cities' }, ...cities.map(c => ({ value: c.code, label: c.name + ', ' + c.state })),
          ]} onChange={e => update({ cityCode: e.target.value })} />
          <TextField label="Internal title" required maxLength={120} value={fields.titleInternal} onChange={e => update({ titleInternal: e.target.value })} />
          <TextField label="Advertiser name (private)" maxLength={120} value={fields.advertiserName} onChange={e => update({ advertiserName: e.target.value })} />
          <TextArea label="Notes" maxLength={500} value={fields.notes} onChange={e => update({ notes: e.target.value })} />
          <TextField label="Alt text" required maxLength={200} hint="Describe the banner for screen readers." value={fields.altText} onChange={e => update({ altText: e.target.value })} />
          <TextField type="datetime-local" label="Start (IST, optional)" value={fields.startUtc} onChange={e => update({ startUtc: e.target.value })} />
          <TextField type="datetime-local" label="End (IST, optional)" value={fields.endUtc} onChange={e => update({ endUtc: e.target.value })} />
          <Checkbox label="Active" checked={fields.isActive} onChange={isActive => update({ isActive })} />
          <NumberField label="Display order" min={0} max={100000} value={fields.sortOrder} onChange={e => update({ sortOrder: Number(e.target.value) })} />
        </FormSection>
        <FormSection title="On tap">
          <SelectField label="Action" value={fields.clickKind} options={[
            { value: 'none', label: 'None' }, { value: 'shop', label: 'Open a shop' },
            { value: 'service_category', label: 'Open a service category' }, { value: 'search', label: 'Open a search' },
            { value: 'external', label: 'Outside link' },
          ]} onChange={e => update({ clickKind: e.target.value as typeof fields.clickKind, clickTarget: '' })} />
          {fields.clickKind === 'shop' && <TextField label="Search shops" value={query} onChange={e => setQuery(e.target.value)} />}
          {(fields.clickKind === 'shop' || fields.clickKind === 'service_category') &&
            <SelectField label="Target" required value={fields.clickTarget} options={[{ value: '', label: 'Choose a target' }, ...options,
              ...(fields.clickTarget && !options.some(o => o.value === fields.clickTarget) ? [{ value: fields.clickTarget, label: fields.clickTarget }] : [])]}
              onChange={e => update({ clickTarget: e.target.value })} />}
          {(fields.clickKind === 'search' || fields.clickKind === 'external') &&
            <TextField label={fields.clickKind === 'search' ? 'Search text' : 'HTTPS URL'} required maxLength={fields.clickKind === 'search' ? 80 : 500}
              value={fields.clickTarget} onChange={e => update({ clickTarget: e.target.value })} />}
          {fields.clickKind === 'external' && (() => { try { return <p>Domain · {new URL(fields.clickTarget).hostname}</p>; } catch { return null; } })()}
        </FormSection>
        {error && <p role="alert">{error}</p>}
        {progress !== null && <progress max={100} value={progress} aria-label="Upload progress" />}
        <ButtonRow><Button variant="secondary" onClick={() => dirty ? setDiscard(true) : close(false)}>Cancel</Button>
          <Button type="submit" loading={progress !== null}>Save</Button></ButtonRow>
      </form>
    </Modal>
    {discard && <Modal title="Discard unsaved changes?" onClose={() => setDiscard(false)}>
      <ButtonRow><Button variant="secondary" onClick={() => setDiscard(false)}>Keep editing</Button>
        <Button variant="danger" onClick={() => close(false)}>Discard</Button></ButtonRow>
    </Modal>}
  </>;
}
