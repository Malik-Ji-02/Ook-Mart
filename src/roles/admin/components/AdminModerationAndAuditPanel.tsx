import React from 'react';
import type {
  AdminCatalogReportDto,
  AdminDriverSummaryDto,
  AdminShopSummaryDto,
  AuditEventDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';

interface ModerationProps {
  reports: AdminCatalogReportDto[];
  onModerate: (catItemId: string, action: 'admin_verify' | 'dismiss_report') => void;
}

export function AdminModerationPanel({ reports, onModerate }: ModerationProps) {
  const { t } = useI18n();
  if (reports.length === 0) {
    return <p style={{ color: '#68775e', fontSize: '13px' }}>{t('admin.emptyReports')}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {reports.map((r) => (
        <div
          key={r.reportId}
          style={{
            background: '#ffffff',
            border: '1.5px solid #dce5cf',
            borderRadius: '12px',
            padding: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong style={{ fontSize: '14px', color: '#174026' }}>
              {r.brandName} — {r.itemName}
            </strong>
            <div style={{ fontSize: '12px', color: '#68775e', marginTop: '3px' }}>
              State: {r.verifyState} · HSN: {r.hsnCode || '—'} · {r.createdUtc.slice(0, 16).replace('T', ' ')}
            </div>
            {r.payloadJson && <div style={{ fontSize: '11px', color: '#9a3412', marginTop: '2px' }}>{r.payloadJson}</div>}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => onModerate(r.catItemId, 'admin_verify')}>
              {t('admin.markVerifiedBtn')}
            </button>
            <button type="button" className="outline" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => onModerate(r.catItemId, 'dismiss_report')}>
              {t('admin.dismissBtn')}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

interface AuditProps {
  logs: AuditEventDto[];
  actionFilter: string;
  onActionFilterChange: (val: string) => void;
  onSearch: () => void;
}

export function AdminAuditPanel({ logs, actionFilter, onActionFilterChange, onSearch }: AuditProps) {
  const { t } = useI18n();
  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <input
          className="field"
          style={{ maxWidth: '280px', margin: 0 }}
          value={actionFilter}
          placeholder={t('admin.auditActionFilter')}
          onChange={(e) => onActionFilterChange(e.target.value)}
        />
        <button type="button" className="primary" onClick={onSearch}>Filter</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {logs.map((log) => (
          <div
            key={log.id}
            style={{
              background: '#ffffff',
              border: '1px solid #e1e7d8',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <strong>{log.actionCode}</strong>
              <span style={{ color: '#68775e' }}>{log.createdUtc.slice(0, 19).replace('T', ' ')}</span>
            </div>
            <div style={{ color: '#4c6246', marginTop: '2px' }}>
              {log.entityKind} ({log.entityId.slice(0, 8)}…) · Actor: {log.actorName || log.actorPhone || 'System'}
            </div>
            {log.payloadJson && <div style={{ color: '#68775e', fontSize: '11px', marginTop: '2px' }}>{log.payloadJson}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminDirectoriesPanel({
  shops,
  drivers,
  onInspect,
}: {
  shops: AdminShopSummaryDto[];
  drivers: AdminDriverSummaryDto[];
  onInspect: (kind: 'shop' | 'driver', id: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
      <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '14px' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: '14px', color: '#174026' }}>Shops & Wholesalers ({shops.length})</h3>
        {shops.map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5ea', fontSize: '12px' }}>
            <span>{s.storeName} ({s.storeKind} · {s.appState})</span>
            <button type="button" className="outline" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => onInspect('shop', s.id)}>Open</button>
          </div>
        ))}
      </div>
      <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '14px' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: '14px', color: '#174026' }}>Drivers ({drivers.length})</h3>
        {drivers.map((d) => (
          <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f1f5ea', fontSize: '12px' }}>
            <span>{d.fullName} ({d.appState}{d.isOnline ? ' · ONLINE' : ''})</span>
            <button type="button" className="outline" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => onInspect('driver', d.id)}>Open</button>
          </div>
        ))}
      </div>
    </div>
  );
}
