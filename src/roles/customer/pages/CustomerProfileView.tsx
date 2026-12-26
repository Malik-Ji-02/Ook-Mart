import React, { useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import type { LocaleCode } from '../../../i18n/types';
import { getAdConsentStatus, type AdConsentStatus } from '../../../components/ads/adConsent';
import { ConsentModal } from '../../../components/ads/ConsentModal';
import { customerStore } from '../../../data/customerStore';
import CustomerLoyaltyView from './CustomerLoyaltyView';
import DigitalBillsView from './DigitalBillsView';
import OrderHistoryView from './OrderHistoryView';
import HouseholdPlannerView from './HouseholdPlannerView';
import { AccountSecurityPanel } from '../../../shared/AccountSecurityPanel';

interface Props {
  customerName: string;
  onOpenQr: () => void;
  onReorder: (items: { name: string; qty: number }[]) => void;
  onCompareWithAi: (items: string[]) => void;
  notify: (msg: string) => void;
  onLogout: () => void;
}

type ProfileTab = 'Loyalty' | 'Bills' | 'Orders' | 'Planner' | 'Preferences' | 'Support';

export default function CustomerProfileView({
  customerName,
  onOpenQr,
  onReorder,
  onCompareWithAi,
  notify,
  onLogout,
}: Props) {
  const { go } = useAppContext();
  const { locale, setLocale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ProfileTab>('Loyalty');
  const [loyalty] = useState(() => customerStore.getLoyalty());
  const [prefs, setPrefs] = useState(() => customerStore.getPreferences());
  const [adConsent, setAdConsent] = useState<AdConsentStatus>(() => getAdConsentStatus());
  const [consentOpen, setConsentOpen] = useState(false);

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
            AS
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '20px', margin: 0, color: '#174026' }}>{customerName}</h1>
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
                {loyalty.tier} Member
              </span>
            </div>
            <div style={{ fontSize: '11px', color: '#74836c', marginTop: '4px' }}>
              +91 98123 45678 · Model Town, Panipat · <strong>{loyalty.points} pts available</strong>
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

      {/* Profile Section Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          paddingBottom: '8px',
          marginBottom: '20px',
          borderBottom: '1px solid #e1e7d8',
        }}
      >
        {[
          { id: 'Loyalty', label: '💎 Loyalty & Rewards' },
          { id: 'Bills', label: '🧾 Digital Bills' },
          { id: 'Orders', label: '📦 Orders & Tracking' },
          { id: 'Planner', label: '🏠 Grocery Planner' },
          { id: 'Preferences', label: '⚙️ Preferences' },
          { id: 'Support', label: '🛟 Help & Complaints' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? 'primary' : 'outline'}
            style={{
              padding: '8px 14px',
              fontSize: '11px',
              whiteSpace: 'nowrap',
              borderRadius: '8px',
            }}
            onClick={() => setActiveTab(tab.id as ProfileTab)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      {activeTab === 'Loyalty' && <CustomerLoyaltyView onOpenQr={onOpenQr} notify={notify} />}
      {activeTab === 'Bills' && <DigitalBillsView onReorder={onReorder} notify={notify} />}
      {activeTab === 'Orders' && <OrderHistoryView onReorder={onReorder} notify={notify} />}
      {activeTab === 'Planner' && (
        <HouseholdPlannerView
          onAddListToCart={onReorder}
          onCompareWithAi={onCompareWithAi}
          notify={notify}
        />
      )}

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

      {activeTab === 'Support' && (
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #dce5cf',
            borderRadius: '14px',
            padding: '24px',
          }}
        >
          <h2 style={{ fontSize: '17px', color: '#1c492c', margin: '0 0 16px 0' }}>Support & Dispute Resolution</h2>
          <p style={{ fontSize: '11.5px', color: '#68775e', marginBottom: '18px' }}>
            Encountered an issue with an offline bill, missing product, or delivery delay? Our Panipat merchant helpline is ready.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {[
              { title: 'Incorrect Bill or Missing Item', desc: 'Report discrepancy in items or charged amount' },
              { title: 'Damaged or Expired Goods', desc: 'Instant refund request or store exchange guarantee' },
              { title: 'Delayed Delivery Partner', desc: 'Direct dispatcher check for orders out for delivery' },
              { title: 'Loyalty Points Not Added', desc: 'Sync offline receipt token with support' },
            ].map((ticket) => (
              <div
                key={ticket.title}
                style={{
                  background: '#f8faf5',
                  border: '1px solid #e1e7d8',
                  borderRadius: '10px',
                  padding: '14px',
                }}
              >
                <strong style={{ fontSize: '12.5px', color: '#1b482b', display: 'block', marginBottom: '4px' }}>
                  {ticket.title}
                </strong>
                <p style={{ fontSize: '10.5px', color: '#74836c', margin: '0 0 10px 0' }}>{ticket.desc}</p>
                <button
                  className="outline"
                  style={{ padding: '6px 12px', fontSize: '10.5px' }}
                  onClick={() => notify(`Ticket opened for: "${ticket.title}". Support will respond in ~15 mins.`)}
                >
                  Raise Ticket →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <AccountSecurityPanel />
    </div>
  );
}

