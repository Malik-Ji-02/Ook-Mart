import React from 'react';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  title: string;
  subtitle: string;
  appState: 'draft' | 'submitted' | 'approved' | 'rejected' | 'suspended' | null;
  adminNote: string | null;
  docCount: number;
  onAction: () => void;
}

const STATE_STYLE: Record<string, { bg: string; color: string }> = {
  draft: { bg: '#f3f4f6', color: '#374151' },
  submitted: { bg: '#fef3c7', color: '#92400e' },
  approved: { bg: '#dcfce7', color: '#166534' },
  rejected: { bg: '#fee2e2', color: '#991b1b' },
  suspended: { bg: '#fce7f3', color: '#9d174d' },
};

export function ApplicationStatusCard({
  title,
  subtitle,
  appState,
  adminNote,
  docCount,
  onAction,
}: Props) {
  const { t } = useI18n();

  const stateLabel =
    appState === 'draft'
      ? t('onboarding.stateDraft')
      : appState === 'submitted'
        ? t('onboarding.stateSubmitted')
        : appState === 'approved'
          ? t('onboarding.stateApproved')
          : appState === 'rejected'
            ? t('onboarding.stateRejected')
            : appState === 'suspended'
              ? t('onboarding.stateSuspended')
              : null;

  const badge = appState ? (STATE_STYLE[appState] ?? STATE_STYLE.draft) : null;

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '15px', color: '#174026' }}>{title}</h3>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#68775e' }}>{subtitle}</p>
        </div>
        {stateLabel && badge && (
          <span
            style={{
              background: badge.bg,
              color: badge.color,
              borderRadius: '999px',
              padding: '3px 10px',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {stateLabel}
          </span>
        )}
      </div>

      {adminNote && (
        <div
          style={{
            background: '#fff7ed',
            border: '1px solid #fed7aa',
            borderRadius: '8px',
            padding: '8px 10px',
            fontSize: '11.5px',
            color: '#9a3412',
          }}
        >
          {t('onboarding.adminNoteLabel', { note: adminNote })}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
        <span style={{ fontSize: '11px', color: '#68775e' }}>
          {docCount > 0 ? `${docCount} document(s) attached` : 'No documents uploaded yet'}
        </span>
        <button type="button" className="primary" style={{ padding: '7px 14px', fontSize: '12px' }} onClick={onAction}>
          {appState === 'rejected' ? t('onboarding.resubmitBtn') : t('onboarding.startAppBtn')}
        </button>
      </div>
    </div>
  );
}
