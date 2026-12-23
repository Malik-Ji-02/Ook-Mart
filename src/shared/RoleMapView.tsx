import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getAccessToken } from '../app/authClient';
import { fetchRoleMapDataApi, type RoleMapDataDto } from '../data/intelligenceApi';
import { useI18n } from '../i18n/I18nContext';
import { MAP_TILE_ATTRIBUTION, MAP_TILE_URL } from './mapTileConfig';

interface Props {
  realtimeTick?: number;
  height?: number;
  lat?: number;
  lng?: number;
}

const KIND_STYLE: Record<string, { bg: string; emoji: string }> = {
  retail_shop: { bg: '#1c4a2e', emoji: '🏪' },
  wholesale_shop: { bg: '#1d4ed8', emoji: '📦' },
  drop_point: { bg: '#b42318', emoji: '📍' },
  live_driver: { bg: '#059669', emoji: '🛵' },
};

export function RoleMapView({ realtimeTick = 0, height = 250, lat, lng }: Props) {
  const { t } = useI18n();
  const [data, setData] = useState<RoleMapDataDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!getAccessToken()) return;
    fetchRoleMapDataApi(lat, lng)
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load map data.'));
  }, [realtimeTick, lat, lng]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat ?? 29.3885, lng ?? 76.9652],
      zoom: 13.5,
      zoomControl: true,
      attributionControl: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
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
    if (!map || !layer || !data) return;

    layer.clearLayers();
    const pts: L.LatLngExpression[] = [];

    for (const poly of data.polylines) {
      if (poly.points.length < 2) continue;
      L.polyline(
        poly.points.map((p) => [p.lat, p.lng] as L.LatLngExpression),
        { color: '#059669', weight: 4, opacity: 0.85 },
      ).addTo(layer);
    }

    for (const m of data.markers) {
      if (m.lat === null || m.lng === null) continue;
      pts.push([m.lat, m.lng]);
      const st = KIND_STYLE[m.kind] || KIND_STYLE.retail_shop;
      const icon = L.divIcon({
        className: 'role-map-marker',
        html: `<div style="background:${st.bg};color:#fff;padding:3px 7px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;border:1.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.22);">${st.emoji} ${m.title.slice(0, 18)}</div>`,
        iconSize: [110, 24],
        iconAnchor: [55, 12],
      });
      L.marker([m.lat, m.lng], { icon }).bindPopup(`<strong>${m.title}</strong><br/>${m.subtitle}`).addTo(layer);
    }

    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 15, animate: false });
    } else {
      map.setView([data.center.lat, data.center.lng], 13.5, { animate: false });
    }
  }, [data]);

  const driverSummaries = data?.markers.filter((m) => m.kind === 'driver_summary') ?? [];

  return (
    <div
      data-testid="role-map-view"
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <strong style={{ fontSize: '14px', color: '#174026' }}>{t('map.sharedTitle')}</strong>
          {data && <div style={{ fontSize: '11px', color: '#61745c' }}>{data.privacyNote}</div>}
        </div>
        <span style={{ fontSize: '10.5px', color: '#6c7c66' }}>{MAP_TILE_ATTRIBUTION}</span>
      </div>

      {error && <div style={{ fontSize: '12px', color: '#9c2d21' }}>{error}</div>}

      <div
        ref={containerRef}
        style={{
          height: `${height}px`,
          width: '100%',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid #d1dec4',
          background: '#edf3e7',
        }}
      />

      {driverSummaries.length > 0 && (
        <div style={{ fontSize: '11.5px', color: '#394f35', background: '#f7faf3', padding: '8px 10px', borderRadius: '8px' }}>
          <strong>Fleet Directory ({driverSummaries.length} drivers · Live GPS omitted):</strong>{' '}
          {driverSummaries.map((d) => `${d.title} (${d.subtitle})`).join(' · ')}
        </div>
      )}
    </div>
  );
}
