import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RouteBottomSheet } from '../components/RouteBottomSheet';
import { renderLeafletRoutes } from '../components/renderLeafletRoutes';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_URL } from '../../../shared/mapTileConfig';
import { RoleMapView } from '../../../shared/RoleMapView';
import { DeliveryRouteItem, panipatDeliveries } from '../data/mockDeliveries';

interface DriverRoutePageProps {
  riderName?: string;
  riderCoords?: { lat: number; lng: number };
  activeDeliveryId: string | null;
  setActiveDeliveryId: (id: string | null) => void;
  pickedUpDeliveries: string[];
  setPickedUpDeliveries: React.Dispatch<React.SetStateAction<string[]>>;
  completedDeliveries: string[];
  setCompletedDeliveries: React.Dispatch<React.SetStateAction<string[]>>;
  notify: (msg: string) => void;
  go: (page: string) => void;
}

export function DriverRoutePage({
  riderName = 'Vikas Kumar',
  riderCoords = { lat: 29.3955, lng: 76.9685 },
  activeDeliveryId,
  setActiveDeliveryId,
  pickedUpDeliveries,
  setPickedUpDeliveries,
  completedDeliveries,
  setCompletedDeliveries,
  notify,
  go,
}: DriverRoutePageProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylinesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [filterMode, setFilterMode] = useState<'all' | 'high' | 'active'>('all');
  const [selectedInspectId, setSelectedInspectId] = useState<string>(activeDeliveryId || '1042');
  const [trafficEnabled, setTrafficEnabled] = useState<boolean>(true);
  const [audioNavEnabled, setAudioNavEnabled] = useState<boolean>(true);
  const [sheetCollapsed, setSheetCollapsed] = useState<boolean>(false);
  const [showServerMap, setShowServerMap] = useState<boolean>(false);

  const inspectedDelivery = panipatDeliveries.find((d) => d.id === selectedInspectId) || panipatDeliveries[0];
  const activeDelivery = panipatDeliveries.find((d) => d.id === activeDeliveryId);

  const syncMapLayers = () => {
    if (!polylinesLayerRef.current || !markersLayerRef.current) return;
    renderLeafletRoutes({
      polyGroup: polylinesLayerRef.current,
      markGroup: markersLayerRef.current,
      riderName,
      riderCoords,
      filterMode,
      activeDeliveryId,
      selectedInspectId,
      completedDeliveries,
      setSelectedInspectId,
      notify,
    });
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [riderCoords.lat, riderCoords.lng],
      zoom: 13.5,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer(MAP_TILE_URL, {
      maxZoom: 19,
      subdomains: 'abcd',
      attribution: MAP_TILE_ATTRIBUTION,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    const polylinesLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    polylinesLayerRef.current = polylinesLayer;
    markersLayerRef.current = markersLayer;

    syncMapLayers();

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !polylinesLayerRef.current || !markersLayerRef.current) return;
    syncMapLayers();
  }, [activeDeliveryId, selectedInspectId, filterMode, completedDeliveries]);

  function handleClaimRoute(delivery: DeliveryRouteItem) {
    setActiveDeliveryId(delivery.id);
    setSelectedInspectId(delivery.id);
    notify(`🟢 Route Locked! Following Main Green Route for ${delivery.orderNumber} (+₹${delivery.payout})`);

    if (mapInstanceRef.current) {
      const bounds = L.latLngBounds(delivery.routeCoords);
      mapInstanceRef.current.fitBounds(bounds, { padding: [70, 70], maxZoom: 15 });
    }
  }

  function handleRecenterRider() {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([riderCoords.lat, riderCoords.lng], 14.5, { duration: 1.2 });
      notify('📍 Centered on your live Panipat GPS position');
    }
  }

  function handleFitAllRoutes() {
    if (mapInstanceRef.current) {
      const allPoints = panipatDeliveries.flatMap((d) => d.routeCoords);
      allPoints.push([riderCoords.lat, riderCoords.lng]);
      mapInstanceRef.current.fitBounds(L.latLngBounds(allPoints), { padding: [50, 50] });
    }
  }

  const isPickedUp = activeDelivery ? pickedUpDeliveries.includes(activeDelivery.id) : false;
  const isDelivered = activeDelivery ? completedDeliveries.includes(activeDelivery.id) : false;

  return (
    <div className="delivery-map-page-wrapper">
      <header className="map-hud-topbar">
        <div className="hud-top-row">
          <button className="hud-back-btn" onClick={() => go('Discover')} title="Back to Fleet Dispatch">
            ← Fleet
          </button>

          <div className="hud-status-chip">
            <span className={`live-pulse-dot ${activeDelivery ? 'active' : ''}`} />
            <span>
              {activeDelivery
                ? `Main Route: ${activeDelivery.orderNumber} (Green)`
                : `4 Available Routes (Blue)`}
            </span>
          </div>

          <div className="hud-controls-group">
            <button
              type="button"
              className={`hud-icon-btn ${showServerMap ? 'active' : ''}`}
              title="Toggle server role map"
              onClick={() => setShowServerMap((v) => !v)}
            >
              🗺️
            </button>
            <button
              className={`hud-icon-btn ${audioNavEnabled ? 'active' : ''}`}
              title="Voice navigation chime"
              onClick={() => {
                setAudioNavEnabled(!audioNavEnabled);
                notify(audioNavEnabled ? 'Audio alerts muted' : '🔊 Voice prompts enabled');
              }}
            >
              {audioNavEnabled ? '🔊' : '🔇'}
            </button>
            <button
              className={`hud-icon-btn ${trafficEnabled ? 'active' : ''}`}
              title="Toggle Panipat traffic overlay"
              onClick={() => {
                setTrafficEnabled(!trafficEnabled);
                notify(trafficEnabled ? 'Live traffic hidden' : '🚦 Live Panipat traffic active');
              }}
            >
              🚦
            </button>
          </div>
        </div>

        {activeDelivery && !isDelivered ? (
          <div className="hud-turn-banner">
            <div className="turn-arrow-badge">
              {!isPickedUp ? '↰' : '↱'}
            </div>
            <div className="turn-directions-copy">
              <strong>
                {!isPickedUp
                  ? `In 250m turn left towards ${activeDelivery.shopName}`
                  : `In 400m turn right towards ${activeDelivery.customerName}'s doorstep`}
              </strong>
              <small>
                {!isPickedUp
                  ? `Step 1: Pick up ${activeDelivery.orderNumber} · 0.8 km remaining`
                  : `Step 2: Drop off at ${activeDelivery.customerAddress} · 1.8 km`}
              </small>
            </div>
            <div className="turn-eta-pill">
              <b>{activeDelivery.etaMins}m</b>
              <small>{activeDelivery.distanceKm} km</small>
            </div>
          </div>
        ) : (
          <div className="hud-instruction-banner">
            <span className="hud-spark-icon">🗺️</span>
            <div>
              <strong>All Available Deliveries Marked in Blue</strong>
              <small>Tap any route line or choose an order below to lock your Main Route (turns Green)</small>
            </div>
          </div>
        )}

        <div className="map-route-filter-bar">
          <button
            className={`filter-chip ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All Routes (4)
          </button>
          <button
            className={`filter-chip ${filterMode === 'high' ? 'active' : ''}`}
            onClick={() => setFilterMode('high')}
          >
            High Payout (₹60+)
          </button>
          {activeDelivery && (
            <button
              className={`filter-chip green-active ${filterMode === 'active' ? 'active' : ''}`}
              onClick={() => setFilterMode('active')}
            >
              🟢 Main Route Only
            </button>
          )}
        </div>
      </header>

      {showServerMap ? (
        <div style={{ padding: '72px 14px 16px' }}>
          <RoleMapView lat={riderCoords.lat} lng={riderCoords.lng} height={360} />
        </div>
      ) : (
        <div className="delivery-map-canvas" ref={mapContainerRef} />
      )}

      <div className="map-floating-fab-stack">
        <button className="map-fab-btn recenter" onClick={handleRecenterRider} title="My Location">
          📍
        </button>
        <button className="map-fab-btn fit-all" onClick={handleFitAllRoutes} title="Show All 4 Routes">
          🗺️
        </button>
        {activeDelivery && (
          <a
            className="map-fab-btn gmaps"
            href={`https://www.google.com/maps/dir/?api=1&origin=${riderCoords.lat},${riderCoords.lng}&destination=${
              !isPickedUp ? activeDelivery.shopCoords.join(',') : activeDelivery.customerCoords.join(',')
            }`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in Google Maps Navigation"
          >
            🧭
          </a>
        )}
      </div>

      <RouteBottomSheet
        sheetCollapsed={sheetCollapsed}
        setSheetCollapsed={setSheetCollapsed}
        activeDeliveryId={activeDeliveryId}
        setActiveDeliveryId={setActiveDeliveryId}
        selectedInspectId={selectedInspectId}
        setSelectedInspectId={setSelectedInspectId}
        inspectedDelivery={inspectedDelivery}
        isPickedUp={isPickedUp}
        isDelivered={isDelivered}
        setPickedUpDeliveries={setPickedUpDeliveries}
        setCompletedDeliveries={setCompletedDeliveries}
        onPanToShop={(coords) => {
          if (mapInstanceRef.current) mapInstanceRef.current.panTo(coords);
        }}
        onClaimRoute={handleClaimRoute}
        notify={notify}
      />
    </div>
  );
}
