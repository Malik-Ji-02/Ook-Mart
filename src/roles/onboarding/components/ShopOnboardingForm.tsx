import React, { useState } from 'react';
import {
  saveShopApplication,
  type PrivateDocDto,
  type ShopApplicationDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';
import { PrivateDocUploader } from './PrivateDocUploader';

interface Props {
  storeKind: 'retail' | 'wholesale';
  existing: ShopApplicationDto | null;
  notify: (msg: string) => void;
  onSaved: (updated: ShopApplicationDto) => void;
  onBack: () => void;
}

const SHOP_DOC_TYPES = [
  { value: 'fssai_cert', label: 'FSSAI Certificate', needsExpiry: true },
  { value: 'gstin_cert', label: 'GST Registration Certificate' },
  { value: 'shop_photo', label: 'Shop Front Photo' },
  { value: 'pan_mask', label: 'Masked PAN Copy' },
  { value: 'bank_proof', label: 'Cancelled Cheque / Bank Proof' },
] as const;

export function ShopOnboardingForm({ storeKind, existing, notify, onSaved, onBack }: Props) {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [targetId, setTargetId] = useState<string | null>(existing?.id ?? null);
  const [docs, setDocs] = useState<PrivateDocDto[]>(existing?.docs ?? []);

  const [storeName, setStoreName] = useState(existing?.storeName ?? '');
  const [ownerName, setOwnerName] = useState(existing?.ownerName ?? '');
  const [categoryCode, setCategoryCode] = useState(
    existing?.categoryCode ?? (storeKind === 'wholesale' ? 'Wholesale FMCG' : 'Kirana & Groceries'),
  );
  const [billCat, setBillCat] = useState<'local' | 'gst'>(
    storeKind === 'wholesale' ? 'gst' : (existing?.billCat ?? 'local'),
  );
  const [gstinCode, setGstinCode] = useState(existing?.gstinCode ?? '');
  const [fssaiCode, setFssaiCode] = useState(existing?.fssaiCode ?? '');
  const [panNumber, setPanNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState(existing?.bankIfsc ?? '');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [upiVpa, setUpiVpa] = useState(existing?.upiVpa ?? '');
  const [addrLine, setAddrLine] = useState(existing?.addrLine ?? '');
  const [pincode, setPincode] = useState(existing?.pincode ?? '');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function validateStepOne(): string | null {
    if (storeName.trim().length < 3) return 'Store name must be at least 3 characters.';
    if (ownerName.trim().length < 2) return 'Owner full name is required.';
    if (addrLine.trim().length < 5) return 'Shop street address must be at least 5 characters.';
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) return 'Enter a valid 6-digit Indian PIN code.';
    if ((billCat === 'gst' || storeKind === 'wholesale') && gstinCode.trim().length !== 15) {
      return 'A valid 15-character GSTIN is required for GST-registered shops and wholesalers.';
    }
    return null;
  }

  async function saveApp(submit: boolean) {
    setErrorMsg('');
    const err = validateStepOne();
    if (err) {
      setErrorMsg(err);
      setStep(1);
      return;
    }
    setBusy(true);
    try {
      const saved = await saveShopApplication({
        storeKind,
        storeName: storeName.trim(),
        ownerName: ownerName.trim(),
        categoryCode: categoryCode.trim(),
        billCat: storeKind === 'wholesale' ? 'gst' : billCat,
        gstinCode: gstinCode.trim() || undefined,
        fssaiCode: fssaiCode.trim() || undefined,
        panNumber: panNumber.trim() || undefined,
        bankIfsc: bankIfsc.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        upiVpa: upiVpa.trim() || undefined,
        addrLine: addrLine.trim(),
        pincode: pincode.trim(),
        submit,
      });
      setTargetId(saved.id);
      onSaved(saved);
      notify(submit ? t('onboarding.submittedToast') : t('onboarding.savedDraftToast'));
      if (!submit && step === 1) setStep(2);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to save application.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '17px', color: '#174026' }}>
          {storeKind === 'wholesale' ? t('onboarding.openWholesaleTitle') : t('onboarding.openRetailTitle')}
        </h2>
        <button type="button" className="outline" onClick={onBack}>{t('onboarding.backPortalBtn')}</button>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {([
          [1, t('onboarding.stepBusiness')],
          [2, t('onboarding.stepDocs')],
          [3, t('onboarding.stepReview')],
        ] as const).map(([idx, label]) => (
          <button
            key={idx}
            type="button"
            className={step === idx ? 'primary' : 'outline'}
            style={{ padding: '6px 12px', fontSize: '12px' }}
            onClick={() => setStep(idx)}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && <p role="alert" style={{ color: '#b42318', fontSize: '12px', marginBottom: '10px' }}>{errorMsg}</p>}

      {step === 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.storeName')}
            <input className="field" value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.ownerName')}
            <input className="field" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.categoryCode')}
            <input className="field" value={categoryCode} onChange={(e) => setCategoryCode(e.target.value)} />
          </label>
          {storeKind === 'retail' && (
            <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
              {t('onboarding.billCat')}
              <select className="field" value={billCat} onChange={(e) => setBillCat(e.target.value === 'gst' ? 'gst' : 'local')}>
                <option value="local">{t('onboarding.billCatLocal')}</option>
                <option value="gst">{t('onboarding.billCatGst')}</option>
              </select>
            </label>
          )}
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.gstinLabel')}
            <input className="field" maxLength={15} value={gstinCode} onChange={(e) => setGstinCode(e.target.value.toUpperCase())} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.fssaiLabel')}
            <input className="field" maxLength={14} value={fssaiCode} onChange={(e) => setFssaiCode(e.target.value)} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.panLabel')}
            <input className="field" maxLength={10} placeholder={existing?.panMasked ?? 'ABCDE1234F'} value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.ifscLabel')}
            <input className="field" maxLength={11} value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value.toUpperCase())} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.acctLabel')}
            <input className="field" placeholder={existing?.bankAcctMask ?? '123456789012'} value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.upiLabel')}
            <input className="field" value={upiVpa} onChange={(e) => setUpiVpa(e.target.value)} />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.addressLabel')}
            <input className="field" value={addrLine} onChange={(e) => setAddrLine(e.target.value)} required />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.pincodeLabel')}
            <input className="field" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value)} required />
          </label>
        </div>
      )}

      {step === 2 && (
        <PrivateDocUploader
          scope="shop"
          targetId={targetId}
          docKinds={SHOP_DOC_TYPES}
          existingDocs={docs}
          notify={notify}
          onUploaded={(d) => setDocs((prev) => [d, ...prev.filter((x) => x.docKind !== d.docKind)])}
        />
      )}

      {step === 3 && (
        <div style={{ fontSize: '12.5px', color: '#2b4731', lineHeight: 1.7 }}>
          <div><strong>{t('onboarding.storeName')}:</strong> {storeName} ({storeKind} / {billCat})</div>
          <div><strong>{t('onboarding.ownerName')}:</strong> {ownerName}</div>
          <div><strong>{t('onboarding.addressLabel')}:</strong> {addrLine} · {pincode}</div>
          <div><strong>Documents attached:</strong> {docs.length}</div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px', marginTop: '18px', justifyContent: 'flex-end' }}>
        <button type="button" className="outline" disabled={busy} onClick={() => { void saveApp(false); }}>
          {t('onboarding.saveDraftBtn')}
        </button>
        <button type="button" className="primary" disabled={busy} onClick={() => { void saveApp(true); }}>
          {t('onboarding.submitAppBtn')}
        </button>
      </div>
    </div>
  );
}
