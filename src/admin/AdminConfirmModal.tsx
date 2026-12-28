import { useEffect, useState, type FormEvent } from 'react';
import { Button, ButtonRow, Modal, TextField } from '../ui';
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
      <Modal
        onClose={onCancel}
        title={actionLabel}
        testId="admin-reason-modal"
        footer={
          <ButtonRow>
            <Button variant="secondary" onClick={onCancel}>Cancel</Button>
            <Button type="submit" form="adm-reason-form" variant="primary">Continue</Button>
          </ButtonRow>
        }
      >
        <form id="adm-reason-form" className="ui-stack" onSubmit={handleReasonNext}>
          <p className="ui-page-sub">Provide an audit reason before confirming your identity.</p>
          <TextField
            label="Audit reason"
            placeholder="Reason (3–240 chars)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            maxLength={240}
            error={err || null}
          />
        </form>
      </Modal>
    );
  }

  return (
    <Modal
      onClose={onCancel}
      title="Confirm it's you"
      testId="admin-confirm-identity-modal"
      footer={
        <ButtonRow>
          <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="submit" form="adm-reauth-form" variant="danger" loading={busy} data-testid="admin-reauth-confirm-btn">
            Confirm
          </Button>
        </ButtonRow>
      }
    >
      <form
        id="adm-reauth-form"
        className="ui-stack"
        autoComplete="off"
        onSubmit={(e) => void handlePasswordSubmit(e)}
      >
        <p className="ui-page-sub">
          Action: <strong>{actionLabel}</strong>. Enter your admin password to proceed.
        </p>
        <TextField
          label="Admin password"
          type="password"
          name="adm_reauth_pw_verify"
          autoComplete="off"
          data-testid="admin-reauth-password-input"
          placeholder="Admin password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          required
          error={err || null}
        />
      </form>
    </Modal>
  );
}
