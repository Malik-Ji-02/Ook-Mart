import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  lat: number;
  lng: number;
  remainingEdits: number;
  busy?: boolean;
  onSaveLocation: (nextLat: number, nextLng: number) => Promise<void>;
}

const DEFAULT_TILE_URL = import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png';

export function MapPinPicker({ lat, lng, remainingEdits, busy, onSaveLocation }: Props) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const [draftLat, setDraftLat] = useState(lat);
  const [draftLng, setDraftLng] = useState(lng);

  useEffect(() => {
    setDraftLat(lat);
    setDraftLng(lng);
  }, [lat, lng]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { attributionControl: false }).setView([lat, lng], 15);
    L.tileLayer(DEFAULT_TILE_URL, { maxZoom: 19 }).addTo(map);
    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#1a492c',
      fillColor: '#2f6d3f',
      fillOpacity: 0.9,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      setDraftLat(nextLat);
      setDraftLng(nextLng);
      marker.setLatLng([nextLat, nextLng]);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (markerRef.current) markerRef.current.setLatLng([draftLat, draftLng]);
  }, [draftLat, draftLng]);

  return (
    <div data-testid="map-pin-picker" style={{ display: 'grid', gap: '8px' }}>
      <div
        ref={containerRef}
        style={{ height: '200px', borderRadius: '10px', border: '1px solid #cdd9bf', overflow: 'hidden' }}
      />
      <div style={{ fontSize: '10.5px', color: '#6b7a62' }}>
        Map tiles © OpenStreetMap contributors / CARTO · {t('profileEdit.locRemaining', { count: Math.max(0, remainingEdits) })}
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="number"
          step="0.0001"
          aria-label="Latitude"
          value={draftLat}
          onChange={(e) => setDraftLat(Number(e.target.value))}
          style={{ width: '130px', padding: '6px 8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <input
          type="number"
          step="0.0001"
          aria-label="Longitude"
          value={draftLng}
          onChange={(e) => setDraftLng(Number(e.target.value))}
          style={{ width: '130px', padding: '6px 8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <button
          type="button"
          className="primary"
          disabled={busy || remainingEdits <= 0}
          data-testid="save-location-pin-btn"
          onClick={() => void onSaveLocation(draftLat, draftLng)}
        >
          {t('profileEdit.savePinBtn')}
        </button>
      </div>
    </div>
  );
}
