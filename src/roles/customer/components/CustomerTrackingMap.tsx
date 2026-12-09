import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CustomerDeliveryTrackingDto } from '../../../data/deliveryApi';
import { useI18n } from '../../../i18n/I18nContext';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_URL } from '../../../shared/mapTileConfig';

interface Props {
  tracking: CustomerDeliveryTrackingDto;
}

export function CustomerTrackingMap({ tracking }: Props) {
  const { t, formatIstDate } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [tracking.shopLat, tracking.shopLng],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });
    L.tileLayer(MAP_TILE_URL, { maxZoom: 19, subdomains: 'abcd' }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const pts: L.LatLngExpression[] = [
      [tracking.shopLat, tracking.shopLng],
      [tracking.dropLat, tracking.dropLng],
    ];

    const shopIcon = L.divIcon({
      className: 'cust-track-icon',
      html: '<div style="background:#1c4a2e;color:#fff;padding:3px 7px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2);">🏪 Shop</div>',
      iconSize: [70, 24],
      iconAnchor: [35, 12],
    });
    L.marker([tracking.shopLat, tracking.shopLng], { icon: shopIcon }).addTo(layer);

    const dropIcon = L.divIcon({
      className: 'cust-track-icon',
      html: '<div style="background:#b42318;color:#fff;padding:3px 7px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2);">📍 Drop</div>',
      iconSize: [68, 24],
      iconAnchor: [34, 12],
    });
    L.marker([tracking.dropLat, tracking.dropLng], { icon: dropIcon }).addTo(layer);

    if (tracking.liveLocation) {
      const { latestLat, latestLng, trail } = tracking.liveLocation;
      pts.push([latestLat, latestLng]);

      if (trail.length >= 2) {
        L.polyline(
          trail.map((p) => [p.lat, p.lng] as L.LatLngExpression),
          { color: '#059669', weight: 4, opacity: 0.85, dashArray: '5, 6' },
        ).addTo(layer);
      }

      const driverIcon = L.divIcon({
        className: 'cust-track-driver-icon',
        html: '<div data-testid="customer-map-driver-pin" style="background:#059669;color:#fff;padding:4px 8px;border-radius:999px;font-size:12px;font-weight:800;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.25);">🛵 Rider</div>',
        iconSize: [76, 28],
        iconAnchor: [38, 14],
      });
      L.marker([latestLat, latestLng], { icon: driverIcon, zIndexOffset: 900 }).addTo(layer);
    }

    map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 15 });
  }, [tracking]);

  return (
    <div style={{ marginTop: '10px' }} data-testid="customer-tracking-map">
      <div
        ref={containerRef}
        style={{
          height: '210px',
          width: '100%',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid #c9dec1',
          background: '#e9efe3',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '5px', fontSize: '10.5px', color: '#5b6f58', gap: '8px', flexWrap: 'wrap' }}>
        <span data-testid="customer-driver-marker-coords">
          {tracking.liveLocation
            ? t('tracking.liveDriverCoords', {
                lat: tracking.liveLocation.latestLat.toFixed(4),
                lng: tracking.liveLocation.latestLng.toFixed(4),
                time: formatIstDate(tracking.liveLocation.lastPingUtc),
              })
            : t('tracking.waitingForDriverPing')}
        </span>
        <span style={{ opacity: 0.8 }}>{MAP_TILE_ATTRIBUTION}</span>
      </div>
    </div>
  );
}
