import { useEffect, useState, type FormEvent } from 'react';
import { adminReauth } from './adminApi';

interface ConfirmPasswordProps {
  actionLabel: string;
  needsReason?: boolean;
  onCancel: () => void;
  onConfirmed: (reason: string) => Promise<void>;
}

/**
 * Single-field "Confirm it's you" admin identity dialog.
 * Strictly renders ONE password input (no phone/username, autoComplete="off", empty on open)
 * to prevent browser password managers from autofilling saved non-admin logins.
 */
export function AdminConfirmModal({ actionLabel, needsReason = true, onCancel, onConfirmed }: ConfirmPasswordProps) {
  const [step, setStep] = useState<'reason' | 'password'>(needsReason ? 'reason' : 'password');
  const [reason, setReason] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPw('');
    setErr('');
  }, [step, actionLabel]);

  const handleReasonNext = (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setErr('Please enter a reason (3–240 characters).');
      return;
    }
    setErr('');
    setStep('password');
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await adminReauth(pw);
      await onConfirmed(reason.trim());
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Incorrect password.');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'reason') {
    return (
      <div className="adm-modal-bg" onClick={onCancel}>
        <form className="adm-modal" data-testid="admin-reason-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleReasonNext}>
          <h2 style={{ margin: '0 0 8px', fontSize: '17px' }}>{actionLabel}</h2>
          <p style={{ fontSize: '12.5px', color: '#5c6e5e' }}>Provide an audit reason before confirming your identity.</p>
          <input
            className="adm-input"
            style={{ width: '100%', marginBottom: '10px' }}
            placeholder="Reason (3–240 chars)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            maxLength={240}
          />
          {err && <p role="alert" style={{ color: '#b42318', fontSize: '12px' }}>{err}</p>}
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" className="adm-btn outline" onClick={onCancel}>Cancel</button>
            <button type="submit" className="adm-btn">Continue</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="adm-modal-bg" onClick={onCancel}>
      <form
        className="adm-modal"
        data-testid="admin-confirm-identity-modal"
        autoComplete="off"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void handlePasswordSubmit(e)}
      >
        <h2 style={{ margin: '0 0 8px', fontSize: '17px' }}>Confirm it&apos;s you</h2>
        <p style={{ fontSize: '12.5px', color: '#5c6e5e' }}>
          Action: <strong>{actionLabel}</strong>. Enter your admin password to proceed.
        </p>
        <input
          className="adm-input"
          style={{ width: '100%', marginBottom: '10px' }}
          type="password"
          name="adm_reauth_pw_verify"
          autoComplete="off"
          data-testid="admin-reauth-password-input"
          placeholder="Admin password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          required
        />
        {err && <p role="alert" style={{ color: '#b42318', fontSize: '12px' }}>{err}</p>}
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button type="button" className="adm-btn outline" disabled={busy} onClick={onCancel}>Cancel</button>
          <button type="submit" className="adm-btn danger" disabled={busy} data-testid="admin-reauth-confirm-btn">
            {busy ? 'Verifying…' : 'Confirm'}
          </button>
        </div>
      </form>
    </div>
  );
}
