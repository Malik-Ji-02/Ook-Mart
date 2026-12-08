import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';

export function ShopkeeperProfilePage() {
  const { authName, go, setModal, logout, notify } = useAppContext();
  const { locale, toggleLocale, t, formatRupees } = useI18n();
  const langName = locale === 'hi' ? t('lang.hindi') : t('lang.english');

  // MOCK: replaced in WP-5 (merchant profile stats & GSTIN loaded from server)
  return (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">RS</span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{authName || 'Ramesh Sharma'}</h1>
              <span className="mp-verified-badge"><Icon name="shield" size={12} /> {t('shopProfile.verified')}</span>
            </div>
            <p className="mp-sub">
              <span>🏪 Sharma General Store</span>
            </p>
            <div className="mp-hub-tag">
              <Icon name="pin" size={12} /> Model Town, Panipat · GST: 06AAAAA0000A1Z5
            </div>
          </div>
        </div>
      </div>

      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val">{formatRupees(24580)}</div>
          <div className="dp-score-lbl">{t('shopProfile.todaySales')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">28</div>
          <div className="dp-score-lbl">{t('shopProfile.activeOrders')}</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">342</div>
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
