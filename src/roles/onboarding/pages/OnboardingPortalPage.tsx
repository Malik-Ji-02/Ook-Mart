import React, { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  fetchMyApplications,
  type MyApplicationsDto,
} from '../../../data/onboardingAdminApi';
import { useI18n } from '../../../i18n/I18nContext';
import { ApplicationStatusCard } from '../components/ApplicationStatusCard';
import { DriverOnboardingForm } from '../components/DriverOnboardingForm';
import { ShopOnboardingForm } from '../components/ShopOnboardingForm';

export function OnboardingPortalPage() {
  const { notify, go } = useAppContext();
  const { t } = useI18n();
  const [data, setData] = useState<MyApplicationsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeWizard, setActiveWizard] = useState<'none' | 'retail' | 'wholesale' | 'driver'>(() => {
    try {
      const intent = sessionStorage.getItem('ook_signup_role_intent');
      sessionStorage.removeItem('ook_signup_role_intent');
      if (intent === 'shopkeeper') return 'retail';
      if (intent === 'wholesaler') return 'wholesale';
      if (intent === 'driver') return 'driver';
    } catch { /* users can still choose an application from the portal */ }
    return 'none';
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyApplications();
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load applications.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const retailApp = data?.shopApps.find((s) => s.storeKind === 'retail') ?? null;
  const wholesaleApp = data?.shopApps.find((s) => s.storeKind === 'wholesale') ?? null;
  const driverApp = data?.driverApp ?? null;

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '16px 0 80px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', color: '#174026' }}>{t('onboarding.portalTitle')}</h1>
          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#68775e' }}>{t('onboarding.portalSub')}</p>
        </div>
        <button type="button" className="outline" onClick={() => go('Discover')}>{t('common.backHome')}</button>
      </div>

      <div
        style={{
          background: '#f2f7ec',
          border: '1px solid #cfe0bf',
          borderRadius: '10px',
          padding: '10px 14px',
          fontSize: '11.5px',
          color: '#285e3c',
          marginBottom: '16px',
        }}
      >
        {t('onboarding.noAadhaarNote')}
      </div>

      {data && data.pendingRoles.length > 0 && (
        <div
          style={{
            background: '#fef3c7',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '12px',
            color: '#92400e',
            marginBottom: '16px',
          }}
        >
          {t('onboarding.pendingRolesBanner', { roles: data.pendingRoles.join(', ') })}
        </div>
      )}

      {loading ? (
        <p style={{ color: '#68775e', fontSize: '13px' }}>Loading onboarding status…</p>
      ) : activeWizard === 'retail' ? (
        <ShopOnboardingForm
          storeKind="retail"
          existing={retailApp}
          notify={notify}
          onSaved={() => { void load(); }}
          onBack={() => setActiveWizard('none')}
        />
      ) : activeWizard === 'wholesale' ? (
        <ShopOnboardingForm
          storeKind="wholesale"
          existing={wholesaleApp}
          notify={notify}
          onSaved={() => { void load(); }}
          onBack={() => setActiveWizard('none')}
        />
      ) : activeWizard === 'driver' ? (
        <DriverOnboardingForm
          existing={driverApp}
          notify={notify}
          onSaved={() => { void load(); }}
          onBack={() => setActiveWizard('none')}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          <ApplicationStatusCard
            title={t('onboarding.openRetailTitle')}
            subtitle={t('onboarding.openRetailSub')}
            appState={retailApp?.appState ?? null}
            adminNote={retailApp?.adminNote ?? null}
            docCount={retailApp?.docs.length ?? 0}
            onAction={() => setActiveWizard('retail')}
          />
          <ApplicationStatusCard
            title={t('onboarding.openWholesaleTitle')}
            subtitle={t('onboarding.openWholesaleSub')}
            appState={wholesaleApp?.appState ?? null}
            adminNote={wholesaleApp?.adminNote ?? null}
            docCount={wholesaleApp?.docs.length ?? 0}
            onAction={() => setActiveWizard('wholesale')}
          />
          <ApplicationStatusCard
            title={t('onboarding.becomeDriverTitle')}
            subtitle={t('onboarding.becomeDriverSub')}
            appState={driverApp?.appState ?? null}
            adminNote={driverApp?.reviewNote ?? null}
            docCount={driverApp?.docs.length ?? 0}
            onAction={() => setActiveWizard('driver')}
          />
        </div>
      )}
    </div>
  );
}
