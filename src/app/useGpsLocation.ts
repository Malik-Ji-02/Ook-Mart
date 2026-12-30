import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  defaultPanipatLocation,
  fetchPublicConfigApi,
  fetchShopsFromApi,
  type ServiceAreaConfig,
  type Shop,
} from '../data/shopDatabase';

export function useGpsLocation({
  setShops,
  setModal,
  notify,
}: {
  setShops: (shops: Shop[]) => void;
  setModal: (m: string) => void;
  notify: (msg: string) => void;
}) {
  const [serviceArea, setServiceArea] = useState<ServiceAreaConfig>({
    cityCode: 'panipat_in',
    cityName: 'Panipat',
    stateName: 'Haryana',
    centerLat: defaultPanipatLocation.lat,
    centerLng: defaultPanipatLocation.lng,
    maxRadiusKm: 25,
  });
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>(defaultPanipatLocation);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [address, setAddress] = useState('Service area centre (approximate)');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLockTime, setGpsLockTime] = useState<string | null>(null);
  const [isGpsActive, setIsGpsActive] = useState<boolean>(false);

  useEffect(() => {
    fetchPublicConfigApi().then((cfg) => {
      if (!cfg) return;
      setServiceArea(cfg);
      if (!isGpsActive) {
        setUserLocation({ lat: cfg.centerLat, lng: cfg.centerLng });
        setAddress(`${cfg.cityName}, ${cfg.stateName} (service area centre)`);
      }
    });
  }, []);

  async function updateLocationAndShops(
    coords: { lat: number; lng: number },
    label?: string,
    accuracy?: number,
    isGps: boolean = false,
  ) {
    setUserLocation(coords);
    setLiveCoords(isGps ? coords : null);
    setIsGpsActive(isGps);
    if (accuracy) setGpsAccuracy(accuracy);
    setGpsLockTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    if (label) setAddress(label);
    const dbShops = await fetchShopsFromApi(coords.lat, coords.lng);
    setShops(dbShops);
  }

  useEffect(() => {
    if ((window as any).__EXPO_COORDS__) {
      const data = (window as any).__EXPO_COORDS__;
      if (data?.coords) {
        updateLocationAndShops(data.coords, data.address, data.coords.accuracy, true);
      }
    }

    (window as any).__ON_GPS_COORDS__ = (data: any) => {
      if (data?.coords) {
        setIsLocating(false);
        updateLocationAndShops(data.coords, data.address, data.coords.accuracy, true);
        notify(`📍 Live GPS Lock: ${data.address || 'Panipat, Haryana'}`);
      }
    };

    const handleNativeMessage = (event: any) => {
      try {
        const raw = event.data;
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (data && data.type === 'NATIVE_GPS_COORDS' && data.coords) {
          const coords = { lat: Number(data.coords.lat), lng: Number(data.coords.lng) };
          setIsLocating(false);
          updateLocationAndShops(
            coords,
            data.address || `Live GPS (${coords.lat.toFixed(4)}°, ${coords.lng.toFixed(4)}°)`,
            data.coords.accuracy,
            true,
          );
          notify(`📍 Live GPS connected: ${data.address || 'Panipat, Haryana'}`);
        }
      } catch {}
    };

    window.addEventListener('message', handleNativeMessage);
    document.addEventListener('message' as any, handleNativeMessage);

    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'PING_NATIVE' }));
    }

    return () => {
      window.removeEventListener('message', handleNativeMessage);
      document.removeEventListener('message' as any, handleNativeMessage);
    };
  }, []);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          await updateLocationAndShops(coords, `Live GPS (${coords.lat.toFixed(4)}°, ${coords.lng.toFixed(4)}°)`, pos.coords.accuracy, true);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 6000 },
      );
    }
  }, []);

  async function requestLiveLocation() {
    setIsLocating(true);
    notify('📍 Requesting live GPS location in Panipat...');

    if (Capacitor.isNativePlatform()) {
      try {
        const perm = await Geolocation.requestPermissions();
        if (perm.location === 'granted' || perm.coarseLocation === 'granted') {
          const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setIsLocating(false);
          await updateLocationAndShops(
            coords,
            `Live GPS (${coords.lat.toFixed(4)}°, ${coords.lng.toFixed(4)}°)`,
            pos.coords.accuracy,
            true,
          );
          notify('📍 Live GPS position acquired!');
          return;
        }
      } catch (err) {
        console.warn('Capacitor geolocation request failed:', err);
      }
    }

    if ((window as any).ReactNativeWebView) {
      (window as any).ReactNativeWebView.postMessage(JSON.stringify({ type: 'REQUEST_LIVE_LOCATION' }));
      setTimeout(() => setIsLocating(false), 3500);
      return;
    }

    if (navigator.geolocation) {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!window.isSecureContext && !isLocal) {
        setIsLocating(false);
        setModal('Location Permission');
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          setIsLocating(false);
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          let resolvedLabel = `Live GPS (${coords.lat.toFixed(4)}°, ${coords.lng.toFixed(4)}°)`;
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.lat}&lon=${coords.lng}`,
              { signal: AbortSignal.timeout(3000) },
            );
            if (res.ok) {
              const data = await res.json();
              const sub = data.address?.suburb || data.address?.neighbourhood || data.address?.road || 'Live Location';
              const city = data.address?.city || data.address?.town || data.address?.county || 'Panipat';
              resolvedLabel = `${sub}, ${city}`;
            }
          } catch {}
          await updateLocationAndShops(coords, resolvedLabel, pos.coords.accuracy, true);
          notify(`📍 Live location detected: ${resolvedLabel}`);
        },
        (err) => {
          setIsLocating(false);
          console.warn('Geolocation denied or unavailable:', err);
          const fallbackLabel = `${serviceArea.cityName}, ${serviceArea.stateName}`;
          notify(`GPS permission not available. Switched to ${fallbackLabel}`);
          updateLocationAndShops({ lat: serviceArea.centerLat, lng: serviceArea.centerLng }, fallbackLabel, 15, false);
          setModal('Delivery location');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    } else {
      setIsLocating(false);
      const fallbackLabel = `${serviceArea.cityName}, ${serviceArea.stateName}`;
      notify(`Geolocation not supported. Using ${fallbackLabel}`);
      updateLocationAndShops({ lat: serviceArea.centerLat, lng: serviceArea.centerLng }, fallbackLabel, 15, false);
      setModal('Delivery location');
    }
  }

  return {
    serviceArea,
    userLocation,
    liveCoords,
    isLocating,
    address,
    setAddress,
    gpsAccuracy,
    gpsLockTime,
    isGpsActive,
    updateLocationAndShops,
    requestLiveLocation,
  };
}
