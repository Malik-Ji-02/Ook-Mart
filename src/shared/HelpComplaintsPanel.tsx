import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { getAccessToken } from '../app/authClient';
import { useI18n } from '../i18n/I18nContext';

interface TicketDto {
  id: string;
  roleCode: string;
  subject: string;
  detail: string | null;
  ticketState: string;
  adminNote: string | null;
  createdUtc: string;
}

export function HelpComplaintsPanel({ notify }: { notify: (msg: string) => void }) {
  const { t } = useI18n();
  const [subject, setSubject] = useState('');
  const [detail, setDetail] = useState('');
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await fetch('/api/support/tickets/mine', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok && json?.success) {
        setTickets(json.data.tickets || []);
      }
    } catch {
      // ignore offline load failure
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || subject.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify({ subject: subject.trim(), detail: detail.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        notify(json?.error?.message || t('common.saveFailed'));
        return;
      }
      setSubject('');
      setDetail('');
      notify(t('support.submittedToast'));
      await load();
    } catch {
      notify(t('common.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="help-complaints-panel"
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '16px',
        marginTop: '14px',
      }}
    >
      <strong style={{ display: 'block', fontSize: '14px', color: '#1b482b', marginBottom: '4px' }}>
        {t('support.title')}
      </strong>
      <small style={{ display: 'block', fontSize: '11.5px', color: '#6b7962', marginBottom: '12px' }}>
        {t('support.sub')}
      </small>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '480px' }}>
        <input
          type="text"
          placeholder={t('support.subjectPlaceholder')}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          required
          minLength={3}
          maxLength={140}
          data-testid="support-subject-input"
          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0', fontSize: '12.5px' }}
        />
        <textarea
          rows={2}
          placeholder={t('support.detailPlaceholder')}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          data-testid="support-detail-input"
          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0', fontSize: '12.5px' }}
        />
        <button
          type="submit"
          className="primary"
          disabled={busy}
          data-testid="support-submit-btn"
          style={{ alignSelf: 'flex-start', padding: '7px 14px', fontSize: '12px' }}
        >
          {busy ? t('auth.savingBtn') : t('support.submitBtn')}
        </button>
      </form>

      {tickets.length > 0 && (
        <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <strong style={{ fontSize: '12px', color: '#394b34' }}>{t('support.recentTitle')}</strong>
          {tickets.slice(0, 6).map((tk) => (
            <div key={tk.id} style={{ padding: '8px 10px', background: '#f8faf5', border: '1px solid #e1e7d8', borderRadius: '8px', fontSize: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <strong>{tk.subject}</strong>
                <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#1b482b' }}>{tk.ticketState}</span>
              </div>
              {tk.adminNote && <small style={{ display: 'block', color: '#4d6048', marginTop: '3px' }}>Admin: {tk.adminNote}</small>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
