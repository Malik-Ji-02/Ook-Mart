import { useEffect, useState } from 'react';
import { useAppContext } from '../app/AppContext';
import { getStoreProfileApi } from '../data/profilesApi';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

const GPS_DISMISS_STORAGE_KEY = 'ook_gps_dismissed_until';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function readGpsDismissed(): boolean {
  try {
    const raw = localStorage.getItem(GPS_DISMISS_STORAGE_KEY);
    if (!raw) return false;
    return Number(raw) > Date.now();
  } catch {
    return false;
  }
}

export function MobileHeader() {
  const { t } = useI18n();
  const {
    role,
    authName,
    isAuthenticated,
    realtimeTick,
    page,
    go,
    setModal,
    selectedShop,
    shops,
    setCalcShop,
    address,
    deliveryOnline,
    search,
    setSearch,
    setPage,
    isGpsActive,
    requestLiveLocation,
    isLocating,
    userLocation,
    gpsAccuracy,
  } = useAppContext();

  const [gpsDismissed, setGpsDismissed] = useState<boolean>(readGpsDismissed);
  const [storeName, setStoreName] = useState('');
  useEffect(() => {
    setStoreName('');
    if (!isAuthenticated || (role !== 'shopkeeper' && role !== 'wholesaler')) return;
    let cancelled = false;
    getStoreProfileApi().then((profile) => { if (!cancelled) setStoreName(profile.storeName); }).catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated, role, realtimeTick]);
  const isBusinessRole = role === 'shopkeeper' || role === 'wholesaler' || role === 'admin';
  const showGpsArea = role === 'customer' || (role === 'driver' && page === 'Route');

  const handleDismissGps = (e: React.MouseEvent) => {
    e.stopPropagation();
    setGpsDismissed(true);
    try {
      localStorage.setItem(GPS_DISMISS_STORAGE_KEY, String(Date.now() + SEVEN_DAYS_MS));
    } catch {
      // ignore storage failures in private contexts
    }
  };

  const businessLabel =
    role === 'shopkeeper'
      ? storeName || t('header.businessModeShopkeeper')
      : role === 'wholesaler'
        ? storeName || t('header.businessModeWholesaler')
        : t('header.businessModeAdmin');

  return (
    <div className="mobile-header">
      <div className="mobile-header-top">
        <button className="mobile-wordmark" onClick={() => go('Discover')} aria-label="Ook Mart home">
          <span><img src="/ook-mart-logo.svg" alt="Ook Mart" className="mobile-mascot-img" /></span>Ook <strong>Mart</strong><i />
        </button>
        {isBusinessRole && (
          <span className="ui-business-header-pill" data-testid="business-header-pill">
            {businessLabel}
          </span>
        )}
        <div className="mobile-header-actions">
          {role === 'customer' && (
            <button
              className="mobile-header-calc-btn"
              aria-label="Customer In-Store QR Pass"
              title="In-Store QR Pass"
              onClick={() => setModal('Customer QR')}
            >
              <span>📱</span>
            </button>
          )}
          {!isBusinessRole && (
            <button
              className="mobile-header-calc-btn"
              aria-label="Distance Calculator"
              title="Calculate distance from live location to shops"
              onClick={() => { setCalcShop(selectedShop || shops[0] || null); setModal('Distance Calculator'); }}
            >
              <Icon name="ruler" size={19} />
            </button>
          )}
          <button aria-label="Notifications" onClick={() => setModal('Notifications')}>
            <Icon name="bell" size={21} />
          </button>
          <button className="mobile-avatar" aria-label="Your account" onClick={() => go('Account')}>
            {(authName || 'Account').trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')}
          </button>
        </div>
      </div>

      {!isBusinessRole && (
        <>
          <button className="mobile-location" onClick={() => setModal('Delivery location')}>
            <Icon name="pin" size={16} />
            <span>
              <small>{role === 'driver' ? t('header.activeDeliveryZone') : t('header.deliveringHome')}</small>
              <strong>{address}</strong>
            </span>
            <Icon name="down" size={15} />
            <span className="delivery-estimate">
              {role === 'driver' ? (
                <>
                  <span className={'fleet-online-dot ' + (deliveryOnline ? 'active' : '')} style={{ display: 'inline-block', marginRight: '5px' }} />
                  {deliveryOnline ? t('header.dutyOnline') : t('header.dutyOffline')}
                </>
              ) : (
                <><Icon name="pin" size={13} />{isGpsActive ? 'GPS active' : 'Set location'}</>
              )}
            </span>
          </button>
          <div className="mobile-search">
            <Icon name="search" size={20} />
            <input
              aria-label="Search products and shops"
              value={search}
              onChange={(e) => { setSearch(e.target.value); if (e.target.value) setPage('Search'); }}
              placeholder={role === 'driver' ? t('header.searchDriverPlaceholder') : t('header.searchPlaceholder')}
            />
            {search && <button aria-label="Clear search" onClick={() => setSearch('')}>×</button>}
            <span><Icon name="list" size={19} /><button aria-label="Open shopping lists" onClick={() => go('Shopping lists')} /></span>
          </div>
        </>
      )}

      {showGpsArea && !isGpsActive && !gpsDismissed && (
        <div className="location-permission-banner" data-testid="gps-permission-banner" onClick={requestLiveLocation}>
          <div className="lpb-icon-box"><Icon name="locate" size={20} /></div>
          <div className="lpb-content">
            <div className="lpb-title"><strong>{t('header.enableGps')}</strong><span className="lpb-badge">{t('header.recommended')}</span></div>
            <p>{t('header.gpsPrompt', { address })}</p>
          </div>
          <button
            className="lpb-action-btn"
            disabled={isLocating}
            onClick={(e) => { e.stopPropagation(); requestLiveLocation(); }}
          >
            {isLocating ? t('header.detecting') : t('header.startGps')}
          </button>
          <button
            type="button"
            className="ui-gps-dismiss-btn"
            aria-label={t('header.dismissGps')}
            data-testid="gps-banner-dismiss"
            onClick={handleDismissGps}
          >
            ✕
          </button>
        </div>
      )}

      {showGpsArea && isGpsActive && (
        <div className="live-gps-active-strip">
          <span className="live-pulse-dot active" />
          <span>
            {t('header.liveGpsActive')} <b>{address}</b> ({userLocation.lat.toFixed(4)}°, {userLocation.lng.toFixed(4)}°) · {t('header.precision', { meters: gpsAccuracy ? Math.round(gpsAccuracy) : 8 })}
          </span>
          <button onClick={() => setModal('Distance Calculator')}>{t('header.calculate')}</button>
        </div>
      )}
    </div>
  );
}
