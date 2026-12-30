import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import { fetchCustomerPantryForecastApi, type CustomerPantryForecastDto } from '../../../data/intelligenceApi';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { categories, photo } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';
import { AdSlot } from '../../../components/ads/AdSlot';
import { HomeBannerCarousel } from '../../../components/ads/HomeBannerCarousel';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { RoleMapView } from '../../../shared/RoleMapView';
import { ShopCardsGrid } from '../components/ShopCardsGrid';

export function CustomerDiscoverPage() {
  const navigate = useNavigate();
  const { t, formatRupees } = useI18n();
  const {
    page,
    delivery,
    setDelivery,
    add,
    notify,
    go,
    setModal,
    category,
    setCategory,
    shops,
    shopFilter,
    setShopFilter,
    products,
    setSearch,
    isAuthenticated,
    authUser,
    realtimeTick,
    userLocation,
    role,
  } = useAppContext();
  const [pantry, setPantry] = useState<CustomerPantryForecastDto | null>(null);
  const [showMap, setShowMap] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) { setPantry(null); return; }
    let cancelled = false;
    fetchCustomerPantryForecastApi().then((data) => { if (!cancelled) setPantry(data); }).catch(() => { if (!cancelled) setPantry(null); });
    return () => { cancelled = true; };
  }, [isAuthenticated, realtimeTick]);

  const urgentItem = pantry?.items.find((it) => it.status === 'reorder_soon') || null;
  const reorderProduct = urgentItem?.bestInvItemId ? products.find((p) => p.id === urgentItem.bestInvItemId) : null;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {page === 'Discover' ? (authUser?.fullName ? t('discover.greetingName', { name: authUser.fullName.split(' ')[0] }) : t('discover.nearbyTitle')) : t('discover.nearbyTitle')}
            <span className="greeting-sun">
              <Icon name="sun" size={25} />
            </span>
          </h1>
          <p>{t('discover.subtitle')}</p>
        </div>
        <div className="segmented">
          <button className={delivery === 'Delivery' ? 'selected' : ''} onClick={() => setDelivery('Delivery')}>
            <Icon name="truck" size={16} />
            {t('discover.modeDelivery')}
          </button>
          <button className={delivery === 'Visit store' ? 'selected' : ''} onClick={() => setDelivery('Visit store')}>
            <Icon name="shop" size={16} />
            {t('discover.modeVisit')}
          </button>
          <button type="button" data-testid="discover-services-btn" onClick={() => navigate('/customer/services')}>
            <Icon name="spark" size={16} />
            {t('discover.modeServices')}
          </button>
        </div>
      </div>

      {page === 'Discover' && (
        <>
          <div
            style={{
              background: '#ffffff',
              border: '1.5px solid #dce8ce',
              borderRadius: '12px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '18px',
              boxShadow: '0 2px 8px rgba(36,75,45,0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '20px' }}>⏳</span>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#1c4a2e' }}>
                  {urgentItem
                    ? `${urgentItem.itemName} · ${urgentItem.daysRemaining !== null ? `${urgentItem.daysRemaining}d left` : `${urgentItem.purchaseCount}× bought`}`
                    : t('discover.pantryEmptyTitle')}
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  {urgentItem && urgentItem.bestShopName
                    ? `${urgentItem.bestShopName}${urgentItem.bestSellPaise ? ` · ${formatRupees(Math.round(urgentItem.bestSellPaise / 100))}` : ''}`
                    : t('discover.pantryEmptySub')}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {reorderProduct ? <button
                className="primary"
                style={{ padding: '6px 12px', fontSize: '10.5px' }}
                onClick={() => {
                  add(reorderProduct.name, reorderProduct);
                  notify(t('common.added', { count: 1 }));
                  go('Cart');
                }}
              >
                {t('discover.reorderBtn', { price: formatRupees(reorderProduct.price) })}
              </button> : <button className="outline" onClick={() => go('Shopping lists')}>{t('discover.listCta')}</button>}
              <button className="outline" style={{ padding: '6px 12px', fontSize: '10.5px' }} onClick={() => setModal('Customer QR')}>
                {t('discover.qrPassBtn')}
              </button>
            </div>
          </div>

          <HomeBannerCarousel enabled={isAuthenticated} updateTick={realtimeTick}>
          <section className="hero">
            <div className="hero-content">
              <span className="hero-kicker">
                <span />
                {t('discover.heroKicker')}
              </span>
              <h2>
                {t('discover.heroTitle1')}
                <br />
                {t('discover.heroTitle2')} <em>{t('discover.heroTitleEm')}</em>
              </h2>
              <p>
                {t('discover.heroDesc1')}
                <br />
                {t('discover.heroDesc2')}
              </p>
              <button onClick={() => go('Nearby shops')}>
                {t('discover.heroCta')}
                <Icon name="arrow" size={17} />
              </button>
              {shops.length > 0 && <div className="hero-proof">
                <span>
                  {t('discover.liveShopCount', { count: shops.length })}
                </span>
              </div>}
            </div>
            <div className="hero-photo" />
            <div className="photo-note">
              <span className="note-icon">
                <Icon name="leaf" size={21} />
              </span>
              <div>
                <strong>{t('discover.photoTitle')}</strong>
                <small>{t('discover.photoSub')}</small>
              </div>
            </div>
            <span className="hero-pagination">
              <b />
              <i />
              <i />
            </span>
          </section>
          </HomeBannerCarousel>

          <section className="smart-strip">
            <div className="smart-strip-main">
              <span className="spark-box">
                <img src="/ook-mart-logo.svg" alt="Ook Mart logo" className="smart-strip-mascot" />
              </span>
              <div className="smart-strip-copy">
                <div className="smart-strip-header">
                  <h3>{t('discover.smartTitle')}</h3>
                  <span className="smart-strip-badge">{t('discover.smartBadge')}</span>
                </div>
                <p>{t('discover.smartDesc')}</p>
              </div>
            </div>
            <div className="smart-strip-action">
              <button onClick={() => go('Smart Cart AI')} className="btn-smart-cart">
                <img src="/ook-mart-logo.svg" alt="" className="btn-mascot-inline" />
                <span>{t('discover.smartCta')}</span>
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </section>

          <section className="category-section">
            <SectionHeading title={t('discover.catHeading')} sub={t('discover.catSub')} />
            <div className="categories">
              {categories.map(([name, img]) => (
                <button
                  className={category === name ? 'category chosen' : 'category'}
                  key={name}
                  onClick={() => {
                    setCategory(name);
                    if (name !== 'All essentials') go('Search');
                  }}
                >
                  <div>
                    <img src={photo(img, 250)} alt="" />
                  </div>
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="nearby">
        <SectionHeading
          title={t('discover.shopsHeading')}
          sub={t('discover.shopsSub')}
          action={page === 'Discover' ? t('discover.viewAllShops') : undefined}
          fn={() => go('Nearby shops')}
        />
        <div className="filter-row">
          <div className="filter-buttons">
            {([
              ['All shops', t('discover.filterAll')],
              ['Free delivery', t('discover.filterFree')],
              ['Open now', t('discover.filterOpen')],
            ] as const).map(([f, label], i) => (
              <button key={f} onClick={() => setShopFilter(f)} className={shopFilter === f ? 'selected' : ''}>
                {i === 0 && <Icon name="shop" size={14} />} {label}
              </button>
            ))}
          </div>
          <span className="shop-count">
            <span />
            {page === 'Discover' ? t('discover.showingTwoOf', { count: shops.length }) : t('discover.shopsNearYou', { count: shops.length })}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
          <button
            type="button"
            className="text-button"
            data-testid="toggle-customer-map"
            style={{ fontSize: '11.5px' }}
            onClick={() => setShowMap((v) => !v)}
          >
            {showMap ? 'Hide Map' : t('map.sharedTitle')}
          </button>
        </div>
        {showMap && (
          <div style={{ marginBottom: '16px' }}>
            <RoleMapView lat={userLocation?.lat} lng={userLocation?.lng} height={240} />
          </div>
        )}
        <ShopCardsGrid limit={page === 'Discover' ? 2 : undefined} />
        {page === 'Discover' && (
          <div className="show-more-row">
            <button className="btn-show-all-shops" onClick={() => go('Nearby shops')}>
              <Icon name="shop" size={17} />
              <span>{t('discover.showAllShops', { count: shops.length })}</span>
              <Icon name="arrow" size={16} />
            </button>
          </div>
        )}
      </section>

      {page === 'Discover' && (
        <>
          <section className="lower-grid">
            <div className="reward-banner">
              <span className="reward-symbol">
                <Icon name="gift" size={34} />
              </span>
              <div>
                <span className="eyebrow">{t('discover.rewardEyebrow')}</span>
                <h3>{t('discover.rewardTitle')}</h3>
                <p>{t('discover.rewardDesc')}</p>
                <button onClick={() => go('Rewards & loyalty')}>
                  {t('discover.rewardCta')} <Icon name="arrow" size={15} />
                </button>
              </div>
              <span className="points-art">
                —
                <small>{t('discover.ookPoints')}</small>
              </span>
            </div>
            <div className="list-banner">
              <Icon name="list" size={29} />
              <div>
                <h3>{t('discover.listTitle')}</h3>
                <p>{t('discover.listDesc')}</p>
                <button onClick={() => go('Shopping lists')}>
                  {t('discover.listCta')} <Icon name="arrow" size={15} />
                </button>
              </div>
            </div>
          </section>
          <section className="home-products-section">
            <SectionHeading
              title={t('discover.favHeading')}
              sub={t('discover.favSub')}
              action={t('discover.exploreProducts')}
              fn={() => go('Search')}
            />
            <ProductCardsGrid limit={10} />
            <div className="show-more-row">
              <button
                className="btn-find-more-products"
                onClick={() => {
                  setSearch('');
                  setCategory('All essentials');
                  go('Search');
                }}
              >
                <Icon name="bag" size={17} />
                <span>{t('discover.findMoreProducts', { extra: products.length > 10 ? products.length - 10 : '+' })}</span>
                <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
          <AdSlot placement="home_banner" role={role} routePath="/customer/discover" />
        </>
      )}
    </>
  );
}
