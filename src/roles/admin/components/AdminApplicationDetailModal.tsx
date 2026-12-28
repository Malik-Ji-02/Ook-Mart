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
import { Badge, Button, ButtonRow, Card, Drawer, SelectField, TextArea } from '../../../ui';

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
    <Drawer
      onClose={onClose}
      title={shop ? shop.storeName : owner?.fullName || 'Application Detail'}
      testId="admin-app-detail-drawer"
      footer={
        <ButtonRow>
          <Button variant="secondary" onClick={onClose}>{t('common.close')}</Button>
          {(currentAppState === 'submitted' || currentAppState === 'rejected') && (
            <Button variant="primary" loading={busy} onClick={() => void handleDecision('approve')}>
              {t('admin.approveBtn')}
            </Button>
          )}
          {currentAppState === 'submitted' && (
            <Button variant="danger" loading={busy} onClick={() => void handleDecision('reject')}>
              {t('admin.rejectBtn')}
            </Button>
          )}
          {currentAppState === 'approved' && (
            <Button variant="danger" loading={busy} onClick={() => void handleDecision('suspend')}>
              {t('admin.suspendBtn')}
            </Button>
          )}
          {currentAppState === 'suspended' && (
            <Button variant="primary" loading={busy} onClick={() => void handleDecision('unsuspend')}>
              {t('admin.unsuspendBtn')}
            </Button>
          )}
        </ButtonRow>
      }
    >
      {loading ? (
        <p className="ui-page-sub">Loading…</p>
      ) : (
        <div className="ui-stack">
          <div>
            <strong>Applicant:</strong> {owner?.fullName} ({owner?.phoneE164}) <Badge tone="info">{currentAppState}</Badge>
          </div>
          {shop && (
            <Card className="ui-stack-sm">
              <div><strong>Kind:</strong> {shop.storeKind} · <strong>Category:</strong> {shop.categoryCode || '—'}</div>
              <div><strong>GSTIN:</strong> {shop.gstinCode || '—'} · <strong>FSSAI:</strong> {shop.fssaiCode || '—'}</div>
              <div><strong>PAN / Bank:</strong> {shop.panMasked || '—'} · {shop.bankIfsc || '—'} {shop.bankAcctMask || ''}</div>
              <div><strong>Address:</strong> {shop.addrLine || '—'} {shop.pincode || ''}</div>
            </Card>
          )}
          {driver && (
            <Card className="ui-stack-sm">
              <div><strong>Vehicle:</strong> {driver.vehKind} · {driver.vehRegNo || '—'}</div>
              <div><strong>DL Number:</strong> {driver.dlNum || '—'}</div>
              <div><strong>PAN / Bank:</strong> {driver.panMasked || '—'} · {driver.bankIfsc || '—'} {driver.bankAcctMask || ''}</div>
            </Card>
          )}

          <div className="ui-stack-sm">
            <div className="ui-field-label">{t('admin.docsHeading')}</div>
            {docs.map((doc) => (
              <Card key={doc.id} className="ui-stack-sm">
                <div>
                  <strong>{doc.docKind}</strong> · {doc.revState} {doc.expiresUtc ? `· exp ${doc.expiresUtc.slice(0, 10)}` : ''}
                </div>
                <ButtonRow align="start">
                  <Button variant="secondary" onClick={() => void openPrivateDoc(doc.downloadUrl)}>
                    {t('admin.viewDocBtn')}
                  </Button>
                  <Button variant="secondary" onClick={() => void handleDocDecision(doc.id, 'approved')}>✓</Button>
                  <Button variant="danger" onClick={() => void handleDocDecision(doc.id, 'rejected')}>✗</Button>
                </ButtonRow>
              </Card>
            ))}
          </div>

          {previewUrl && (
            <Card>
              <img src={previewUrl} alt="Private document preview" width={360} height={220} />
            </Card>
          )}

          {shop && currentAppState === 'submitted' && (
            <SelectField
              label={t('admin.assignBillCat')}
              value={billCat}
              onChange={(e) => setBillCat(e.target.value === 'gst' ? 'gst' : 'local')}
              options={[
                { value: 'local', label: t('onboarding.billCatLocal') },
                { value: 'gst', label: t('onboarding.billCatGst') },
              ]}
            />
          )}

          <TextArea
            label="Review Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('admin.notePlaceholder')}
          />
        </div>
      )}
    </Drawer>
  );
}
