import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import type { LocaleCode } from '../../../i18n/types';
import { getAdConsentStatus, type AdConsentStatus } from '../../../components/ads/adConsent';
import { ConsentModal } from '../../../components/ads/ConsentModal';
import { customerStore } from '../../../data/customerStore';
import { getCustomerProfileApi, type CustomerProfileDto } from '../../../data/profilesApi';
import CustomerLoyaltyView from './CustomerLoyaltyView';
import DigitalBillsView from './DigitalBillsView';
import OrderHistoryView from './OrderHistoryView';
import { AccountSecurityPanel } from '../../../shared/AccountSecurityPanel';
import { HelpComplaintsPanel } from '../../../shared/HelpComplaintsPanel';
import { Icon } from '../../../shared/Icon';
import { CustomerProfileEditPanel } from '../components/CustomerProfileEditPanel';

type ProfileTab = 'Menu' | 'Loyalty' | 'Bills' | 'Orders' | 'Preferences' | 'Support';

interface Props {
  customerName: string;
  onOpenQr: () => void;
  onReorder: (items: { name: string; qty: number }[]) => void;
  onCompareWithAi: (items: string[]) => void;
  notify: (msg: string) => void;
  onLogout: () => void;
  initialTab?: ProfileTab;
}

export default function CustomerProfileView({
  customerName,
  onOpenQr,
  onReorder,
  notify,
  onLogout,
  initialTab = 'Menu',
}: Props) {
  const navigate = useNavigate();
  const { go } = useAppContext();
  const { locale, setLocale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const [profile, setProfile] = useState<CustomerProfileDto | null>(null);
  const [prefs, setPrefs] = useState(() => customerStore.getPreferences());
  const [adConsent, setAdConsent] = useState<AdConsentStatus>(() => getAdConsentStatus());
  const [consentOpen, setConsentOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    getCustomerProfileApi().then((data) => {
      if (mounted) setProfile(data);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const displayName = profile?.fullName || customerName;
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'OM';

  const handleSaveBudget = (newBudget: number) => {
    const updated = { ...prefs, monthlyBudget: newBudget };
    setPrefs(updated);
    customerStore.savePreferences(updated);
    notify(`Monthly grocery budget updated to ₹${newBudget}`);
  };

  return (
    <div className="customer-profile-view">
      {/* Profile Hero Header */}
      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce5cf',
          borderRadius: '16px',
          padding: '24px',
          marginBottom: '22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 3px 12px rgba(36, 75, 45, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: '#285e3c',
              color: '#ffffff',
              display: 'grid',
              placeItems: 'center',
              fontSize: '20px',
              fontWeight: 800,
            }}
          >
            {initials}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '20px', margin: 0, color: '#174026' }}>{displayName}</h1>
              <span
                style={{
                  background: '#f2f7ec',
                  border: '1px solid #cfe0bf',
                  color: '#285e3c',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  fontSize: '10px',
                  fontWeight: 700,
                }}
              >
                Customer account
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {profile ? [profile.phone, profile.email, profile.cityCode].filter(Boolean).join(' · ') : 'Loading account details…'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="primary" onClick={onOpenQr} style={{ padding: '10px 16px', fontSize: '11.5px' }}>
            📱 Show In-Store QR
          </button>
          <button className="outline" onClick={onLogout} style={{ padding: '10px 14px', fontSize: '11.5px' }}>
            🚪 Log Out
          </button>
        </div>
      </div>

      {/* Vertical Full-Width Account Navigation */}
      {activeTab === 'Menu' ? (
        <div className="dp-menu-card" data-testid="customer-account-menu" style={{ marginBottom: '18px' }}>
          {[
            { id: 'Loyalty' as const, path: '/customer/account/loyalty', title: t('profile.menuLoyalty'), sub: t('profile.menuLoyaltySub') },
            { id: 'Bills' as const, path: '/customer/account/bills', title: t('profile.menuBills'), sub: t('profile.menuBillsSub') },
            { id: 'Orders' as const, path: '/customer/account/orders', title: t('profile.menuOrders'), sub: t('profile.menuOrdersSub') },
            { id: 'Preferences' as const, path: '/customer/account/preferences', title: t('profile.menuPrefs'), sub: t('profile.menuPrefsSub') },
            { id: 'Support' as const, path: '/customer/account/support', title: t('profile.menuSupport'), sub: t('profile.menuSupportSub') },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`account-nav-${item.id.toLowerCase()}`}
              onClick={() => {
                setActiveTab(item.id);
                navigate(item.path);
              }}
            >
              <Icon name="shop" size={17} />
              <div>
                <strong>{item.title}</strong>
                <small>{item.sub}</small>
              </div>
              <Icon name="chevron" size={16} />
            </button>
          ))}
          <button type="button" data-testid="account-nav-partner" onClick={() => go('Onboarding')}>
            <Icon name="plus" size={17} />
            <div>
              <strong>{t('onboarding.partnerModalBtn')}</strong>
              <small>{t('profile.menuPartnerSub')}</small>
            </div>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      ) : (
        <div style={{ marginBottom: '14px' }}>
          <button
            type="button"
            className="outline"
            style={{ padding: '7px 14px', fontSize: '12px' }}
            onClick={() => {
              setActiveTab('Menu');
              navigate('/customer/account');
            }}
          >
            ← {t('profile.backToAccount')}
          </button>
        </div>
      )}

      {/* Sub-page Contents */}
      {activeTab === 'Loyalty' && <CustomerLoyaltyView onOpenQr={onOpenQr} notify={notify} />}
      {activeTab === 'Bills' && <DigitalBillsView onReorder={onReorder} notify={notify} />}
      {activeTab === 'Orders' && <OrderHistoryView onReorder={onReorder} notify={notify} />}

      {activeTab === 'Preferences' && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #dce5cf',
            borderRadius: '14px',
            padding: '24px',
          }}
        >
          <h2 style={{ fontSize: '17px', color: '#1c492c', margin: '0 0 16px 0' }}>Customer Shopping Preferences</h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '480px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#315438', marginBottom: '6px' }}>
                Monthly Household Grocery Budget (₹):
              </label>
              <input
                type="number"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                value={prefs.monthlyBudget}
                onChange={(e) => handleSaveBudget(Number(e.target.value) || 5000)}
              />
            </div>

            <div>
              <CustomerProfileEditPanel />
              <label htmlFor="customer-lang-select" style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#315438', marginBottom: '6px' }}>
                {t('customerPrefs.languageHeading')} — {t('customerPrefs.languageSub')}
              </label>
              <select
                id="customer-lang-select"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                value={locale}
                onChange={(e) => {
                  const next = e.target.value as LocaleCode;
                  setLocale(next);
                  notify(
                    t('customerPrefs.languageSavedToast', {
                      langName: next === 'hi' ? t('lang.hindi') : t('lang.english'),
                    }),
                  );
                }}
              >
                <option value="en">{t('lang.english')}</option>
                <option value="hi">{t('lang.hindi')}</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 700, color: '#315438', marginBottom: '6px' }}>
                Preferred AI Optimization Default:
              </label>
              <select
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                value={prefs.optimizationPriority}
                onChange={(e) => {
                  const updated = { ...prefs, optimizationPriority: e.target.value as any };
                  setPrefs(updated);
                  customerStore.savePreferences(updated);
                  notify('Default optimization preference updated!');
                }}
              >
                <option value="Best Value">Best Value (Balanced Quality & Price)</option>
                <option value="Cheapest Basket">Cheapest Basket (Lowest Out-of-Pocket)</option>
                <option value="Best Quality">Best Quality (Purity & Certifications)</option>
                <option value="Fastest Delivery">Fastest Delivery (Speed First)</option>
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: '#4c6246' }}>
              <input
                type="checkbox"
                checked={prefs.allowMultiShopSplit}
                onChange={(e) => {
                  const updated = { ...prefs, allowMultiShopSplit: e.target.checked };
                  setPrefs(updated);
                  customerStore.savePreferences(updated);
                }}
                style={{ accentColor: '#285e3c' }}
              />
              Allow splitting basket across multiple shops when net savings exceed delivery fees
            </label>

            <div style={{ borderTop: '1px solid #e1e7d8', paddingTop: '14px', marginTop: '6px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary"
                style={{ padding: '9px 14px', fontSize: '12px' }}
                onClick={() => go('Onboarding')}
              >
                🤝 {t('onboarding.partnerModalBtn')}
              </button>
              <button
                type="button"
                className="outline"
                data-testid="open-ad-consent-btn"
                style={{ padding: '9px 14px', fontSize: '12px' }}
                onClick={() => setConsentOpen(true)}
              >
                {t('ads.manageConsentBtn')} ({adConsent})
              </button>
            </div>
          </div>
        </div>
      )}

      <ConsentModal
        open={consentOpen}
        currentStatus={adConsent}
        onClose={() => setConsentOpen(false)}
        onSaved={(next) => {
          setAdConsent(next);
          notify(`Ad privacy preference saved (${next}).`);
        }}
      />

      {activeTab === 'Support' && <HelpComplaintsPanel notify={notify} />}

      <AccountSecurityPanel />
    </div>
  );
}

