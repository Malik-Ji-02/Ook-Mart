import React, { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { apiJson } from '../../../app/authClient';
import { AdminHomeBanners } from '../../../components/ads/AdminHomeBanners';
import { Button } from '../../../ui';
import {
  fetchAdminApplications,
  fetchAdminAuditLogs,
  fetchAdminCatalogReports,
  fetchAdminOverview,
  moderateAdminCatalog,
  type AdminCatalogReportDto,
  type AdminDriverSummaryDto,
  type AdminOverviewDto,
  type AdminShopSummaryDto,
  type AuditEventDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';
import { RoleMapView } from '../../../shared/RoleMapView';
import { AdminApplicationDetailModal } from '../components/AdminApplicationDetailModal';
import { AdminApplicationsPanel } from '../components/AdminApplicationsPanel';
import {
  AdminAuditPanel,
  AdminDirectoriesPanel,
  AdminModerationPanel,
} from '../components/AdminModerationAndAuditPanel';

type AdminTab = 'overview' | 'directories' | 'moderation' | 'audit' | 'map' | 'banners';

export function AdminDashboardPage() {
  const { notify, logout } = useAppContext();
  const { t } = useI18n();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stateFilter, setStateFilter] = useState('submitted');
  const [overview, setOverview] = useState<AdminOverviewDto | null>(null);
  const [shops, setShops] = useState<AdminShopSummaryDto[]>([]);
  const [drivers, setDrivers] = useState<AdminDriverSummaryDto[]>([]);
  const [reports, setReports] = useState<AdminCatalogReportDto[]>([]);
  const [logs, setLogs] = useState<AuditEventDto[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [inspectTarget, setInspectTarget] = useState<{ kind: 'shop' | 'driver'; id: string } | null>(null);

  const loadAll = useCallback(async (filterVal = stateFilter) => {
    try {
      const [ov, apps, reps, auditRows] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminApplications(tab === 'directories' ? 'all' : filterVal),
        fetchAdminCatalogReports(),
        fetchAdminAuditLogs(actionFilter),
      ]);
      setOverview(ov);
      setShops(apps.shops);
      setDrivers(apps.drivers);
      setReports(reps);
      setLogs(auditRows);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load admin console.');
    }
  }, [stateFilter, tab, actionFilter, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleModerate(catItemId: string, action: 'admin_verify' | 'dismiss_report') {
    try {
      await moderateAdminCatalog(catItemId, action);
      notify(`Catalog item updated (${action})`);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Moderation failed.');
    }
  }

  return (
    <div style={{ maxWidth: '1040px', margin: '0 auto', padding: '12px 0 80px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', color: '#174026' }}>{t('admin.title')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#68775e' }}>{t('admin.sub')}</p>
        </div>
        <button type="button" className="outline" onClick={() => { void logout(); }}>Log out</button>
      </div>

      {overview && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '16px' }}>
          {[
            [t('admin.kpiPendingShops'), overview.pendingShops],
            [t('admin.kpiPendingWs'), overview.pendingWholesalers],
            [t('admin.kpiPendingDrivers'), overview.pendingDrivers],
            [t('admin.kpiApprovedShops'), overview.approvedShops],
            [t('admin.kpiSuspended'), overview.suspendedShops + overview.suspendedDrivers],
            [t('admin.kpiReports'), overview.openCatalogReports],
          ].map(([label, val]) => (
            <div key={String(label)} style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '12px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: '#68775e', fontWeight: 700 }}>{label}</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#174026', marginTop: '4px' }}>{val}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {([
          ['overview', t('admin.tabOverview')],
          ['directories', t('admin.tabDirectories')],
          ['moderation', t('admin.tabModeration')],
          ['banners', t('banners.manage')],
          ['audit', t('admin.tabAudit')],
          ['map', t('map.adminTab')],
        ] as const).map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? 'primary' : 'secondary'}
            style={{ padding: '7px 14px', fontSize: '12px' }}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === 'overview' && (
        <AdminApplicationsPanel
          stateFilter={stateFilter}
          onFilterChange={(next) => {
            setStateFilter(next);
            void loadAll(next);
          }}
          shops={shops}
          drivers={drivers}
          onInspect={(kind, id) => setInspectTarget({ kind, id })}
        />
      )}

      {tab === 'directories' && (
        <AdminDirectoriesPanel
          shops={shops}
          drivers={drivers}
          onInspect={(kind, id) => setInspectTarget({ kind, id })}
        />
      )}

      {tab === 'moderation' && (
        <AdminModerationPanel
          reports={reports}
          onModerate={(catItemId, action) => { void handleModerate(catItemId, action); }}
        />
      )}

      {tab === 'audit' && (
        <AdminAuditPanel
          logs={logs}
          actionFilter={actionFilter}
          onActionFilterChange={setActionFilter}
          onSearch={() => { void loadAll(); }}
        />
      )}

      {tab === 'map' && (
        <RoleMapView height={340} />
      )}
      {tab === 'banners' && <AdminHomeBanners request={apiJson} notify={notify} />}

      {inspectTarget && (
        <AdminApplicationDetailModal
          kind={inspectTarget.kind}
          id={inspectTarget.id}
          notify={notify}
          onClose={() => setInspectTarget(null)}
          onUpdated={() => { void loadAll(); }}
        />
      )}
    </div>
  );
}
