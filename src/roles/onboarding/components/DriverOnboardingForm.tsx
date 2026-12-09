import React, { useState } from 'react';
import {
  saveDriverApplication,
  type DriverApplicationDto,
  type PrivateDocDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';
import { PrivateDocUploader } from './PrivateDocUploader';

interface Props {
  existing: DriverApplicationDto | null;
  notify: (msg: string) => void;
  onSaved: (updated: DriverApplicationDto | null) => void;
  onBack: () => void;
}

const DRIVER_DOC_TYPES = [
  { value: 'dl', label: 'Driving Licence (DL)', needsExpiry: true },
  { value: 'rc', label: 'Vehicle RC', needsExpiry: true },
  { value: 'insurance', label: 'Vehicle Insurance', needsExpiry: true },
  { value: 'selfie', label: 'Live Driver Selfie' },
  { value: 'pan_mask', label: 'Masked PAN Copy' },
  { value: 'bank_proof', label: 'Bank Proof' },
] as const;

export function DriverOnboardingForm({ existing, notify, onSaved, onBack }: Props) {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [targetId, setTargetId] = useState<string | null>(existing?.id ?? null);
  const [docs, setDocs] = useState<PrivateDocDto[]>(existing?.docs ?? []);

  const [vehKind, setVehKind] = useState<'two_wheeler' | 'three_wheeler' | 'mini_van'>(
    existing?.vehKind ?? 'two_wheeler',
  );
  const [vehRegNo, setVehRegNo] = useState(existing?.vehRegNo ?? '');
  const [dlNum, setDlNum] = useState(existing?.dlNum ?? '');
  const [panNumber, setPanNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState(existing?.bankIfsc ?? '');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [upiVpa, setUpiVpa] = useState(existing?.upiVpa ?? '');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveApp(submit: boolean) {
    setErrorMsg('');
    if (!vehRegNo.trim() || !dlNum.trim()) {
      setErrorMsg('Vehicle registration number and Driving Licence number are required.');
      setStep(1);
      return;
    }
    setBusy(true);
    try {
      const res = await saveDriverApplication({
        vehKind,
        vehRegNo: vehRegNo.trim().toUpperCase(),
        dlNum: dlNum.trim().toUpperCase(),
        panNumber: panNumber.trim() || undefined,
        bankIfsc: bankIfsc.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        upiVpa: upiVpa.trim() || undefined,
        submit,
      });
      if (res.driverApp) {
        setTargetId(res.driverApp.id);
        onSaved(res.driverApp);
      }
      notify(submit ? t('onboarding.submittedToast') : t('onboarding.savedDraftToast'));
      if (!submit && step === 1) setStep(2);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to save driver application.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '17px', color: '#174026' }}>{t('onboarding.becomeDriverTitle')}</h2>
        <button type="button" className="outline" onClick={onBack}>{t('onboarding.backPortalBtn')}</button>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {([
          [1, t('onboarding.stepVehicle')],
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
            {t('onboarding.vehKindLabel')}
            <select
              className="field"
              value={vehKind}
              onChange={(e) => {
                const v = e.target.value;
                setVehKind(v === 'three_wheeler' || v === 'mini_van' ? v : 'two_wheeler');
              }}
            >
              <option value="two_wheeler">Two-wheeler</option>
              <option value="three_wheeler">Three-wheeler</option>
              <option value="mini_van">Mini van</option>
            </select>
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.vehRegLabel')}
            <input className="field" value={vehRegNo} placeholder="HR06AB1234" onChange={(e) => setVehRegNo(e.target.value.toUpperCase())} required />
          </label>
          <label style={{ fontSize: '11.5px', fontWeight: 700 }}>
            {t('onboarding.dlNumLabel')}
            <input className="field" value={dlNum} placeholder="HR0620240001234" onChange={(e) => setDlNum(e.target.value.toUpperCase())} required />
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
        </div>
      )}

      {step === 2 && (
        <PrivateDocUploader
          scope="driver"
          targetId={targetId}
          docKinds={DRIVER_DOC_TYPES}
          existingDocs={docs}
          notify={notify}
          onUploaded={(d) => setDocs((prev) => [d, ...prev.filter((x) => x.docKind !== d.docKind)])}
        />
      )}

      {step === 3 && (
        <div style={{ fontSize: '12.5px', color: '#2b4731', lineHeight: 1.7 }}>
          <div><strong>{t('onboarding.vehKindLabel')}:</strong> {vehKind}</div>
          <div><strong>{t('onboarding.vehRegLabel')}:</strong> {vehRegNo}</div>
          <div><strong>{t('onboarding.dlNumLabel')}:</strong> {dlNum}</div>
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
