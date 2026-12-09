import React, { useState } from 'react';
import {
  fetchAuthorizedDocBlobUrl,
  uploadPrivateDoc,
  type PrivateDocDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  scope: 'shop' | 'driver';
  targetId: string | null;
  docKinds: ReadonlyArray<{ value: string; label: string; needsExpiry?: boolean }>;
  existingDocs: PrivateDocDto[];
  notify: (msg: string) => void;
  onUploaded: (doc: PrivateDocDto) => void;
}

export function PrivateDocUploader({
  scope,
  targetId,
  docKinds,
  existingDocs,
  notify,
  onUploaded,
}: Props) {
  const { t } = useI18n();
  const [docKind, setDocKind] = useState(docKinds[0]?.value ?? 'fssai_cert');
  const [maskedRef, setMaskedRef] = useState('');
  const [expiresUtc, setExpiresUtc] = useState('2028-06-01');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (!targetId) {
      setErrorMsg('Save draft first before attaching documents.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('File exceeds 5 MB limit.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });
      const saved = await uploadPrivateDoc({
        scope,
        targetId,
        docKind,
        maskedRef: maskedRef.trim() || undefined,
        expiresUtc: expiresUtc.trim() ? `${expiresUtc.trim()}T00:00:00.000Z` : undefined,
        fileBase64: dataUrl,
      });
      onUploaded(saved);
      notify(t('onboarding.docUploadedToast', { kind: docKind }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function openDocPreview(downloadUrl: string) {
    try {
      const { url } = await fetchAuthorizedDocBlobUrl(downloadUrl);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to open private file');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
            {t('onboarding.docKindLabel')}
          </label>
          <select className="field" value={docKind} onChange={(e) => setDocKind(e.target.value)}>
            {docKinds.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
            {t('onboarding.docRefLabel')}
          </label>
          <input
            className="field"
            type="text"
            value={maskedRef}
            onChange={(e) => setMaskedRef(e.target.value)}
            placeholder="e.g. XXXXXX1234A"
          />
        </div>
        <div>
          <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
            {t('onboarding.docExpiryLabel')}
          </label>
          <input
            className="field"
            type="date"
            value={expiresUtc}
            onChange={(e) => setExpiresUtc(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label className="outline" style={{ display: 'inline-block', padding: '8px 14px', cursor: uploading ? 'wait' : 'pointer', fontSize: '12px' }}>
          {uploading ? t('onboarding.uploadingBtn') : t('onboarding.chooseFileBtn')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={uploading}
            onChange={(e) => { void handleFileChange(e); }}
            style={{ display: 'none' }}
          />
        </label>
        {errorMsg && <p role="alert" style={{ color: '#b42318', fontSize: '11.5px', margin: '6px 0 0' }}>{errorMsg}</p>}
      </div>

      {existingDocs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {existingDocs.map((doc) => (
            <div
              key={doc.id}
              style={{
                background: '#f8faf5',
                border: '1px solid #e1e7d8',
                borderRadius: '8px',
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '12px',
              }}
            >
              <div>
                <strong>{doc.docKind}</strong> · {doc.mimeType} ({Math.max(1, Math.round(doc.byteSize / 1024))} KB)
                {doc.rejectReason && <div style={{ color: '#b42318', fontSize: '11px' }}>{doc.rejectReason}</div>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700 }}>{doc.revState}</span>
                <button type="button" className="outline" style={{ padding: '4px 10px', fontSize: '11px' }} onClick={() => { void openDocPreview(doc.downloadUrl); }}>
                  {t('admin.viewDocBtn')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
