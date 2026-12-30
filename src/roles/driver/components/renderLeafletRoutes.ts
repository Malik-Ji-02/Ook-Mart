import L from 'leaflet';
import type { DeliveryRouteItem } from '../data/mockDeliveries';

interface RenderRoutesParams {
  polyGroup: L.LayerGroup;
  markGroup: L.LayerGroup;
  riderName: string;
  riderCoords?: { lat: number; lng: number } | null;
  deliveries: DeliveryRouteItem[];
  filterMode: 'all' | 'high' | 'active';
  activeDeliveryId: string | null;
  selectedInspectId: string;
  setSelectedInspectId: (id: string) => void;
  notify: (msg: string) => void;
}

export function renderLeafletRoutes({
  polyGroup,
  markGroup,
  riderName,
  riderCoords,
  deliveries,
  filterMode,
  activeDeliveryId,
  selectedInspectId,
  setSelectedInspectId,
  notify,
}: RenderRoutesParams) {
  polyGroup.clearLayers();
  markGroup.clearLayers();

  // 1. Add Rider Marker (Pulsing 2-wheeler)
  if (riderCoords) {
    const riderDiv = L.divIcon({
      className: 'rider-custom-icon',
      html: `
        <div class="rider-marker-wrapper">
          <div class="rider-pulse-ring"></div>
          <div class="rider-vehicle-bubble">🛵</div>
        <div class="rider-name-tag">You (${escapeHtml(riderName.split(' ')[0])})</div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
    L.marker([riderCoords.lat, riderCoords.lng], { icon: riderDiv, zIndexOffset: 1000 }).addTo(markGroup);
  }

  const displayDeliveries = deliveries.filter((d) => {
    if (filterMode === 'active') return d.id === activeDeliveryId;
    if (filterMode === 'high') return d.payout >= 60;
    return true;
  });

  displayDeliveries.forEach((d: DeliveryRouteItem) => {
    const isMainActive = d.id === activeDeliveryId;
    const isInspected = d.id === selectedInspectId;

    if (isMainActive) {
      L.polyline(d.routeCoords, {
        color: '#10b981',
        weight: 12,
        opacity: 0.38,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(polyGroup);

      const mainLine = L.polyline(d.routeCoords, {
        color: '#059669',
        weight: 6.5,
        opacity: 1.0,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(polyGroup);

      mainLine.on('click', () => {
        setSelectedInspectId(d.id);
      });
    } else {
      const availableLine = L.polyline(d.routeCoords, {
        color: isInspected ? '#1d4ed8' : '#2563eb',
        weight: isInspected ? 6.5 : activeDeliveryId ? 4 : 5.5,
        opacity: activeDeliveryId ? 0.55 : 0.9,
        dashArray: activeDeliveryId ? '6, 6' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(polyGroup);

      availableLine.on('click', () => {
        setSelectedInspectId(d.id);
        notify(`📍 Inspected ${d.orderNumber}: ${d.shopName} ➔ ${d.customerName} (+₹${d.payout})`);
      });
    }

    // 2. Add Shop Marker (Pickup Point)
    const shopDiv = L.divIcon({
      className: 'shop-custom-icon',
      html: `
        <div class="map-node-marker shop-node ${isMainActive ? 'is-green-active' : 'is-blue-avail'} ${isInspected ? 'is-inspected' : ''}">
          <div class="node-icon">🏪</div>
          <div class="node-pill">
            <b>PICKUP</b>
            <span>${escapeHtml(d.shopName.split(' ')[0])}</span>
          </div>
        </div>
      `,
      iconSize: [38, 38],
      iconAnchor: [19, 19],
    });
    const shopMarker = L.marker(d.shopCoords, { icon: shopDiv, zIndexOffset: isMainActive ? 800 : 400 }).addTo(markGroup);
    shopMarker.on('click', () => {
      setSelectedInspectId(d.id);
    });

    // 3. Add Customer Drop Marker
    const dropDiv = L.divIcon({
      className: 'drop-custom-icon',
      html: `
        <div class="map-node-marker drop-node ${isMainActive ? 'is-green-active' : 'is-blue-avail'} ${isInspected ? 'is-inspected' : ''}">
          <div class="node-icon">📍</div>
          <div class="node-payout-badge">+₹${d.payout}</div>
          <div class="node-drop-name">${escapeHtml(d.customerName.split(' ')[0])}</div>
        </div>
      `,
      iconSize: [40, 48],
      iconAnchor: [20, 42],
    });
    const dropMarker = L.marker(d.customerCoords, { icon: dropDiv, zIndexOffset: isMainActive ? 900 : 500 }).addTo(markGroup);
    dropMarker.on('click', () => {
      setSelectedInspectId(d.id);
    });
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] || char);
}
