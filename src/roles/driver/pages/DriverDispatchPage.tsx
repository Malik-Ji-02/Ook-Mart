import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';
import { SectionHeading } from '../../../shared/SectionHeading';

export function DriverDispatchPage() {
  const {
    authName,
    userLocation,
    deliveryOnline,
    setDeliveryOnline,
    pickedUpDeliveries,
    setPickedUpDeliveries,
    completedDeliveries,
    setCompletedDeliveries,
    setActiveDeliveryId,
    setModal,
    notify,
    go,
  } = useAppContext();

  // MOCK: replaced in WP-8b (live dispatch drops, earnings & assigned orders from server)
  const authVehicle = 'Motorcycle (Hero Splendor HR-06)';
  return (
    <div className="delivery-fleet-panel">
      <div className="page-heading">
        <div>
          <div className="eyebrow">OOK MART DELIVERY FLEET</div>
          <h1>Fleet Dispatch & Active Orders</h1>
          <p>Delivery Partner: {authName || 'Vikas Kumar'} · Panipat Fleet</p>
        </div>
        <button className="primary" onClick={() => go('Route')}>
          <Icon name="ruler" size={16} /> View Full Route Map (Live)
        </button>
      </div>

      <div className="fleet-status-banner">
        <div className="fleet-status-left">
          <span className={`fleet-online-dot ${deliveryOnline ? 'active' : ''}`} />
          <div>
            <strong>{deliveryOnline ? 'Online & Available for Orders' : 'Offline'}</strong>
            <small>{deliveryOnline ? 'Receiving deliveries in Model Town & Sector 11' : 'Tap to go online'}</small>
          </div>
        </div>
        <button
          className="fleet-toggle-btn"
          onClick={() => {
            setDeliveryOnline(!deliveryOnline);
            notify(deliveryOnline ? 'You are now offline' : 'You are now online & accepting orders!');
          }}
        >
          {deliveryOnline ? 'GO OFFLINE' : 'GO ONLINE'}
        </button>
      </div>

      <div className="fleet-stat-strip">
        <div className="fleet-stat-card">
          <span>Today's Drops</span>
          <strong>{14 + completedDeliveries.length}</strong>
        </div>
        <div
          className="fleet-stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => go('Earnings')}
          title="View detailed daywise and monthly earnings"
        >
          <span>Earnings ➜</span>
          <strong>₹{1240 + completedDeliveries.length * 45}</strong>
        </div>
        <div className="fleet-stat-card">
          <span>Rating</span>
          <strong>4.9 ★</strong>
        </div>
      </div>

      <SectionHeading
        title="Assigned Orders for Delivery"
        sub="Pick up from shops and drop to customer doorstep"
      />

      <div className="delivery-order-card">
        <div className="doc-top">
          <div>
            <strong>Order #OOK-1042</strong>
            <small style={{ display: 'block', color: '#7d8f71', fontSize: '10px' }}>
              4 items · Total ₹450 (Prepaid UPI)
            </small>
          </div>
          <span className="doc-payout">+ ₹45 Payout</span>
        </div>
        <div className="doc-route">
          <div className="doc-point pickup">
            <Icon name="shop" size={16} />
            <div>
              <b>PICKUP: Sharma General Store</b>
              <span style={{ display: 'block', fontSize: '9.5px', color: '#718365' }}>
                Model Town, Panipat · 0.8 km from you
              </span>
            </div>
          </div>
          <div className="doc-point drop">
            <Icon name="pin" size={16} />
            <div>
              <b>DELIVER TO: Ananya Sharma</b>
              <span style={{ display: 'block', fontSize: '9.5px', color: '#718365' }}>
                House 42, Sector 11, Panipat · 1.8 km from shop
              </span>
            </div>
          </div>
        </div>
        <div className="doc-actions">
          <button
            className="doc-btn route-map-btn"
            onClick={() => {
              setActiveDeliveryId('1042');
              go('Route');
              notify('🗺️ Order #OOK-1042 selected as Main Route (Green)!');
            }}
          >
            🗺️ Follow Route (Green)
          </button>
          <a
            className="doc-btn maps"
            href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=29.3909,76.9635`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="navigation" size={14} /> GPS
          </a>
          <button
            className="doc-btn status"
            onClick={() => {
              if (!pickedUpDeliveries.includes('1042')) {
                setPickedUpDeliveries([...pickedUpDeliveries, '1042']);
                notify('✓ Order #OOK-1042 marked as Picked Up from store!');
              } else if (!completedDeliveries.includes('1042')) {
                setCompletedDeliveries([...completedDeliveries, '1042']);
                notify('🎉 Order #OOK-1042 delivered to Ananya Sharma! +₹45 credited.');
              }
            }}
          >
            <Icon name="check" size={14} />
            {completedDeliveries.includes('1042')
              ? 'Delivered ✓'
              : pickedUpDeliveries.includes('1042')
                ? 'Mark Delivered'
                : 'Confirm Pickup'}
          </button>
        </div>
      </div>

      <div className="delivery-order-card">
        <div className="doc-top">
          <div>
            <strong>Order #OOK-1045</strong>
            <small style={{ display: 'block', color: '#7d8f71', fontSize: '10px' }}>
              2 items · Total ₹290 (Cash on Delivery)
            </small>
          </div>
          <span className="doc-payout">+ ₹55 Payout</span>
        </div>
        <div className="doc-route">
          <div className="doc-point pickup">
            <Icon name="shop" size={16} />
            <div>
              <b>PICKUP: Gupta Supermarket</b>
              <span style={{ display: 'block', fontSize: '9.5px', color: '#718365' }}>
                GT Road, Panipat · 1.4 km from you
              </span>
            </div>
          </div>
          <div className="doc-point drop">
            <Icon name="pin" size={16} />
            <div>
              <b>DELIVER TO: Priya Nair</b>
              <span style={{ display: 'block', fontSize: '9.5px', color: '#718365' }}>
                Assandh Road, Panipat · 2.4 km from shop
              </span>
            </div>
          </div>
        </div>
        <div className="doc-actions">
          <button
            className="doc-btn route-map-btn"
            onClick={() => {
              setActiveDeliveryId('1045');
              go('Route');
              notify('🗺️ Order #OOK-1045 selected as Main Route (Green)!');
            }}
          >
            🗺️ Follow Route (Green)
          </button>
          <a
            className="doc-btn maps"
            href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=29.3980,76.9750`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="navigation" size={14} /> GPS
          </a>
          <button
            className="doc-btn status"
            onClick={() => {
              if (!pickedUpDeliveries.includes('1045')) {
                setPickedUpDeliveries([...pickedUpDeliveries, '1045']);
                notify('✓ Order #OOK-1045 marked as Picked Up!');
              } else if (!completedDeliveries.includes('1045')) {
                setCompletedDeliveries([...completedDeliveries, '1045']);
                notify('🎉 Order #OOK-1045 delivered! +₹55 credited.');
              }
            }}
          >
            <Icon name="check" size={14} />
            {completedDeliveries.includes('1045')
              ? 'Delivered ✓'
              : pickedUpDeliveries.includes('1045')
                ? 'Mark Delivered'
                : 'Confirm Pickup'}
          </button>
        </div>
      </div>

      <div className="local-card" style={{ marginTop: '4px' }}>
        <h4>Fleet Partner Vehicle</h4>
        <p>Vehicle: <strong>{authVehicle}</strong> · Area: <strong>Model Town, Panipat</strong></p>
        <button onClick={() => setModal('Switch account')}>
          Switch role or account <Icon name="arrow" size={14} />
        </button>
      </div>
    </div>
  );
}
