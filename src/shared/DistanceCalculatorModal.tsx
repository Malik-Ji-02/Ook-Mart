import { useAppContext } from '../app/AppContext';
import { calculateRouteEstimate } from '../data/shopDatabase';
import { Icon } from './Icon';

export function DistanceCalculatorModal() {
  const {
    isGpsActive,
    address,
    userLocation,
    gpsAccuracy,
    gpsLockTime,
    requestLiveLocation,
    isLocating,
    shops,
    calcShop,
    setCalcShop,
    simulatedKm,
    setSimulatedKm,
    activeRoadKm,
    activeStraightKm,
    travelMode,
    setTravelMode,
    bikeMins,
    drivingMins,
    walkingMins,
    deliveryEta,
    deliveryFee,
    realRouteEstimate,
    total,
    setSelectedShop,
    setModal,
    go,
  } = useAppContext();

  if (!calcShop) {
    return <div className="ui-card ui-text-muted">Distance estimates need a shop from the live directory.</div>;
  }

  return (
    <div className="distance-calc-container">
      <div className="calc-hero-badge">
        <div className={`live-pulse-dot ${isGpsActive ? 'active' : ''}`} />
        <div>
          <strong>{isGpsActive ? 'Live GPS Location' : 'Current Origin (Panipat)'}</strong>
          <p>
            {address} ({userLocation.lat.toFixed(4)}°, {userLocation.lng.toFixed(4)}°)
            {gpsAccuracy ? ` · ±${Math.round(gpsAccuracy)}m accuracy` : ''}
            {gpsLockTime ? ` · ${gpsLockTime}` : ''}
          </p>
        </div>
        <button
          style={{ marginLeft: 'auto', background: '#285c3c', color: '#fff', fontSize: '10px', padding: '6px 10px', borderRadius: '7px', border: 0, cursor: 'pointer' }}
          onClick={requestLiveLocation}
          disabled={isLocating}
        >
          {isLocating ? 'Locating...' : '📍 Refresh GPS'}
        </button>
      </div>

      <div className="calc-section-label">Select Destination Shop (Panipat)</div>
      <div className="shop-selector-scroll">
        {shops.map((s) => (
          <button
            key={s.name}
            className={`shop-pill ${calcShop.name === s.name ? 'active' : ''}`}
            onClick={() => { setCalcShop(s); setSimulatedKm(null); }}
          >
            <span>{s.name.split(' ')[0]}</span>
            <small>({s.distance} km)</small>
          </button>
        ))}
      </div>

      <div className="distance-metric-cards">
        <div className="metric-card highlight">
          <span className="metric-val">{activeRoadKm} km</span>
          <span className="metric-sub">Est. Road Distance</span>
        </div>
        <div className="metric-card">
          <span className="metric-val">{activeStraightKm} km</span>
          <span className="metric-sub">Straight Line (Haversine)</span>
        </div>
      </div>

      <div className="calc-section-label">Estimated Travel Time</div>
      <div className="travel-mode-tabs">
        <button className={`travel-mode-tab ${travelMode === 'bike' ? 'active' : ''}`} onClick={() => setTravelMode('bike')}>
          <Icon name="bike" size={15} /> 2-Wheeler ({bikeMins} min)
        </button>
        <button className={`travel-mode-tab ${travelMode === 'car' ? 'active' : ''}`} onClick={() => setTravelMode('car')}>
          <Icon name="car" size={15} /> Car/Auto ({drivingMins} min)
        </button>
        <button className={`travel-mode-tab ${travelMode === 'walk' ? 'active' : ''}`} onClick={() => setTravelMode('walk')}>
          <Icon name="walk" size={15} /> Walk ({walkingMins} min)
        </button>
      </div>

      <div className="delivery-rule-card">
        <Icon name="truck" size={24} />
        <div>
          <strong>Doorstep Delivery from {calcShop.name}</strong>
          <p>Estimated Arrival: <b>~{deliveryEta} mins</b> (10m prep + {bikeMins}m route transit)</p>
          <span className="delivery-rule-badge">
            {deliveryFee === 0 ? '🎉 Free Delivery Unlocked' : `Delivery Fee: ₹${deliveryFee} (Free above ₹${activeRoadKm <= 2.2 ? 199 : activeRoadKm <= 5 ? 299 : 499})`}
          </span>
          {calcShop.phone && (
            <div style={{ marginTop: '6px' }}>
              <a href={`tel:${calcShop.phone}`} style={{ fontSize: '10px', color: '#285c3c', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Icon name="phone" size={11} /> Call Store: {calcShop.phone}
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="distance-slider-box">
        <div className="slider-header">
          <span>Interactive Distance Simulator</span>
          <b>{activeRoadKm} km</b>
        </div>
        <input
          type="range"
          min="0.5"
          max="15.0"
          step="0.1"
          className="distance-slider-input"
          value={activeRoadKm}
          onChange={(e) => setSimulatedKm(parseFloat(e.target.value))}
        />
        <div className="slider-scale">
          <span>0.5 km (Hyperlocal)</span>
          <span>7.5 km (City)</span>
          <span>15 km (Outskirts)</span>
        </div>
        {simulatedKm !== null && (
          <button
            style={{ marginTop: '8px', background: 'none', border: 0, color: '#285c3c', fontSize: '10px', fontWeight: 700, cursor: 'pointer' }}
            onClick={() => setSimulatedKm(null)}
          >
            ↺ Reset to Live GPS Distance ({realRouteEstimate?.roadDistanceKm} km)
          </button>
        )}
      </div>

      <div className="calc-section-label">All 5 Panipat Shops By Proximity</div>
      <div className="shops-distance-matrix">
        {shops.map((s, idx) => {
          const est = calculateRouteEstimate(userLocation, { lat: s.lat, lng: s.lng }, total);
          return (
            <div
              key={s.name}
              className={`matrix-shop-row ${calcShop.name === s.name ? 'selected' : ''}`}
              onClick={() => { setCalcShop(s); setSimulatedKm(null); }}
            >
              <div className="matrix-shop-left">
                <strong>{idx + 1}. {s.name}</strong>
                <small>{s.landmark ? `${s.landmark} · ` : ''}{s.address.split(',')[1] || s.address.split(',')[0]}</small>
                {s.owner && <small style={{ color: '#678058', fontSize: '9px', marginTop: '2px', display: 'block' }}>Owner: {s.owner} · {s.timing}</small>}
              </div>
              <div className="matrix-shop-right">
                <span className="matrix-shop-dist">{est.roadDistanceKm} km</span>
                <div className="matrix-shop-time">~{est.deliveryTimeEstimateMins}m delivery</div>
              </div>
            </div>
          );
        })}
      </div>

      <a
        className="maps-nav-btn"
        href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${calcShop.lat},${calcShop.lng}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon name="navigation" size={16} />
        <span>Open Directions in Google Maps</span>
      </a>

      <button
        className="primary wide"
        style={{ marginTop: '4px' }}
        onClick={() => {
          setSelectedShop(calcShop);
          setModal('');
          go('Shop');
        }}
      >
        Shop at {calcShop.name} <Icon name="arrow" size={16} />
      </button>
    </div>
  );
}
