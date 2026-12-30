import { useEffect, useState } from 'react';
import { apiJson } from './authClient';
import { defaultPanipatLocation, type Shop } from '../data/shopDatabase';
import type { ServiceCity } from '../data/serviceCities';

type SavedLocation = { city: ServiceCity; lat: number; lng: number; source: string };
export function useGpsLocation({ cityCode, setShops, setModal }: {
  cityCode?: string | null; setShops: (s: Shop[]) => void; setModal: (s: string) => void;
}) {
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>(defaultPanipatLocation);
  const [liveCoords, setLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState('Select your city');
  const [gpsLockTime, setGpsLockTime] = useState<string | null>(null);
  function updateLocationAndShops(coords: { lat: number; lng: number }, label?: string, _accuracy?: number, gps = false) {
    setUserLocation(coords); setLiveCoords(gps ? coords : null);
    if (label) setAddress(label);
    setGpsLockTime(new Date().toLocaleTimeString());
  }
  useEffect(() => {
    let alive = true;
    if (!cityCode) { setAddress('Select your city'); setLiveCoords(null); setShops([]); return; }
    apiJson<SavedLocation>('/api/location').then(data => {
      if (alive) updateLocationAndShops({ lat: data.lat, lng: data.lng }, data.city.name + ', ' + data.city.state, undefined, data.source === 'gps');
    }).catch(() => { if (alive) { setShops([]); setAddress('City unavailable'); } });
    return () => { alive = false; };
  }, [cityCode]);
  function requestLiveLocation() { setModal('Delivery location'); }
  return { userLocation, liveCoords, address, setAddress, gpsLockTime, gpsAccuracy: null,
    isGpsActive: !!liveCoords, isLocating: false, updateLocationAndShops, requestLiveLocation };
}
