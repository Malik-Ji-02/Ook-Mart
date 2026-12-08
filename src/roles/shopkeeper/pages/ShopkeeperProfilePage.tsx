import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { listShopBillsApi } from '../../../data/billingApi';
import { fetchShopInventoryApi, fetchShopMeApi } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';

export function ShopkeeperProfilePage() {
  const { authName, go, setModal, logout, notify, isAuthenticated } = useAppContext();
  const { locale, toggleLocale, t, formatPaise } = useI18n();
  const langName = locale === 'hi' ? t('lang.hindi') : t('lang.english');
  const [storeName, setStoreName] = useState('Verma Kirana & General Store');
  const [metaLine, setMetaLine] = useState('Panipat');
  const [todaySalesPaise, setTodaySalesPaise] = useState(0);
  const [activeCartCount, setActiveCartCount] = useState(0);
  const [skuCount, setSkuCount] = useState(0);

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    Promise.all([fetchShopMeApi(), fetchShopInventoryApi(), listShopBillsApi()])
      .then(([me, inv, bills]) => {
        if (cancelled) return;
        if (me.shop) {
          setStoreName(me.shop.storeName);
          const gstLabel = me.shop.gstinCode ? `GST: ${me.shop.gstinCode}` : 'Local Receipt Shop';
          setMetaLine(`${me.shop.cityCode || 'Panipat'} · ${gstLabel}`);
        }
        setSkuCount(inv.items?.length || 0);
        const active = (bills || []).filter((b) =>
          b.billState === 'submitted' || b.billState === 'verified' || b.billState === 'payment_pending',
        ).length;
        const paidSum = (bills || [])
          .filter((b) => b.billState === 'paid' || b.billState === 'closed')
          .reduce((acc, b) => acc + b.totalPaise, 0);
        setActiveCartCount(active);
        setTodaySalesPaise(paidSum);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  return (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">RS</span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{authName || 'Ramesh Testuser'}</h1>
              <span className="mp-verified-badge"><Icon name="shield" size={12} /> {t('shopProfile.verified')}</span>
            </div>
            <p className="mp-sub">
              <span>🏪 {storeName}</span>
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
          <div className="dp-score-val gold"><span>★</span> 4.8</div>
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

        <button type="button" onClick={() => setModal('Switch account')}>
          <Icon name="shop" size={17} />
          <div>
            <strong>{t('shopProfile.menuSwitchTitle')}</strong>
            <small>{t('shopProfile.menuSwitchSub')}</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Landing')}>
          <Icon name="home" size={17} />
          <div>
            <strong>{t('shopProfile.menuHomeTitle')}</strong>
            <small>{t('shopProfile.menuHomeSub')}</small>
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

      <p className="account-demo">{t('shopProfile.footerTag')}</p>
    </section>
  );
}
