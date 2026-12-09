import { useEffect, useState } from 'react';
import { sendDriverLocationPingApi } from '../../data/deliveryApi';
import { acquireForegroundWakeLock, releaseForegroundWakeLock } from '../../shared/wakeLock';

function readPingIntervalMs(): number {
  const raw = Number(import.meta.env.VITE_DRIVER_PING_INTERVAL_MS);
  if (Number.isFinite(raw) && raw >= 5000 && raw <= 10000) return Math.round(raw);
  return 7000;
}

/**
 * Sends foreground location pings every 5–10s and holds a screen wake lock ONLY
 * while the driver has an active assigned/picked_up delivery job. Background tracking is disabled in v1.
 */
export function useDriverForegroundTracking(
  activeJobId: string | null,
  fallbackCoords: { lat: number; lng: number },
  enabled: boolean,
) {
  const [wakeLocked, setWakeLocked] = useState(false);
  const [lastPingUtc, setLastPingUtc] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !activeJobId) {
      setWakeLocked(false);
      void releaseForegroundWakeLock();
      return;
    }

    let cancelled = false;
    let latestLat = fallbackCoords.lat;
    let latestLng = fallbackCoords.lng;
    let watchId: number | null = null;

    void acquireForegroundWakeLock().then((ok) => {
      if (!cancelled) setWakeLocked(ok);
    });

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            latestLat = pos.coords.latitude;
            latestLng = pos.coords.longitude;
          },
          () => {
            // Keep sending last known foreground coordinate fallback if GPS denied
          },
          { enableHighAccuracy: true, maximumAge: 5000, timeout: 5000 },
        );
      } catch {
        // Ignore browser without geolocation watch
      }
    }

    const pushPing = async () => {
      if (cancelled) return;
      try {
        const res = await sendDriverLocationPingApi(activeJobId, latestLat, latestLng);
        if (!cancelled) setLastPingUtc(res.pingUtc);
      } catch {
        // Non-fatal network/state hiccup; retried on next foreground tick
      }
    };

    void pushPing();
    const interval = window.setInterval(() => {
      void pushPing();
    }, readPingIntervalMs());

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation?.clearWatch) {
        navigator.geolocation.clearWatch(watchId);
      }
      void releaseForegroundWakeLock();
      setWakeLocked(false);
    };
  }, [activeJobId, enabled, fallbackCoords.lat, fallbackCoords.lng]);

  return { wakeLocked, lastPingUtc };
}
