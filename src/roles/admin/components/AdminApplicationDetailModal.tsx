import React, { useEffect, useState } from 'react';
import {
  decideAdminDoc,
  decideAdminDriver,
  decideAdminShop,
  fetchAdminApplicationDetail,
  fetchAuthorizedDocBlobUrl,
  type DriverApplicationDto,
  type PrivateDocDto,
  type ShopApplicationDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  kind: 'shop' | 'driver';
  id: string;
  notify: (msg: string) => void;
  onClose: () => void;
  onUpdated: () => void;
}

export function AdminApplicationDetailModal({ kind, id, notify, onClose, onUpdated }: Props) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<ShopApplicationDto | undefined>();
  const [driver, setDriver] = useState<DriverApplicationDto | undefined>();
  const [owner, setOwner] = useState<{ fullName: string; phoneE164: string } | undefined>();
  const [docs, setDocs] = useState<PrivateDocDto[]>([]);
  const [billCat, setBillCat] = useState<'local' | 'gst'>('local');
  const [note, setNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadDetail() {
    setLoading(true);
    try {
      const res = await fetchAdminApplicationDetail(kind, id);
      setShop(res.shop);
      setDriver(res.driver);
      setOwner(res.owner);
      setDocs(res.docs);
      if (res.shop) {
        setBillCat(res.shop.billCat);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  async function openPrivateDoc(url: string) {
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const res = await fetchAuthorizedDocBlobUrl(url);
      if (res.mimeType.startsWith('image/')) {
        setPreviewUrl(res.url);
      } else {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load private file.');
    }
  }

  async function handleDecision(decision: 'approve' | 'reject' | 'suspend' | 'unsuspend') {
    setBusy(true);
    try {
      if (kind === 'shop') {
        await decideAdminShop(id, { decision, billCat, note: note.trim() || undefined });
      } else {
        await decideAdminDriver(id, { decision, note: note.trim() || undefined });
      }
      notify(t('admin.decisionToast', { kind, decision }));
      onUpdated();
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDocDecision(docId: string, decision: 'approved' | 'rejected') {
    try {
      await decideAdminDoc(kind, docId, {
        decision,
        reason: decision === 'rejected' ? (note.trim() || 'Unclear scan') : undefined,
      });
      await loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Document review failed.');
    }
  }

  const currentAppState = shop?.appState ?? driver?.appState ?? 'submitted';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal" style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
        <button type="button" className="close" aria-label={t('common.close')} onClick={onClose}>×</button>
        <h2 style={{ marginTop: 0 }}>
          {shop ? shop.storeName : owner?.fullName || 'Application Detail'}
        </h2>

        {loading ? (
          <p style={{ fontSize: '13px', color: '#68775e' }}>Loading…</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12.5px' }}>
            <div>
              <strong>Applicant:</strong> {owner?.fullName} ({owner?.phoneE164}) · <strong>State:</strong> {currentAppState}
            </div>
            {shop && (
              <div style={{ background: '#f8faf5', padding: '10px', borderRadius: '8px', lineHeight: 1.6 }}>
                <div><strong>Kind:</strong> {shop.storeKind} · <strong>Category:</strong> {shop.categoryCode || '—'}</div>
                <div><strong>GSTIN:</strong> {shop.gstinCode || '—'} · <strong>FSSAI:</strong> {shop.fssaiCode || '—'}</div>
                <div><strong>PAN / Bank:</strong> {shop.panMasked || '—'} · {shop.bankIfsc || '—'} {shop.bankAcctMask || ''}</div>
                <div><strong>Address:</strong> {shop.addrLine || '—'} {shop.pincode || ''}</div>
              </div>
            )}
            {driver && (
              <div style={{ background: '#f8faf5', padding: '10px', borderRadius: '8px', lineHeight: 1.6 }}>
                <div><strong>Vehicle:</strong> {driver.vehKind} · {driver.vehRegNo || '—'}</div>
                <div><strong>DL Number:</strong> {driver.dlNum || '—'}</div>
                <div><strong>PAN / Bank:</strong> {driver.panMasked || '—'} · {driver.bankIfsc || '—'} {driver.bankAcctMask || ''}</div>
              </div>
            )}

            <div>
              <strong>{t('admin.docsHeading')}</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                {docs.map((doc) => (
                  <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #e1e7d8', padding: '6px 10px', borderRadius: '8px', gap: '8px' }}>
                    <span>
                      <strong>{doc.docKind}</strong> · {doc.revState} {doc.expiresUtc ? `· exp ${doc.expiresUtc.slice(0, 10)}` : ''}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="outline" style={{ padding: '3px 8px', fontSize: '11px' }} onClick={() => { void openPrivateDoc(doc.downloadUrl); }}>
                        {t('admin.viewDocBtn')}
                      </button>
                      <button type="button" className="outline" style={{ padding: '3px 8px', fontSize: '11px' }} onClick={() => { void handleDocDecision(doc.id, 'approved'); }}>
                        ✓
                      </button>
                      <button type="button" className="outline" style={{ padding: '3px 8px', fontSize: '11px' }} onClick={() => { void handleDocDecision(doc.id, 'rejected'); }}>
                        ✗
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {previewUrl && (
              <div style={{ textAlign: 'center', border: '1px solid #dce5cf', padding: '8px', borderRadius: '8px' }}>
                <img src={previewUrl} alt="Private document preview" style={{ maxWidth: '100%', maxHeight: '220px', objectFit: 'contain' }} />
              </div>
            )}

            {shop && currentAppState === 'submitted' && (
              <label style={{ fontWeight: 700 }}>
                {t('admin.assignBillCat')}
                <select className="field" value={billCat} onChange={(e) => setBillCat(e.target.value === 'gst' ? 'gst' : 'local')}>
                  <option value="local">{t('onboarding.billCatLocal')}</option>
                  <option value="gst">{t('onboarding.billCatGst')}</option>
                </select>
              </label>
            )}

            <textarea
              className="field"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('admin.notePlaceholder')}
            />

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {(currentAppState === 'submitted' || currentAppState === 'rejected') && (
                <button type="button" className="primary" disabled={busy} onClick={() => { void handleDecision('approve'); }}>
                  {t('admin.approveBtn')}
                </button>
              )}
              {currentAppState === 'submitted' && (
                <button type="button" className="outline" disabled={busy} onClick={() => { void handleDecision('reject'); }}>
                  {t('admin.rejectBtn')}
                </button>
              )}
              {currentAppState === 'approved' && (
                <button type="button" className="outline" disabled={busy} onClick={() => { void handleDecision('suspend'); }}>
                  {t('admin.suspendBtn')}
                </button>
              )}
              {currentAppState === 'suspended' && (
                <button type="button" className="primary" disabled={busy} onClick={() => { void handleDecision('unsuspend'); }}>
                  {t('admin.unsuspendBtn')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
