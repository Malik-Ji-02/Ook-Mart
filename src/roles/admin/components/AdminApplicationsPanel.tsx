import React from 'react';
import type {
  AdminDriverSummaryDto,
  AdminShopSummaryDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  stateFilter: string;
  onFilterChange: (state: string) => void;
  shops: AdminShopSummaryDto[];
  drivers: AdminDriverSummaryDto[];
  onInspect: (kind: 'shop' | 'driver', id: string) => void;
}

export function AdminApplicationsPanel({
  stateFilter,
  onFilterChange,
  shops,
  drivers,
  onInspect,
}: Props) {
  const { t } = useI18n();

  const filters = [
    { key: 'submitted', label: t('admin.filterSubmitted') },
    { key: 'all', label: t('admin.filterAll') },
    { key: 'approved', label: t('admin.filterApproved') },
    { key: 'rejected', label: t('admin.filterRejected') },
    { key: 'suspended', label: t('admin.filterSuspended') },
  ];

  const empty = shops.length === 0 && drivers.length === 0;

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            className={stateFilter === f.key ? 'primary' : 'outline'}
            style={{ padding: '6px 12px', fontSize: '12px' }}
            onClick={() => onFilterChange(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {empty ? (
        <p style={{ color: '#68775e', fontSize: '13px', padding: '20px 0' }}>{t('admin.emptyQueue')}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {shops.map((s) => (
            <div
              key={s.id}
              style={{
                background: '#ffffff',
                border: '1.5px solid #dce5cf',
                borderRadius: '12px',
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '14px', color: '#174026' }}>
                    {s.storeKind === 'wholesale' ? '📦' : '🏪'} {s.storeName}
                  </strong>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: '#f2f7ec', color: '#285e3c' }}>
                    {s.storeKind} · {s.appState}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#68775e', marginTop: '4px' }}>
                  {s.ownerName} · {s.userPhone} · {s.billCat.toUpperCase()} {s.gstinCode ? `(${s.gstinCode})` : ''}
                </div>
                {s.adminNote && <div style={{ fontSize: '11.5px', color: '#9a3412', marginTop: '3px' }}>{s.adminNote}</div>}
              </div>
              <button
                type="button"
                className="primary"
                style={{ padding: '7px 14px', fontSize: '12px' }}
                onClick={() => onInspect('shop', s.id)}
              >
                {t('admin.inspectBtn')}
              </button>
            </div>
          ))}

          {drivers.map((d) => (
            <div
              key={d.id}
              style={{
                background: '#ffffff',
                border: '1.5px solid #dce5cf',
                borderRadius: '12px',
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '14px', color: '#174026' }}>🛵 {d.fullName}</strong>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: '#f2f7ec', color: '#285e3c' }}>
                    driver · {d.appState}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#68775e', marginTop: '4px' }}>
                  {d.userPhone} · {d.vehKind} · {d.vehRegNo || '—'} · DL: {d.dlNum || '—'}
                </div>
                {d.reviewNote && <div style={{ fontSize: '11.5px', color: '#9a3412', marginTop: '3px' }}>{d.reviewNote}</div>}
              </div>
              <button
                type="button"
                className="primary"
                style={{ padding: '7px 14px', fontSize: '12px' }}
                onClick={() => onInspect('driver', d.id)}
              >
                {t('admin.inspectBtn')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
