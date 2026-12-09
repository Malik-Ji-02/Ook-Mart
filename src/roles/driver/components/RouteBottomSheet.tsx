import React from 'react';
import { MAP_TILE_ATTRIBUTION } from '../../../shared/mapTileConfig';
import { DeliveryRouteItem, panipatDeliveries } from '../data/mockDeliveries';

interface Props {
  sheetCollapsed: boolean;
  setSheetCollapsed: (v: boolean) => void;
  activeDeliveryId: string | null;
  setActiveDeliveryId: (id: string | null) => void;
  selectedInspectId: string;
  setSelectedInspectId: (id: string) => void;
  inspectedDelivery: DeliveryRouteItem;
  isPickedUp: boolean;
  isDelivered: boolean;
  setPickedUpDeliveries: React.Dispatch<React.SetStateAction<string[]>>;
  setCompletedDeliveries: React.Dispatch<React.SetStateAction<string[]>>;
  onPanToShop: (coords: [number, number]) => void;
  onClaimRoute: (d: DeliveryRouteItem) => void;
  notify: (msg: string) => void;
}

export function RouteBottomSheet({
  sheetCollapsed,
  setSheetCollapsed,
  activeDeliveryId,
  setActiveDeliveryId,
  selectedInspectId,
  setSelectedInspectId,
  inspectedDelivery,
  isPickedUp,
  isDelivered,
  setPickedUpDeliveries,
  setCompletedDeliveries,
  onPanToShop,
  onClaimRoute,
  notify,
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
        {panipatDeliveries.map((d) => {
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
                <span className="mini-meta">{d.distanceKm} km · {d.etaMins}m</span>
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
                {inspectedDelivery.id === activeDeliveryId ? '🟢 Main Route (Active)' : '🔵 Available Delivery'}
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
            <a href={`tel:${inspectedDelivery.shopPhone}`} className="leg-call-btn" title="Call Shop">
              📞 Call
            </a>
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
            <a href={`tel:${inspectedDelivery.customerPhone}`} className="leg-call-btn" title="Call Customer">
              📞 Call
            </a>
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
                  onClick={() => {
                    setPickedUpDeliveries((prev) => [...prev, inspectedDelivery.id]);
                    notify(`✓ Order ${inspectedDelivery.orderNumber} picked up from ${inspectedDelivery.shopName}! Head to customer drop.`);
                  }}
                >
                  Confirm Store Pickup ✓
                </button>
              ) : !isDelivered ? (
                <button
                  type="button"
                  className="btn-workflow confirm-deliver"
                  onClick={() => {
                    setCompletedDeliveries((prev) => [...prev, inspectedDelivery.id]);
                    notify(`🎉 ${inspectedDelivery.orderNumber} Delivered to ${inspectedDelivery.customerName}! +₹${inspectedDelivery.payout} credited.`);
                  }}
                >
                  Complete Delivery (Credit +₹{inspectedDelivery.payout}) 🎉
                </button>
              ) : (
                <div className="workflow-completed-tag">
                  ✓ Delivery Completed & Earnings Added!
                </div>
              )}

              <button
                type="button"
                className="btn-secondary-switch"
                onClick={() => {
                  setActiveDeliveryId(null);
                  notify('⏸️ Active route released. You can now select any available route.');
                }}
              >
                Switch Route
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-claim-route"
              onClick={() => onClaimRoute(inspectedDelivery)}
            >
              <span>🛵 Pick Up Delivery & Follow Route</span>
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
