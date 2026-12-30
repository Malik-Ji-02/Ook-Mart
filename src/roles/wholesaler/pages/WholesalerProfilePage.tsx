import { useCallback, useEffect, useState } from 'react';
import { apiJson } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { fetchWholesalerDashboardApi, type WholesalerDashboardDto } from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { AccountSecurityPanel } from '../../../shared/AccountSecurityPanel';
import { HelpComplaintsPanel } from '../../../shared/HelpComplaintsPanel';
import { Icon } from '../../../shared/Icon';
import { StoreProfileEditor } from '../../../shared/StoreProfileEditor';

export function WholesalerProfilePage() {
  const { authName, go, setModal, logout, notify, isAuthenticated, realtimeTick } = useAppContext();
  const { locale, setLocale, formatPaise, t } = useI18n();
  const [data, setData] = useState<WholesalerDashboardDto | null>(null);
  const [editMode, setEditMode] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setData(await fetchWholesalerDashboardApi());
    } catch {
      // keep existing summary
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void load();
  }, [load, realtimeTick]);

  const initials = (authName || 'Wholesaler')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  return (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">{initials}</span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{authName || 'Wholesaler'}</h1>
              {data?.shop.gstinCode && <span className="mp-verified-badge"><Icon name="shield" size={12} /> GST registered</span>}
            </div>
            <p className="mp-sub">
              <span>📦 {data?.shop.storeName || 'Store details unavailable'}</span>
            </p>
            <div className="mp-hub-tag">
              <Icon name="pin" size={12} /> {data?.shop.addrLine || 'Address unavailable'} {data?.shop.gstinCode ? `· GST: ${data.shop.gstinCode}` : ''}
            </div>
          </div>
        </div>
      </div>

      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val">{formatPaise(data?.metrics.revenuePaise ?? 0)}</div>
          <div className="dp-score-lbl">{t('ws.metricRevenue')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{data?.metrics.pendingCount ?? 0}</div>
          <div className="dp-score-lbl">{t('ws.metricOpenOrders')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{data?.metrics.totalSkus ?? 0}</div>
          <div className="dp-score-lbl">{t('ws.metricSkus')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{data?.metrics.lowStockCount ?? 0}</div>
          <div className="dp-score-lbl">{t('ws.metricLowStock')}</div>
        </div>
      </div>

      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="chart" size={17} />
          <div>
            <strong>Store Dashboard &amp; Orders</strong>
            <small>Manage inventory, B2B invoices &amp; bulk pricing</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => setModal('Add product')}>
          <Icon name="plus" size={17} />
          <div>
            <strong>Add New Bulk SKU to Catalogue</strong>
            <small>Add bulk packs, update wholesale rate &amp; stock</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => setLocale(locale === 'en' ? 'hi' : 'en')}>
          <Icon name="shield" size={17} />
          <div>
            <strong>{t('lang.label')}: {locale === 'hi' ? t('lang.hindi') : t('lang.english')}</strong>
            <small>{t('lang.toggleAria')}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button
          type="button"
          className="dp-logout-btn"
          onClick={() => {
            void logout('Logged out of merchant account.');
          }}
        >
          <Icon name="logout" size={17} />
          <div>
            <strong>Log out of Store Account</strong>
            <small>End session and return to guest mode</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>
      </div>

      <div className="card" style={{ margin: '12px 0' }} data-testid="ws-compliance-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <strong>Compliance &amp; Registration (Read-Only)</strong>
            <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
              GSTIN: <code>{data?.shop.gstinCode || 'Not set'}</code> · State Code: <code>{data?.shop.stateCode || '—'}</code> · Min Order: {formatPaise(data?.shop.minOrderPaise ?? 0)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="outline"
              data-testid="ws-request-compliance-btn"
              onClick={async () => {
                const msg = window.prompt('Describe compliance change requested (e.g. updated GSTIN or FSSAI):', 'Update GSTIN / FSSAI details');
                if (!msg || !msg.trim()) return;
                try {
                  await apiJson('/api/support/tickets', {
                    method: 'POST',
                    body: JSON.stringify({ subject: 'Wholesale compliance change request', category: 'compliance', description: msg.trim() }),
                  });
                  notify('Compliance change request submitted to Admin.');
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Unable to submit request');
                }
              }}
            >
              {t('wsProfile.requestChange')}
            </button>
            <button type="button" className="primary" onClick={() => setEditMode((v) => !v)} data-testid="ws-profile-edit-toggle">
              {editMode ? t('common.close') : t('catalogue.editBtn')}
            </button>
          </div>
        </div>
      </div>

      {editMode && <StoreProfileEditor />}
      <AccountSecurityPanel />
      <HelpComplaintsPanel notify={notify} />
    </section>
  );
}
