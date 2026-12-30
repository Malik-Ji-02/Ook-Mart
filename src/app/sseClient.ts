import { getAccessToken } from './authClient';

export interface SseHandlers {
  onShopStatus?: (payload: { shopId: string; isOpen: boolean; isDelivNow: boolean; minDelivFeePaise?: number; minOrderPaise?: number }) => void;
  onInventoryUpdated?: (payload: { shopId: string; invItemId: string; stockQty: number; availableQty: number; sellPaise: number; mrpPaise: number; isActive: boolean }) => void;
  onTierUpdated?: (payload: { shopId: string; custUserId: string; tierCode: string; isManualOvrd: boolean; ovrdReason?: string | null }) => void;
  onBillEvent?: (eventName: 'bill:submitted' | 'bill:updated' | 'bill:payment_pending' | 'bill:paid', payload: { billId?: string; shopId?: string; custUserId?: string; billState?: string }) => void;
  onDeliveryEvent?: (eventName: 'delivery:offer' | 'delivery:updated' | 'delivery:failed' | 'delivery:location', payload: { jobId?: string; billId?: string; shopId?: string; driverUserId?: string; state?: string; latestLat?: number; latestLng?: number }) => void;
  onWholesaleUpdated?: (payload: { orderId?: string; wsState?: string }) => void;
  onAnyUpdate?: (eventName: string, payload: unknown) => void;
  onPollTick?: () => void;
  onBannerChanged?: () => void;
}

/**
 * Subscribe to /api/events/stream with fetch Authorization header (never token-in-URL),
 * falling back gracefully to a 30s polling interval when unauthenticated or disconnected.
 */
export function subscribeRealtimeEvents(handlers: SseHandlers): () => void {
  let stopped = false;
  let controller: AbortController | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const pollInterval = setInterval(() => {
    if (!stopped) handlers.onPollTick?.();
  }, 30_000);

  const connect = async () => {
    if (stopped) return;
    const token = getAccessToken();
    if (!token) return;

    controller = new AbortController();
    try {
      const res = await fetch('/api/events/stream', {
        headers: { Authorization: `Bearer ${token}` },
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        if (!stopped) retryTimer = setTimeout(connect, 10_000);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let splitIdx = buffer.indexOf('\n\n');
        while (splitIdx !== -1) {
          const frame = buffer.slice(0, splitIdx);
          buffer = buffer.slice(splitIdx + 2);
          splitIdx = buffer.indexOf('\n\n');

          let eventName = '';
          const dataLines: string[] = [];
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (!eventName || dataLines.length === 0) continue;
          try {
            const payload = JSON.parse(dataLines.join('\n'));
            if (eventName === 'shop.status') handlers.onShopStatus?.(payload);
            else if (eventName === 'inventory.updated' || eventName === 'inv:updated') handlers.onInventoryUpdated?.(payload);
            else if (eventName === 'tier.updated') handlers.onTierUpdated?.(payload);
            else if (
              eventName === 'bill:submitted' ||
              eventName === 'bill:updated' ||
              eventName === 'bill:payment_pending' ||
              eventName === 'bill:paid'
            ) {
              handlers.onBillEvent?.(eventName, payload);
            } else if (
              eventName === 'delivery:offer' ||
              eventName === 'delivery:updated' ||
              eventName === 'delivery:failed' ||
              eventName === 'delivery:location'
            ) {
              handlers.onDeliveryEvent?.(eventName, payload);
            } else if (eventName === 'wholesale:updated') {
              handlers.onWholesaleUpdated?.(payload);
            } else if (eventName === 'banner:changed') {
              handlers.onBannerChanged?.();
            } else if (
              eventName === 'application.updated' ||
              eventName === 'driver.status' ||
              eventName === 'services.updated' ||
              eventName === 'service_request.updated' ||
              eventName === 'ticket.updated' ||
              eventName === 'catalog.updated' ||
              eventName === 'config.updated'
            ) {
              handlers.onAnyUpdate?.(eventName, payload);
            }
          } catch {
            // ignore malformed event payload
          }
        }
      }
    } catch {
      // aborted or disconnected
    }

    if (!stopped) {
      retryTimer = setTimeout(connect, 10_000);
    }
  };

  void connect();

  return () => {
    stopped = true;
    clearInterval(pollInterval);
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
  };
}
