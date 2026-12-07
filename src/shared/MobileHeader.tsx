import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';

export function MobileHeader() {
  const {
    role,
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

  return (
    <div className="mobile-header">
      <div className="mobile-header-top">
        <button className="mobile-wordmark" onClick={() => go('Discover')} aria-label="Ook Mart home">
          <span><img src="/ook-mart-logo.svg" alt="Ook Mart" className="mobile-mascot-img" /></span>Ook <strong>Mart</strong><i />
        </button>
        <div className="mobile-header-actions">
          {role === 'Customer' && (
            <button
              className="mobile-header-calc-btn"
              aria-label="Customer In-Store QR Pass"
              title="In-Store QR Pass"
              onClick={() => setModal('Customer QR')}
            >
              <span>📱</span>
            </button>
          )}
          <button
            className="mobile-header-calc-btn"
            aria-label="Distance Calculator"
            title="Calculate distance from live location to shops"
            onClick={() => { setCalcShop(selectedShop || shops[0]); setModal('Distance Calculator'); }}
          >
            <Icon name="ruler" size={19} />
          </button>
          <button aria-label="Notifications" onClick={() => setModal('Notifications')}>
            <Icon name="bell" size={21} /><i />
          </button>
          <button className="mobile-avatar" aria-label="Your account" onClick={() => go('Account')}>
            {role === 'Customer' ? 'AS' : role === 'Shopkeeper' ? 'RS' : role === 'Delivery Guy' ? 'VK' : 'BA'}
          </button>
        </div>
      </div>
      <button className="mobile-location" onClick={() => setModal('Delivery location')}>
        <Icon name="pin" size={16} />
        <span>
          <small>{role === 'Delivery Guy' ? 'ACTIVE DELIVERY ZONE' : role === 'Shopkeeper' || role === 'Wholesale Shopkeeper' ? 'STORE LOCATION' : 'DELIVERING TO HOME'}</small>
          <strong>{address}</strong>
        </span>
        <Icon name="down" size={15} />
        <span className="delivery-estimate">
          {role === 'Delivery Guy' ? (
            <>
              <span className={'fleet-online-dot ' + (deliveryOnline ? 'active' : '')} style={{ display: 'inline-block', marginRight: '5px' }} />
              {deliveryOnline ? 'Duty Online' : 'Offline'}
            </>
          ) : (
            <><Icon name="clock" size={13} />20–30 min</>
          )}
        </span>
      </button>
      <div className="mobile-search">
        <Icon name="search" size={20} />
        <input
          aria-label="Search products and shops"
          value={search}
          onChange={(e) => { setSearch(e.target.value); if (e.target.value) setPage('Search'); }}
          placeholder={role === 'Delivery Guy' ? 'Search pickup shop, route or order…' : 'Search for milk, atta, your local shop…'}
        />
        {search && <button aria-label="Clear search" onClick={() => setSearch('')}>×</button>}
        <span><Icon name="list" size={19} /><button aria-label="Open shopping lists" onClick={() => go('Shopping lists')} /></span>
      </div>
      {!isGpsActive ? (
        <div className="location-permission-banner" onClick={requestLiveLocation}>
          <div className="lpb-icon-box"><Icon name="locate" size={20} /></div>
          <div className="lpb-content">
            <div className="lpb-title"><strong>Enable Live GPS Location</strong><span className="lpb-badge">RECOMMENDED</span></div>
            <p>Currently showing <b>{address}</b>. Tap to grant GPS permission for live distance & route.</p>
          </div>
          <button
            className="lpb-action-btn"
            disabled={isLocating}
            onClick={(e) => { e.stopPropagation(); requestLiveLocation(); }}
          >
            {isLocating ? 'Detecting...' : 'START GPS'}
          </button>
        </div>
      ) : (
        <div className="live-gps-active-strip">
          <span className="live-pulse-dot active" />
          <span>
            Live GPS Active: <b>{address}</b> ({userLocation.lat.toFixed(4)}°, {userLocation.lng.toFixed(4)}°) · ±{gpsAccuracy ? Math.round(gpsAccuracy) : 8}m precision
          </span>
          <button onClick={() => setModal('Distance Calculator')}>CALCULATE</button>
        </div>
      )}
    </div>
  );
}
