import { MAP_TILE_ATTRIBUTION } from '../../../shared/mapTileConfig';
import type { DeliveryRouteItem } from '../data/mockDeliveries';

interface Props {
  sheetCollapsed: boolean;
  setSheetCollapsed: (v: boolean) => void;
  activeDeliveryId: string | null;
  selectedInspectId: string;
  setSelectedInspectId: (id: string) => void;
  inspectedDelivery: DeliveryRouteItem;
  deliveries: DeliveryRouteItem[];
  isPickedUp: boolean;
  isDelivered: boolean;
  onPickup: (id: string) => void;
  onComplete: () => void;
  onPanToShop: (coords: [number, number]) => void;
  onClaimRoute: (d: DeliveryRouteItem) => void;
}

export function RouteBottomSheet({
  sheetCollapsed,
  setSheetCollapsed,
  activeDeliveryId,
  selectedInspectId,
  setSelectedInspectId,
  inspectedDelivery,
  deliveries,
  isPickedUp,
  isDelivered,
  onPickup,
  onComplete,
  onPanToShop,
  onClaimRoute,
}: Props) {
  return (
    <section className={`map-bottom-sheet ${sheetCollapsed ? 'collapsed' : ''}`}>
      <div className="sheet-handle-row" onClick={() => setSheetCollapsed(!sheetCollapsed)}>
        <span className="sheet-pill-handle" />
        <span className="sheet-toggle-label">
          {sheetCollapsed ? '▲ Tap to view order details' : '▼ Drag to minimize map sheet'}
        </span>
      </div>

      {/* Horizontal Mini Route Selector Carousel */}
      <div className="routes-horizontal-scroller">
        {deliveries.map((d) => {
          const isMain = d.id === activeDeliveryId;
          const isInspected = d.id === selectedInspectId;
          return (
            <button
              key={d.id}
              type="button"
              className={`route-card-mini ${isMain ? 'active-green-card' : ''} ${isInspected ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedInspectId(d.id);
                onPanToShop(d.shopCoords);
              }}
            >
              <div className="mini-card-head">
                <span className={`route-color-indicator ${isMain ? 'green-dot' : 'blue-dot'}`} />
                <strong>{d.orderNumber}</strong>
                <span className="mini-payout">+₹{d.payout}</span>
              </div>
              <div className="mini-card-body">
                <p className="mini-shop">{d.shopName.split(' ')[0]} ➔ {d.customerName.split(' ')[0]}</p>
                <span className="mini-meta">{d.distanceKm.toFixed(1)} km · {d.etaMins > 0 ? `${d.etaMins}m` : 'ETA —'}</span>
              </div>
              {isMain && <span className="mini-active-tag">Active Route</span>}
            </button>
          );
        })}
      </div>

      {/* Detailed Inspector for the Selected / Inspected Delivery */}
      <div className="inspected-delivery-detail-card">
        <div className="detail-header-row">
          <div className="detail-title-group">
            <div className="detail-badge-line">
              <span className={`status-route-pill ${inspectedDelivery.id === activeDeliveryId ? 'main-green' : 'avail-blue'}`}>
                {inspectedDelivery.id === activeDeliveryId ? '🟢 Active Assignment' : '🔵 Assigned Delivery'}
              </span>
              <span className="detail-payment-type">{inspectedDelivery.paymentType}</span>
            </div>
            <h3>{inspectedDelivery.orderNumber} · {inspectedDelivery.itemsSummary}</h3>
          </div>
          <div className="detail-payout-box">
            <small>RIDER PAYOUT</small>
            <strong>+₹{inspectedDelivery.payout}</strong>
          </div>
        </div>

        {/* Pickup & Drop Leg Details */}
        <div className="detail-legs-timeline">
          <div className="leg-point-item pickup">
            <div className="leg-marker-icon shop">🏪</div>
            <div className="leg-text-content">
              <div className="leg-sub">PICKUP FROM STORE</div>
              <strong>{inspectedDelivery.shopName}</strong>
              <p>{inspectedDelivery.shopAddress}</p>
            </div>
            {inspectedDelivery.shopPhone && (
              <a href={`tel:${inspectedDelivery.shopPhone}`} className="leg-call-btn" title="Call Shop">
                📞 Call
              </a>
            )}
          </div>

          <div className="leg-point-item drop">
            <div className="leg-marker-icon drop">📍</div>
            <div className="leg-text-content">
              <div className="leg-sub">DELIVER TO DOORSTEP</div>
              <strong>{inspectedDelivery.customerName}</strong>
              <p>{inspectedDelivery.customerAddress}</p>
              {inspectedDelivery.specialNote && (
                <span className="leg-note-tag">📝 {inspectedDelivery.specialNote}</span>
              )}
            </div>
            {inspectedDelivery.customerPhone && (
              <a href={`tel:${inspectedDelivery.customerPhone}`} className="leg-call-btn" title="Call Customer">
                📞 Call
              </a>
            )}
          </div>
        </div>

        {/* Action Button Row */}
        <div className="detail-action-footer">
          {inspectedDelivery.id === activeDeliveryId ? (
            <div className="active-route-workflow-buttons">
              {!isPickedUp ? (
                <button
                  type="button"
                  className="btn-workflow confirm-pickup"
                  onClick={() => onPickup(inspectedDelivery.id)}
                >
                  Confirm Store Pickup ✓
                </button>
              ) : !isDelivered ? (
                <button
                  type="button"
                  className="btn-workflow confirm-deliver"
                  onClick={onComplete}
                >
                  Enter PIN in Dispatch to Complete 🎉
                </button>
              ) : (
                <div className="workflow-completed-tag">
                  ✓ Delivery Completed & Earnings Added!
                </div>
              )}

            </div>
          ) : (
            <button
              type="button"
              className="btn-claim-route"
              onClick={() => onClaimRoute(inspectedDelivery)}
            >
              <span>View Assigned Route</span>
              <span className="claim-arrow">➔</span>
            </button>
          )}
          <div style={{ fontSize: '9.5px', opacity: 0.72, textAlign: 'center', marginTop: '6px' }}>
            {MAP_TILE_ATTRIBUTION}
          </div>
        </div>
      </div>
    </section>
  );
}
