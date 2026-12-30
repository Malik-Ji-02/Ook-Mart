import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { fetchQrTokenApi, getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { listShopBillsApi } from '../../../data/billingApi';
import { fetchShopInventoryApi, fetchShopMeApi } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { AccountSecurityPanel } from '../../../shared/AccountSecurityPanel';
import { HelpComplaintsPanel } from '../../../shared/HelpComplaintsPanel';
import { Icon } from '../../../shared/Icon';
import { StoreProfileEditor } from '../../../shared/StoreProfileEditor';

export function ShopkeeperProfilePage() {
  const { authName, go, setModal, logout, notify, isAuthenticated, realtimeTick } = useAppContext();
  const { locale, toggleLocale, t, formatPaise } = useI18n();
  const langName = locale === 'hi' ? t('lang.hindi') : t('lang.english');
  const [storeName, setStoreName] = useState('');
  const [metaLine, setMetaLine] = useState('');
  const [verified, setVerified] = useState(false);
  const [todaySalesPaise, setTodaySalesPaise] = useState(0);
  const [activeCartCount, setActiveCartCount] = useState(0);
  const [skuCount, setSkuCount] = useState(0);
  const [bizQrUrl, setBizQrUrl] = useState<string | null>(null);
  const [bizQrCode, setBizQrCode] = useState<string | null>(null);

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    Promise.all([fetchShopMeApi(), fetchShopInventoryApi(), listShopBillsApi()])
      .then(([me, inv, bills]) => {
        if (cancelled) return;
        if (me.shop) {
          setStoreName(me.shop.storeName);
          const gstLabel = me.shop.gstinCode ? `GST: ${me.shop.gstinCode}` : 'Local Receipt Shop';
          setMetaLine([me.shop.cityCode, gstLabel].filter(Boolean).join(' · '));
          setVerified(me.shop.verifyState === 'verified');
        }
        setSkuCount(inv.items?.length || 0);
        const active = (bills || []).filter((b) =>
          b.billState === 'submitted' || b.billState === 'verified' || b.billState === 'payment_pending',
        ).length;
        const paidSum = (bills || [])
          .filter((b) => {
            if (b.billState !== 'paid' && b.billState !== 'closed') return false;
            if (!b.paidUtc) return false;
            const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
            return day.format(new Date(b.paidUtc)) === day.format(new Date());
          })
          .reduce((acc, b) => acc + b.totalPaise, 0);
        setActiveCartCount(active);
        setTodaySalesPaise(paidSum);
      })
      .catch(() => {});
    fetchQrTokenApi()
      .then(async (q) => {
        if (cancelled || !q.tokenCode) return;
        const payload = `OOKBIZ:${q.tokenCode}`;
        setBizQrCode(payload);
        const url = await QRCode.toDataURL(payload, { width: 180, margin: 1 });
        if (!cancelled) setBizQrUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, realtimeTick]);

  return (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">{(authName || 'Shopkeeper').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{authName || 'Shopkeeper'}</h1>
              {verified && <span className="mp-verified-badge"><Icon name="shield" size={12} /> {t('shopProfile.verified')}</span>}
            </div>
            <p className="mp-sub">
              <span>🏪 {storeName || 'Store details unavailable'}</span>
            </p>
            <div className="mp-hub-tag">
              <Icon name="pin" size={12} /> {metaLine}
            </div>
          </div>
        </div>
      </div>

      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val">{formatPaise(todaySalesPaise)}</div>
          <div className="dp-score-lbl">{t('shopProfile.todaySales')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{activeCartCount}</div>
          <div className="dp-score-lbl">{t('shopProfile.activeOrders')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{skuCount}</div>
          <div className="dp-score-lbl">{t('shopProfile.products')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val gold">—</div>
          <div className="dp-score-lbl">{t('shopProfile.rating')}</div>
        </div>
      </div>

      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="chart" size={17} />
          <div>
            <strong>{t('shopProfile.menuDashTitle')}</strong>
            <small>{t('shopProfile.menuDashSub')}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => setModal('Add product')}>
          <Icon name="plus" size={17} />
          <div>
            <strong>{t('shopProfile.menuAddTitle')}</strong>
            <small>{t('shopProfile.menuAddSub')}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button
          type="button"
          className="dp-lang-btn"
          onClick={() => {
            const next = toggleLocale();
            const nextName = next === 'hi' ? t('lang.hindi') : t('lang.english');
            notify(t('customerPrefs.languageSavedToast', { langName: nextName }));
          }}
        >
          <Icon name="spark" size={17} />
          <div>
            <strong>{t('shopProfile.menuLangTitle')}</strong>
            <small>{t('shopProfile.menuLangSub', { langName })}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button
          type="button"
          className="dp-logout-btn"
          onClick={() => {
            void logout(t('shopProfile.logoutToast'));
          }}
        >
          <Icon name="logout" size={17} />
          <div>
            <strong>{t('shopProfile.menuLogoutTitle')}</strong>
            <small>{t('shopProfile.menuLogoutSub')}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>
      </div>

      {bizQrUrl && (
        <div className="card" style={{ margin: '12px 0', display: 'flex', alignItems: 'center', gap: '14px' }} data-testid="shopkeeper-business-qr-card">
          <img src={bizQrUrl} alt={t('shopkeeper.businessQrTitle')} style={{ width: '96px', height: '96px', borderRadius: '6px' }} />
          <div>
            <strong>{t('shopkeeper.businessQrTitle')}</strong>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0' }}>{t('shopkeeper.businessQrSub')}</p>
            <code style={{ fontSize: '11px' }}>{bizQrCode}</code>
          </div>
        </div>
      )}

      <StoreProfileEditor />
      <AccountSecurityPanel />
      <HelpComplaintsPanel notify={notify} />

      <p className="account-demo">{t('shopProfile.footerTag')}</p>
    </section>
  );
}
