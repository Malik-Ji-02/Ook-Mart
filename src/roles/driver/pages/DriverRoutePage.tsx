import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAppContext } from '../../../app/AppContext';
import { fetchDriverDispatchApi, pickupDriverJobApi } from '../../../data/deliveryApi';
import { useLiveResource } from '../../../shared/useLiveResource';
import { RouteBottomSheet } from '../components/RouteBottomSheet';
import { renderLeafletRoutes } from '../components/renderLeafletRoutes';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_URL } from '../../../shared/mapTileConfig';
import { RoleMapView } from '../../../shared/RoleMapView';
import { DeliveryRouteItem, mapDriverJobsToRoutes } from '../data/mockDeliveries';

interface DriverRoutePageProps {
  riderName: string;
  riderCoords?: { lat: number; lng: number } | null;
  activeDeliveryId: string | null;
  setActiveDeliveryId: (id: string | null) => void;
  notify: (msg: string) => void;
  go: (page: string) => void;
}

export function DriverRoutePage({
  riderName,
  riderCoords,
  activeDeliveryId,
  setActiveDeliveryId,
  notify,
  go,
}: DriverRoutePageProps) {
  const { isAuthenticated } = useAppContext();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const polylinesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [filterMode, setFilterMode] = useState<'all' | 'high' | 'active'>('all');
  const [selectedInspectId, setSelectedInspectId] = useState<string>(activeDeliveryId || '');
  const [sheetCollapsed, setSheetCollapsed] = useState<boolean>(false);
  const [showServerMap, setShowServerMap] = useState<boolean>(false);
  const [deliveries, setDeliveries] = useState<DeliveryRouteItem[]>([]);
  const [feedError, setFeedError] = useState('');
  const riderLat = riderCoords?.lat;
  const riderLng = riderCoords?.lng;
  const loadDeliveries = useCallback(async () => {
    if (!isAuthenticated) {
      setDeliveries([]);
      setActiveDeliveryId(null);
      setFeedError('');
      return;
    }
    try {
      const feed = await fetchDriverDispatchApi();
      const liveJobs = mapDriverJobsToRoutes(
        feed.activeJobs,
        riderLat === undefined || riderLng === undefined ? undefined : { lat: riderLat, lng: riderLng },
      );
      setDeliveries(liveJobs);
      setFeedError('');
      const assigned = liveJobs.find((job) => job.delivState === 'assigned' || job.delivState === 'picked_up');
      setActiveDeliveryId(assigned?.id ?? null);
    } catch (err) {
      setDeliveries([]);
      setActiveDeliveryId(null);
      setFeedError(err instanceof Error ? err.message : 'Dispatch data is temporarily unavailable.');
    }
  }, [isAuthenticated, riderLat, riderLng, setActiveDeliveryId]);

  useLiveResource(loadDeliveries, [riderLat, riderLng]);

  useEffect(() => {
    if (!deliveries.some((d) => d.id === selectedInspectId)) {
      setSelectedInspectId(activeDeliveryId && deliveries.some((d) => d.id === activeDeliveryId)
        ? activeDeliveryId
        : deliveries[0]?.id || '');
    }
  }, [activeDeliveryId, deliveries, selectedInspectId]);

  const inspectedDelivery = deliveries.find((d) => d.id === selectedInspectId);
  const activeDelivery = deliveries.find((d) => d.id === activeDeliveryId);

  const syncMapLayers = () => {
    if (!polylinesLayerRef.current || !markersLayerRef.current) return;
    if (!riderCoords && deliveries.length === 0) return;
    renderLeafletRoutes({
      polyGroup: polylinesLayerRef.current,
      markGroup: markersLayerRef.current,
      riderName,
      riderCoords,
      deliveries,
      filterMode,
      activeDeliveryId,
      selectedInspectId,
      setSelectedInspectId,
      notify,
    });
  };

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (!riderCoords && deliveries.length === 0) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: riderCoords ? [riderCoords.lat, riderCoords.lng] : deliveries[0].shopCoords,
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
  }, [deliveries.length, riderLat, riderLng]);

  useEffect(() => {
    if (!mapInstanceRef.current || !polylinesLayerRef.current || !markersLayerRef.current) return;
    syncMapLayers();
  }, [activeDeliveryId, selectedInspectId, filterMode, deliveries, riderLat, riderLng]);

  function handleClaimRoute(delivery: DeliveryRouteItem) {
    setSelectedInspectId(delivery.id);
    notify(`Showing assigned route ${delivery.orderNumber}.`);

    if (mapInstanceRef.current) {
      const bounds = L.latLngBounds(delivery.routeCoords);
      mapInstanceRef.current.fitBounds(bounds, { padding: [70, 70], maxZoom: 15 });
    }
  }

  function handleRecenterRider() {
    if (!riderCoords) {
      notify('Your live location is not available yet.');
      return;
    }
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([riderCoords.lat, riderCoords.lng], 14.5, { duration: 1.2 });
      notify('📍 Centered on your live location.');
    }
  }

  function handleFitAllRoutes() {
    if (mapInstanceRef.current) {
      const allPoints = deliveries.flatMap((d) => d.routeCoords);
      if (riderCoords) allPoints.push([riderCoords.lat, riderCoords.lng]);
      if (allPoints.length === 0) return;
      mapInstanceRef.current.fitBounds(L.latLngBounds(allPoints), { padding: [50, 50] });
    }
  }

  const isPickedUp = activeDelivery?.delivState === 'picked_up';
  const isDelivered = activeDelivery?.delivState === 'delivered';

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
                : `${deliveries.length} Assigned Route${deliveries.length === 1 ? '' : 's'}`}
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
                  ? `Go to pickup: ${activeDelivery.shopName}`
                  : 'Go to the customer drop-off point'}
              </strong>
              <small>
                {!isPickedUp
                  ? `Pickup address: ${activeDelivery.shopAddress}`
                  : `Drop-off address: ${activeDelivery.customerAddress}`}
              </small>
            </div>
            <div className="turn-eta-pill">
              <b>{activeDelivery.etaMins > 0 ? `${activeDelivery.etaMins}m` : '—'}</b>
              <small>{activeDelivery.distanceKm.toFixed(1)} km estimate</small>
            </div>
          </div>
        ) : (
          <div className="hud-instruction-banner">
            <span className="hud-spark-icon">🗺️</span>
            <div>
              <strong>{deliveries.length ? 'Your assigned deliveries' : 'No assigned deliveries'}</strong>
              <small>{deliveries.length ? 'Routes are refreshed from dispatch updates.' : feedError || 'Accepted delivery jobs will appear here.'}</small>
            </div>
          </div>
        )}

        <div className="map-route-filter-bar">
          <button
            className={`filter-chip ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All Routes ({deliveries.length})
          </button>
          <button
            className={`filter-chip ${filterMode === 'high' ? 'active' : ''}`}
            onClick={() => setFilterMode('high')}
          >
            Higher Payout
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
          <RoleMapView lat={riderCoords?.lat} lng={riderCoords?.lng} height={360} />
        </div>
      ) : (
        <div className="delivery-map-canvas" ref={mapContainerRef} />
      )}

      <div className="map-floating-fab-stack">
        <button className="map-fab-btn recenter" onClick={handleRecenterRider} title="My Location">
          📍
        </button>
        <button className="map-fab-btn fit-all" onClick={handleFitAllRoutes} title="Show All Assigned Routes">
          🗺️
        </button>
        {activeDelivery && riderCoords && (
          <a
            className="map-fab-btn gmaps"
            href={`https://www.google.com/maps/dir/?api=1&origin=${riderCoords.lat},${riderCoords.lng}&destination=${(!isPickedUp ? activeDelivery.shopCoords : activeDelivery.customerCoords).join(',')}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in Google Maps Navigation"
          >
            🧭
          </a>
        )}
      </div>

      {inspectedDelivery && (
      <RouteBottomSheet
        sheetCollapsed={sheetCollapsed}
        setSheetCollapsed={setSheetCollapsed}
        activeDeliveryId={activeDeliveryId}
        selectedInspectId={selectedInspectId}
        setSelectedInspectId={setSelectedInspectId}
        inspectedDelivery={inspectedDelivery}
        deliveries={deliveries}
        isPickedUp={isPickedUp}
        isDelivered={isDelivered}
        onPickup={(id) => {
          pickupDriverJobApi(id)
            .then(() => loadDeliveries())
            .catch((err) => notify(err instanceof Error ? err.message : 'Unable to confirm pickup.'));
        }}
        onComplete={() => go('Discover')}
        onPanToShop={(coords) => {
          if (mapInstanceRef.current) mapInstanceRef.current.panTo(coords);
        }}
        onClaimRoute={handleClaimRoute}
      />
      )}
    </div>
  );
}
