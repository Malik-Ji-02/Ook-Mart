import { useAppContext } from '../app/AppContext';
import { panipatPresets } from '../data/shopDatabase';
import { Icon } from './Icon';

export function DeliveryLocationModal() {
  const {
    address,
    setAddress,
    liveCoords,
    isLocating,
    requestLiveLocation,
    updateLocationAndShops,
    selectedShop,
    shops,
    setCalcShop,
    setModal,
    notify,
  } = useAppContext();

  return (
    <div className="location-modal-body">
      <div className="live-location-banner">
        <div className="live-indicator-dot" />
        <div>
          <strong>Live Location Active</strong>
          <p>{address} {liveCoords ? `(${liveCoords.lat.toFixed(4)}°, ${liveCoords.lng.toFixed(4)}°)` : 'Panipat, Haryana'}</p>
        </div>
      </div>
      <button
        type="button"
        className="primary wide live-locate-btn"
        onClick={() => { requestLiveLocation(); setModal(''); }}
        disabled={isLocating}
      >
        <Icon name="pin" size={18} />
        {isLocating ? 'Detecting GPS coordinates...' : '📍 Use Current Live Location (GPS)'}
      </button>
      <div className="divider-or"><span>OR SELECT PANIPAT LOCALITY</span></div>
      <div className="panipat-presets">
        {panipatPresets.map((p) => (
          <button
            key={p.name}
            type="button"
            className={`preset-area-card ${address.includes(p.name.split(',')[0]) ? 'active' : ''}`}
            onClick={() => {
              updateLocationAndShops({ lat: p.lat, lng: p.lng }, p.name, 10, true);
              setModal('');
              notify(`Location set to ${p.name}`);
            }}
          >
            <span className="preset-icon"><Icon name="shop" size={18} /></span>
            <div className="preset-info">
              <strong>{p.name}</strong>
              <small>{p.desc} · Landmark: {p.landmark} (PIN {p.pincode})</small>
            </div>
            <Icon name="arrow" size={15} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="outline wide"
        style={{ marginBottom: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
        onClick={() => { setCalcShop(selectedShop || shops[0] || null); setModal('Distance Calculator'); }}
      >
        <Icon name="ruler" size={16} />
        <span>Open Distance & Route Calculator</span>
      </button>
      <form onSubmit={(e) => { e.preventDefault(); setModal(''); notify('Custom location saved'); }}>
        <label>
          Custom neighbourhood address
          <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} required />
        </label>
        <button className="outline wide">Save location</button>
      </form>
    </div>
  );
}
