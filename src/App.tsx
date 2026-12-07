import DeliveryRouteMap from './DeliveryRouteMap';
import DeliveryEarnings from './DeliveryEarnings';
import ProductQualityModal from './roles/customer/components/ProductQualityModal';
import CustomerQrModal from './roles/customer/components/CustomerQrModal';
import CustomerProfileView from './roles/customer/pages/CustomerProfileView';
import SmartAiBasket from './roles/customer/pages/SmartAiBasket';
import MultiShopCart from './roles/customer/pages/MultiShopCart';
import ExploreSearch from './roles/customer/pages/ExploreSearch';
import CustomerLoyaltyView from './roles/customer/pages/CustomerLoyaltyView';
import HouseholdPlannerView from './roles/customer/pages/HouseholdPlannerView';
import OrderHistoryView from './roles/customer/pages/OrderHistoryView';
import { CustomerDiscoverPage } from './roles/customer/pages/CustomerDiscoverPage';
import { CustomerShopDetailPage } from './roles/customer/pages/CustomerShopDetailPage';
import { CustomerFavouritesPage } from './roles/customer/pages/CustomerFavouritesPage';
import AddProductModal from './components/shopkeeper/AddProductModal';
import { AppProvider, useAppContext } from './app/AppContext';
import { Icon } from './shared/Icon';
import { nav, photo } from './shared/media';
import { ProductCardsGrid } from './shared/ProductCardsGrid';
import ShopMap from './ShopMap';
import {
  calculateRouteEstimate,
  defaultPanipatLocation,
  panipatPresets,
  saveOrderToDatabase,
} from './data/shopDatabase';

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

function AppShell() {
  const {
    qualityModalProduct,
    setQualityModalProduct,
    page,
    setPage,
    role,
    modal,
    setModal,
    search,
    setSearch,
    cart,
    setCart,
    shops,
    products,
    setProducts,
    selectedShop,
    setSelectedShop,
    toast,
    setOrdered,
    authMode,
    setAuthMode,
    authRole,
    setAuthRole,
    authPhone,
    setAuthPhone,
    authPassword,
    setAuthPassword,
    authName,
    setAuthName,
    authShopName,
    setAuthShopName,
    authVehicle,
    setAuthVehicle,
    authGst,
    setAuthGst,
    deliveryOnline,
    setDeliveryOnline,
    pickedUpDeliveries,
    setPickedUpDeliveries,
    completedDeliveries,
    setCompletedDeliveries,
    activeDeliveryId,
    setActiveDeliveryId,
    calcShop,
    setCalcShop,
    travelMode,
    setTravelMode,
    simulatedKm,
    setSimulatedKm,
    count,
    total,
    realRouteEstimate,
    activeRoadKm,
    activeStraightKm,
    walkingMins,
    bikeMins,
    drivingMins,
    deliveryEta,
    deliveryFee,
    notify,
    add,
    go,
    loginWithRole,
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
  } = useAppContext();

  const heading = (title: string, sub: string, action?: string, fn?: () => void) => (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {action && (
        <button className="text-button" onClick={fn}>
          {action}
          <Icon name="arrow" size={16} />
        </button>
      )}
    </div>
  );
  function productCards(limit?: number) {
    return <ProductCardsGrid limit={limit} />;
  }
  return <div className="app"><aside className="sidebar"><button className="brand" onClick={()=>go('Discover')}><span className="brand-mark"><img src="/ook-mart-logo.svg" alt="Ook Mart" className="brand-mascot-img"/></span>Ook <span>Mart</span><i/></button><div className="workspace-label">YOUR NEIGHBOURHOOD, CONNECTED</div><button className="role-selector" onClick={()=>setModal('Switch account')}><span className="role-icon"><Icon name="bag"/></span><span><small>You’re shopping as</small><strong>{role}</strong></span><Icon name="down" size={15}/></button><div className="nav-label">EXPLORE</div><nav><button className={page==='Landing'?'active':''} onClick={()=>go('Landing')}><Icon name="home"/><span>Welcome & Login</span></button>{nav.map(([icon,label])=><button key={label} className={page===label?'active':''} onClick={()=>go(label)}>{label==='Smart Cart AI'?<img src="/ook-mart-logo.svg" alt="" className="sidebar-mascot-icon"/>:<Icon name={icon}/>}<span>{label}</span>{label==='Smart Cart AI'&&<b className="ai-tag">AI</b>}{label==='Rewards & loyalty'&&<i className="nav-dot"/>}</button>)}</nav><div className="sidebar-bottom"><div className="local-card"><span className="local-icon"><Icon name="shop" size={22}/></span><h4>Small shops. Big impact.</h4><p>Every local purchase helps your neighbourhood thrive.</p><button onClick={()=>setModal('The local difference')}>The local difference <Icon name="arrow" size={14}/></button></div><button className="help" onClick={()=>setModal('Help & support')}><Icon name="help" size={18}/>Help & support</button><button className="profile" onClick={()=>setModal('Switch account')}><span className="avatar">AS</span><span><strong>Ananya Sharma</strong><small>Personal account</small></span><Icon name="down" size={15}/></button></div></aside>
 <div className="main-shell"><header className="topbar"><button className="location" onClick={()=>setModal('Delivery location')}><span className="pin-circle"><Icon name="pin"/></span><span><small>YOUR NEIGHBOURHOOD</small><strong>{address}<Icon name="down" size={13}/></strong></span></button><div className="global-search"><Icon name="search" size={19}/><input value={search} onChange={e=>{setSearch(e.target.value);if(e.target.value)setPage('Search')}} placeholder="Search products, brands or nearby shops"/><kbd>⌘ K</kbd></div><div className="top-actions"><button className="notification" aria-label="Notifications" onClick={()=>setModal('Notifications')}><Icon name="bell"/><i/></button><span className="top-divider"/><button className="basket-button" onClick={()=>setModal('Your basket')}><Icon name="bag" size={18}/>My basket<span>{count}</span></button></div></header>
 {page === 'Landing' ? (
    <div className="landing-page">
      <div className="landing-top-nav">
        <div className="landing-brand">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" className="landing-brand-logo"/>
          <span>Ook <strong>Mart</strong><i></i></span>
        </div>
        <button className="landing-guest-link" onClick={() => go('Discover')}>
          Browse as Guest →
        </button>
      </div>

      <div className="landing-hero">
        <div className="landing-mascot-spotlight">
          <img src="/ook-mart-logo.svg" alt="Ook Mart Mascot" />
        </div>
        <div className="landing-kicker"><span/> YOUR NEIGHBOURHOOD, CONNECTED</div>
        <h1>A little more local.<br/>A lot more <em>savings.</em></h1>
        <p>Fresh groceries, familiar shops, Smart Cart AI comparison, and real-time live GPS distance in Panipat.</p>
      </div>

      <div className="landing-perks-grid">
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="shop" size={18}/></div>
          <strong>Local Shops</strong>
          <span>Direct access to trusted stores around your corner</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="spark" size={18}/></div>
          <strong>Smart Cart AI</strong>
          <span>Compare complete basket totals across shops</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="ruler" size={18}/></div>
          <strong>Live Distance</strong>
          <span>Accurate road distance & delivery times in Panipat</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="truck" size={18}/></div>
          <strong>Fast Delivery</strong>
          <span>Neighbourhood delivery right to your doorstep in 20-30m</span>
        </div>
      </div>

      <div className="landing-actions">
        <button className="btn-landing-login" onClick={() => { setAuthMode('login'); go('Auth'); }}>
          <Icon name="profile" size={18}/>
          <span>Log In to Ook Mart</span>
          <Icon name="arrow" size={16}/>
        </button>
        <button className="btn-landing-signup" onClick={() => { setAuthMode('signup'); go('Auth'); }}>
          <Icon name="plus" size={18}/>
          <span>Create Account / Sign Up</span>
        </button>
        <button className="btn-landing-browse" onClick={() => go('Discover')}>
          <span>Explore Marketplace as Guest</span>
          <Icon name="arrow" size={14}/>
        </button>
      </div>

      <div className="landing-role-portal-box">
        <div className="role-portal-header">
          <strong>Log in directly by role:</strong>
          <small>1-tap demo sign in</small>
        </div>
        <div className="landing-role-chips">
          <button className="role-chip-btn" onClick={() => loginWithRole('customer')}>
            <span className="role-chip-icon">🛒</span>
            <span>Customer</span>
          </button>
          <button className="role-chip-btn" onClick={() => loginWithRole('shopkeeper')}>
            <span className="role-chip-icon">🏪</span>
            <span>Shopkeeper</span>
          </button>
          <button className="role-chip-btn" onClick={() => loginWithRole('delivery guy')}>
            <span className="role-chip-icon">🛵</span>
            <span>Delivery Guy</span>
          </button>
          <button className="role-chip-btn" onClick={() => loginWithRole('wholesale shopkeeper')}>
            <span className="role-chip-icon">📦</span>
            <span>Wholesale Shop</span>
          </button>
        </div>
      </div>
    </div>
  ) : page === 'Auth' ? (
    <div className="auth-page">
      <div className="auth-top-bar">
        <button className="auth-back-btn" onClick={() => go('Landing')}>
          <Icon name="chevron" size={14} style={{transform:'rotate(180deg)'}}/> Back to Home
        </button>
        <div className="auth-brand-pill">
          <img src="/ook-mart-logo.svg" alt="Ook Mart"/>
          <span>Ook <strong>Mart</strong></span>
        </div>
      </div>

      <div className="auth-card">
        <div className="auth-mode-switch">
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'login' ? 'active' : ''}`}
            onClick={() => setAuthMode('login')}
          >
            <Icon name="profile" size={15}/> Log In
          </button>
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'signup' ? 'active' : ''}`}
            onClick={() => setAuthMode('signup')}
          >
            <Icon name="plus" size={15}/> Sign Up
          </button>
        </div>

        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); loginWithRole(authRole, authName); }}>
          <div className="auth-field">
            <label htmlFor="auth-role-select">
              <strong>Select Account Role</strong>
              <small>Choose the role you are {authMode === 'login' ? 'logging in' : 'signing up'} for</small>
            </label>
            <div className="auth-select-wrapper">
              <select
                id="auth-role-select"
                value={authRole}
                onChange={(e) => setAuthRole(e.target.value as any)}
                className="auth-role-dropdown"
              >
                <option value="customer">🛒 customer</option>
                <option value="shopkeeper">🏪 shopkeeper</option>
                <option value="delivery guy">🛵 delivery guy</option>
                <option value="wholesale shopkeeper">📦 wholesale shopkeeper</option>
              </select>
              <Icon name="down" size={16}/>
            </div>
          </div>

          <div className="auth-role-info-card">
            <span className="role-info-emoji">
              {authRole === 'customer' ? '🛒' : authRole === 'shopkeeper' ? '🏪' : authRole === 'delivery guy' ? '🛵' : '📦'}
            </span>
            <div className="role-info-text">
              <strong>{authRole.toUpperCase()} ROLE</strong>
              <p>
                {authRole === 'customer' && 'Shop fresh daily essentials, compare prices with Smart Cart AI, and track live deliveries.'}
                {authRole === 'shopkeeper' && 'Manage your store inventory, accept customer orders, and set live delivery radius.'}
                {authRole === 'delivery guy' && 'Receive delivery pickup requests, view distance & navigation route to shops, and earn per drop.'}
                {authRole === 'wholesale shopkeeper' && 'Supply bulk inventory to retail stores, manage B2B trade orders, and issue GST invoices.'}
              </p>
            </div>
          </div>

          {authMode === 'signup' && (
            <div className="auth-field">
              <label><strong>Full Name</strong></label>
              <input
                className="auth-input"
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'shopkeeper' && (
            <div className="auth-field">
              <label><strong>Store Name & Area</strong></label>
              <input
                className="auth-input"
                value={authShopName}
                onChange={(e) => setAuthShopName(e.target.value)}
                placeholder="e.g. Sharma General Store, Model Town"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'delivery guy' && (
            <div className="auth-field">
              <label><strong>Vehicle & License</strong></label>
              <input
                className="auth-input"
                value={authVehicle}
                onChange={(e) => setAuthVehicle(e.target.value)}
                placeholder="e.g. Motorcycle (Hero Splendor HR-06)"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'wholesale shopkeeper' && (
            <div className="auth-field">
              <label><strong>Wholesale Firm & GSTIN</strong></label>
              <input
                className="auth-input"
                value={authGst}
                onChange={(e) => setAuthGst(e.target.value)}
                placeholder="e.g. Bharat Wholesale (06AAAAA0000A1Z5)"
                required
              />
            </div>
          )}

          <div className="auth-field">
            <label><strong>Mobile Phone Number</strong></label>
            <div className="auth-input-wrapper">
              <span className="auth-input-prefix">+91</span>
              <input
                type="tel"
                className="auth-input with-prefix"
                value={authPhone}
                onChange={(e) => setAuthPhone(e.target.value)}
                placeholder="98123 45678"
                maxLength={10}
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label><strong>Password</strong></label>
            <input
              type="password"
              className="auth-input"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <div className="auth-options-row">
            <label className="auth-remember-label">
              <input type="checkbox" defaultChecked /> Remember me
            </label>
            <button type="button" className="auth-forgot-link" onClick={() => notify('Password reset link sent via SMS')}>
              Forgot password?
            </button>
          </div>

          <button type="submit" className="auth-submit-btn">
            <span>{authMode === 'login' ? `Log In as ${authRole}` : `Create ${authRole} Account`}</span>
            <Icon name="arrow" size={16}/>
          </button>
        </form>

        <div className="auth-divider">
          <span>OR 1-CLICK DEMO ACCESS</span>
        </div>

        <div className="auth-demo-grid">
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('customer')}>
            <strong>🛒 Customer</strong>
            <small>Ananya Sharma</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('shopkeeper')}>
            <strong>🏪 Shopkeeper</strong>
            <small>Sharma General Store</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('delivery guy')}>
            <strong>🛵 Delivery Guy</strong>
            <small>Vikas Kumar</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('wholesale shopkeeper')}>
            <strong>📦 Wholesale Shop</strong>
            <small>Bharat Wholesale</small>
          </button>
        </div>
      </div>
    </div>
  ) : (
    <>
 <div className="mobile-header">
   <div className="mobile-header-top">
     <button className="mobile-wordmark" onClick={()=>go('Discover')} aria-label="Ook Mart home"><span><img src="/ook-mart-logo.svg" alt="Ook Mart" className="mobile-mascot-img"/></span>Ook <strong>Mart</strong><i/></button>
     <div className="mobile-header-actions">
       {role === 'Customer' && (
         <button 
           className="mobile-header-calc-btn" 
           aria-label="Customer In-Store QR Pass" 
           title="In-Store QR Pass" 
           onClick={() => setModal('Customer QR')}
         >
           <span>📱</span>
         </button>
       )}
       <button 
         className="mobile-header-calc-btn" 
         aria-label="Distance Calculator" 
         title="Calculate distance from live location to shops" 
         onClick={() => { setCalcShop(selectedShop || shops[0]); setModal('Distance Calculator'); }}
       >
         <Icon name="ruler" size={19}/>
       </button>
       <button aria-label="Notifications" onClick={()=>setModal('Notifications')}><Icon name="bell" size={21}/><i/></button>
       <button className="mobile-avatar" aria-label="Your account" onClick={()=>go('Account')}>
         {role === 'Customer' ? 'AS' : role === 'Shopkeeper' ? 'RS' : role === 'Delivery Guy' ? 'VK' : 'BA'}
       </button>
     </div>
   </div>
   <button className="mobile-location" onClick={()=>setModal('Delivery location')}><Icon name="pin" size={16}/><span><small>{role === 'Delivery Guy' ? 'ACTIVE DELIVERY ZONE' : role === 'Shopkeeper' || role === 'Wholesale Shopkeeper' ? 'STORE LOCATION' : 'DELIVERING TO HOME'}</small><strong>{address}</strong></span><Icon name="down" size={15}/><span className="delivery-estimate">{role === 'Delivery Guy' ? <><span className={'fleet-online-dot ' + (deliveryOnline ? 'active' : '')} style={{display:'inline-block',marginRight:'5px'}}/>{deliveryOnline ? 'Duty Online' : 'Offline'}</> : <><Icon name="clock" size={13}/>20–30 min</>}</span></button>
   <div className="mobile-search"><Icon name="search" size={20}/><input aria-label="Search products and shops" value={search} onChange={e=>{setSearch(e.target.value);if(e.target.value)setPage('Search')}} placeholder={role === 'Delivery Guy' ? 'Search pickup shop, route or order…' : 'Search for milk, atta, your local shop…'}/>{search&&<button aria-label="Clear search" onClick={()=>setSearch('')}>×</button>}<span><Icon name="list" size={19}/><button aria-label="Open shopping lists" onClick={()=>go('Shopping lists')}/></span></div>
   {!isGpsActive ? (
     <div className="location-permission-banner" onClick={requestLiveLocation}>
       <div className="lpb-icon-box"><Icon name="locate" size={20}/></div>
       <div className="lpb-content">
         <div className="lpb-title"><strong>Enable Live GPS Location</strong><span className="lpb-badge">RECOMMENDED</span></div>
         <p>Currently showing <b>{address}</b>. Tap to grant GPS permission for live distance & route.</p>
       </div>
       <button className="lpb-action-btn" disabled={isLocating} onClick={(e)=>{ e.stopPropagation(); requestLiveLocation(); }}>
         {isLocating ? 'Detecting...' : 'START GPS'}
       </button>
     </div>
   ) : (
     <div className="live-gps-active-strip">
       <span className="live-pulse-dot active"/>
       <span>Live GPS Active: <b>{address}</b> ({userLocation.lat.toFixed(4)}°, {userLocation.lng.toFixed(4)}°) · ±{gpsAccuracy ? Math.round(gpsAccuracy) : 8}m precision</span>
       <button onClick={() => setModal('Distance Calculator')}>CALCULATE</button>
     </div>
   )}
 </div>
 <main>{page !== 'Route' && <div className="breadcrumb">Your neighbourhood <Icon name="chevron" size={12}/> <span>{page==='Discover'?'Discover':page}</span></div>}
 {role==='Delivery Guy'&&page==='Route' ? (
  <DeliveryRouteMap
    riderName={authName || 'Vikas Kumar'}
    riderCoords={userLocation || { lat: 29.3955, lng: 76.9685 }}
    activeDeliveryId={activeDeliveryId}
    setActiveDeliveryId={setActiveDeliveryId}
    pickedUpDeliveries={pickedUpDeliveries}
    setPickedUpDeliveries={setPickedUpDeliveries}
    completedDeliveries={completedDeliveries}
    setCompletedDeliveries={setCompletedDeliveries}
    notify={notify}
    go={go}
  />
) : role==='Delivery Guy'&&page==='Earnings' ? (
  <DeliveryEarnings
    riderName={authName || 'Vikas Kumar'}
    completedDeliveries={completedDeliveries}
    deliveryOnline={deliveryOnline}
    notify={notify}
    go={go}
  />
) : role==='Delivery Guy'&&page!=='Account' ? (
  <div className="delivery-fleet-panel">
    <div className="page-heading">
      <div>
        <div className="eyebrow">OOK MART DELIVERY FLEET</div>
        <h1>Fleet Dispatch & Active Orders</h1>
        <p>Delivery Partner: {authName || 'Vikas Kumar'} · Panipat Fleet</p>
      </div>
      <button className="primary" onClick={() => go('Route')}>
        <Icon name="ruler" size={16}/> View Full Route Map (Live)
      </button>
    </div>

    <div className="fleet-status-banner">
      <div className="fleet-status-left">
        <span className={`fleet-online-dot ${deliveryOnline ? 'active' : ''}`}/>
        <div>
          <strong>{deliveryOnline ? 'Online & Available for Orders' : 'Offline'}</strong>
          <small>{deliveryOnline ? 'Receiving deliveries in Model Town & Sector 11' : 'Tap to go online'}</small>
        </div>
      </div>
      <button className="fleet-toggle-btn" onClick={() => { setDeliveryOnline(!deliveryOnline); notify(deliveryOnline ? 'You are now offline' : 'You are now online & accepting orders!'); }}>
        {deliveryOnline ? 'GO OFFLINE' : 'GO ONLINE'}
      </button>
    </div>

    <div className="fleet-stat-strip">
      <div className="fleet-stat-card">
        <span>Today's Drops</span>
        <strong>{14 + completedDeliveries.length}</strong>
      </div>
      <div className="fleet-stat-card" style={{cursor: 'pointer'}} onClick={() => go('Earnings')} title="View detailed daywise and monthly earnings">
        <span>Earnings ➜</span>
        <strong>₹{1240 + completedDeliveries.length * 45}</strong>
      </div>
      <div className="fleet-stat-card">
        <span>Rating</span>
        <strong>4.9 ★</strong>
      </div>
    </div>

    {heading('Assigned Orders for Delivery','Pick up from shops and drop to customer doorstep')}

    <div className="delivery-order-card">
      <div className="doc-top">
        <div>
          <strong>Order #OOK-1042</strong>
          <small style={{display:'block',color:'#7d8f71',fontSize:'10px'}}>4 items · Total ₹450 (Prepaid UPI)</small>
        </div>
        <span className="doc-payout">+ ₹45 Payout</span>
      </div>
      <div className="doc-route">
        <div className="doc-point pickup">
          <Icon name="shop" size={16}/>
          <div>
            <b>PICKUP: Sharma General Store</b>
            <span style={{display:'block',fontSize:'9.5px',color:'#718365'}}>Model Town, Panipat · 0.8 km from you</span>
          </div>
        </div>
        <div className="doc-point drop">
          <Icon name="pin" size={16}/>
          <div>
            <b>DELIVER TO: Ananya Sharma</b>
            <span style={{display:'block',fontSize:'9.5px',color:'#718365'}}>House 42, Sector 11, Panipat · 1.8 km from shop</span>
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
          <Icon name="navigation" size={14}/> GPS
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
          <Icon name="check" size={14}/>
          {completedDeliveries.includes('1042') ? 'Delivered ✓' : pickedUpDeliveries.includes('1042') ? 'Mark Delivered' : 'Confirm Pickup'}
        </button>
      </div>
    </div>

    <div className="delivery-order-card">
      <div className="doc-top">
        <div>
          <strong>Order #OOK-1045</strong>
          <small style={{display:'block',color:'#7d8f71',fontSize:'10px'}}>2 items · Total ₹290 (Cash on Delivery)</small>
        </div>
        <span className="doc-payout">+ ₹55 Payout</span>
      </div>
      <div className="doc-route">
        <div className="doc-point pickup">
          <Icon name="shop" size={16}/>
          <div>
            <b>PICKUP: Gupta Supermarket</b>
            <span style={{display:'block',fontSize:'9.5px',color:'#718365'}}>GT Road, Panipat · 1.4 km from you</span>
          </div>
        </div>
        <div className="doc-point drop">
          <Icon name="pin" size={16}/>
          <div>
            <b>DELIVER TO: Priya Nair</b>
            <span style={{display:'block',fontSize:'9.5px',color:'#718365'}}>Assandh Road, Panipat · 2.4 km from shop</span>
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
          <Icon name="navigation" size={14}/> GPS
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
          <Icon name="check" size={14}/>
          {completedDeliveries.includes('1045') ? 'Delivered ✓' : pickedUpDeliveries.includes('1045') ? 'Mark Delivered' : 'Confirm Pickup'}
        </button>
      </div>
    </div>

    <div className="local-card" style={{marginTop:'4px'}}>
      <h4>Fleet Partner Vehicle</h4>
      <p>Vehicle: <strong>{authVehicle}</strong> · Area: <strong>Model Town, Panipat</strong></p>
      <button onClick={() => setModal('Switch account')}>Switch role or account <Icon name="arrow" size={14}/></button>
    </div>
  </div>
) : role==='Wholesale Shopkeeper'&&page!=='Account' ? (
  <>
    <div className="page-heading">
      <div>
        <div className="eyebrow">OOK MART B2B WHOLESALE</div>
        <h1>Wholesale Supply & Bulk Trading</h1>
        <p>Welcome back, Bharat ji. Bharat Wholesale Traders, Panipat Hub.</p>
      </div>
      <button className="primary" onClick={()=>setModal('Add product')}>Add bulk SKU <Icon name="plus" size={17}/></button>
    </div>
    <div className="metric-grid">
      {[
        ['B2B Volume today','₹1,42,800','18.4% from last week'],
        ['Retailer orders','18','4 ready for truck dispatch'],
        ['Bulk inventory','850 sacks','Wheat, Rice & Oil in stock'],
        ['Partner Stores','34 shops','Active Panipat accounts']
      ].map(([a,b,c])=><div className="metric" key={a}><Icon name="chart"/><p>{a}</p><h2>{b}</h2><small>{c}</small></div>)}
    </div>
    {heading('Pending wholesale restock requests','Retail stores requesting bulk supply')}
    <div className="data-table">
      <div className="table-row table-head">
        <span>Retail Shop</span>
        <span>Bulk Items</span>
        <span>Invoice Amount</span>
        <span>Action</span>
      </div>
      {[
        ['Sharma General Store','10x 50kg Atta, 5x 15L Oil','₹42,500'],
        ['Sri Balaji Stores','20x 25kg Basmati Rice','₹38,200'],
        ['Aggarwal Daily Needs','15x Sugar Quintal Bags','₹62,100']
      ].map(([shop,items,amt])=><div className="table-row" key={shop}>
        <span><strong>{shop}</strong><small>{items}</small></span>
        <span>{items}</span>
        <span><strong>{amt}</strong></span>
        <button className="text-button" onClick={()=>notify(`GST invoice generated for ${shop}`)}>Dispatch & Bill <Icon name="check" size={15}/></button>
      </div>)}
    </div>
    {heading('Wholesale Bulk Catalogue','Standard sack & case wholesale rates for merchants')}
    {productCards()}
  </>
) : role!=='Customer'&&page!=='Account'?<><div className="page-heading"><div><div className="eyebrow">OOK MART FOR BUSINESS</div><h1>Your business, at a glance.</h1><p>Welcome back. Here’s what’s happening at {role==='Shopkeeper'||role==='Retail Shopkeeper'?'Sharma General Store':role==='Wholesale Shopkeeper'||role==='Wholesaler / Distributor'?'Bharat Wholesale Traders':'Prakash Foods Pvt. Ltd.'}.</p></div><button className="primary" onClick={()=>setModal('Add product')}>Add product <Icon name="plus" size={17}/></button></div><div className="metric-grid">{[['Revenue today','₹24,580','12.8% from yesterday'],['Active orders','28','8 awaiting fulfilment'],['Products in stock','342','12 running low'],['Business customers','186','6 new this week']].map(([a,b,c])=><div className="metric" key={a}><Icon name="chart"/><p>{a}</p><h2>{b}</h2><small>{c}</small></div>)}</div>{heading('Recent orders','Manage your latest customer orders')}<div className="data-table"><div className="table-row table-head"><span>Order / Customer</span><span>Amount</span><span>Status</span><span>Action</span></div>{['Ananya Sharma','Sri Balaji Stores','Priya Nair','Aarav Patel'].map((n,i)=><div className="table-row" key={n}><span><strong>#OOK-{1042+i}</strong><small>{n}</small></span><span>₹{[845,12450,1320,4580][i]}</span><span className="status"> {i===0?'New order':'Processing'}</span><button className="text-button" onClick={()=>notify('Order marked ready for fulfilment')}>Mark ready <Icon name="check" size={15}/></button></div>)}</div>{heading('Your product catalogue','Keep your inventory fresh and up to date')}{productCards()}</>:
 <>
 {(page==='Discover'||page==='Nearby shops')&&<CustomerDiscoverPage />}
 {page==='Smart Cart AI'&&<SmartAiBasket shops={shops} products={products} onSelectShopAndCart={(s, items) => { setSelectedShop(s); items.forEach(it => { for (let i = 0; i < it.qty; i++) add(it.name); }); notify(`Loaded ${items.length} items from ${s.name} into cart!`); go('Cart'); }} notify={notify} onOpenQualityModal={(name) => setQualityModalProduct(name)} />}
 {page==='Cart'&&<MultiShopCart cart={cart} products={products} shops={shops} onUpdateQty={(name, delta) => setCart(c => ({ ...c, [name]: Math.max(0, (c[name] || 0) + delta) }))} onClearCart={() => setCart({})} onOrderPlaced={(newOrder) => { setPage('Account'); notify(`Order #${newOrder.orderNumber} confirmed!`); }} notify={notify} userAddress={address} />}
 {page==='Shop'&&<CustomerShopDetailPage />}
 {page==='Search'&&<ExploreSearch products={products} shops={shops} cart={cart} onAddToCart={(name) => add(name)} onOpenQualityModal={(name) => setQualityModalProduct(name)} onSelectShop={(s) => { setSelectedShop(s); go('Shop'); }} />}
 {page==='Rewards & loyalty'&&<CustomerLoyaltyView onOpenQr={()=>setModal('Customer QR')} notify={notify} />}
 {page==='Favourites'&&<CustomerFavouritesPage />}
 {page==='Shopping lists'&&<HouseholdPlannerView onAddListToCart={items=>items.forEach(i=>add(i.name))} onCompareWithAi={()=>go('Smart Cart AI')} notify={notify} />}
 {page==='My orders'&&<OrderHistoryView onReorder={items=>items.forEach(i=>add(i.name))} notify={notify} onViewInvoice={()=>setPage('Account')} />}
 </>}
 {page==='Account'&&(
  role === 'Delivery Guy' ? (
    <section className="delivery-profile">
      {/* 1. Rider Header with Hero Avatar, Identity & Duty Toggle */}
      <div className="dp-hero-card">
        <div className="dp-hero-top">
          <div className="dp-avatar-wrap">
            <span className="dp-avatar">
              {authName ? authName.split(' ').map(n=>n[0]).slice(0,2).join('') : 'VK'}
            </span>
            <span className={`dp-status-badge ${deliveryOnline ? 'online' : 'offline'}`} />
          </div>
          <div className="dp-identity">
            <div className="dp-title-row">
              <h1>{authName || 'Vikas Kumar'}</h1>
              <span className="dp-verified-badge"><Icon name="shield" size={12}/> Verified</span>
            </div>
            <p className="dp-sub">
              <span>🛵 Delivery Partner</span>
              <span className="dp-sep">•</span>
              <span>ID: #OOK-DEL-8821</span>
            </p>
            <div className="dp-hub-tag">
              <Icon name="pin" size={12}/> Model Town & Sector 11, Panipat
            </div>
          </div>
        </div>

        {/* Live Duty Switch */}
        <div className="dp-duty-toggle-box">
          <div className="dp-duty-info">
            <span className={`dp-duty-dot ${deliveryOnline ? 'active' : ''}`} />
            <div>
              <strong>{deliveryOnline ? 'Duty Active: Online' : 'Duty Inactive: Offline'}</strong>
              <small>{deliveryOnline ? 'Receiving doorstep pickup & drop requests' : 'You are currently on break / offline'}</small>
            </div>
          </div>
          <button 
            type="button"
            className={`dp-duty-btn ${deliveryOnline ? 'online' : 'offline'}`}
            onClick={() => {
              const next = !deliveryOnline;
              setDeliveryOnline(next);
              notify(next ? '🟢 You are now Online & ready for deliveries!' : '⏸️ You went Offline. Have a good break!');
            }}
          >
            {deliveryOnline ? 'GO OFFLINE' : 'GO ONLINE'}
          </button>
        </div>
      </div>

      {/* 2. Key Performance Scorecard */}
      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val gold">
            <span>★</span> 4.92
          </div>
          <div className="dp-score-lbl">Rating (348)</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">
            98.4%
          </div>
          <div className="dp-score-lbl">On-Time Rate</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">
            {14 + completedDeliveries.length}
          </div>
          <div className="dp-score-lbl">Today's Drops</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">
            842
          </div>
          <div className="dp-score-lbl">All Deliveries</div>
        </div>
      </div>

      {/* 3. Earnings & Wallet Hub */}
      <div className="dp-section-card dp-wallet-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="chart" size={17}/>
            <span>Earnings & Payout Wallet</span>
          </div>
          <span className="dp-pill green">Instant UPI Ready</span>
        </div>

        <div className="dp-earnings-highlight">
          <div className="dp-earnings-main">
            <small>TODAY'S EARNINGS</small>
            <h2>₹{1240 + completedDeliveries.length * 45}</h2>
            <span className="dp-breakdown-sub">Base pay ₹980 + Distance bonus ₹170 + Tips ₹{90 + completedDeliveries.length * 45}</span>
          </div>
          <button 
            type="button" 
            className="dp-withdraw-btn"
            onClick={() => notify(`🎉 Instant UPI Payout of ₹4,890 sent to ${authName || 'Vikas'}'s linked HDFC Bank account!`)}
          >
            Withdraw ₹4,890
          </button>
        </div>

        <div className="dp-wallet-grid">
          <div className="dp-wallet-tile">
            <small>Pending Weekly Payout</small>
            <strong>₹4,890</strong>
            <span>Auto-transfers every Tuesday</span>
          </div>
          <div className="dp-wallet-tile">
            <small>Floating Cash (COD)</small>
            <strong className="text-amber">₹450</strong>
            <span>Collected from Order #1045</span>
          </div>
        </div>

        <div className="dp-bank-row">
          <div className="dp-bank-info">
            <Icon name="check" size={14}/>
            <span>Linked: <b>HDFC Bank (***4821)</b> · vikas.kumar@okhdfcbank</span>
          </div>
          <button 
            type="button" 
            className="dp-text-link"
            onClick={() => notify('Bank account details are verified by Ook Mart Fleet.')}
          >
            Edit UPI
          </button>
        </div>

        <div style={{marginTop: '10px'}}>
          <button 
            type="button" 
            className="primary wide" 
            style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px'}}
            onClick={() => go('Earnings')}
          >
            <Icon name="chart" size={16}/>
            <span>View Daywise & Monthly Earnings ➜</span>
          </button>
        </div>
      </div>

      {/* 4. Vehicle & KYC Documentation */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="bike" size={17}/>
            <span>Vehicle & Driving Compliance</span>
          </div>
          <span className="dp-pill blue">100% Verified</span>
        </div>

        <div className="dp-doc-list">
          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="bike" size={16}/></span>
              <div>
                <strong>{authVehicle || 'Hero Splendor Plus (HR-06-AB-1234)'}</strong>
                <small>Assigned delivery two-wheeler · White & Blue</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Verified</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="shield" size={16}/></span>
              <div>
                <strong>Driving License: DL-HR06-2021004921</strong>
                <small>Valid till 28 Nov 2036 · Transport / Motorcycle</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Active</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="check" size={16}/></span>
              <div>
                <strong>Commercial Insurance & Pollution (PUC)</strong>
                <small>National Insurance #NIC-9924-M · Valid till Nov 2027</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Valid</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="profile" size={16}/></span>
              <div>
                <strong>Identity & Background Check</strong>
                <small>Aadhaar UIDAI linked · Police verification cleared</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Passed</span>
          </div>
        </div>
      </div>

      {/* 5. Safety Gear & Fleet Kit */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="shield" size={17}/>
            <span>Safety Gear & Insurance Cover</span>
          </div>
          <span className="dp-pill green">Inspected</span>
        </div>

        <div className="dp-gear-grid">
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🎒</span>
            <div className="dp-gear-info">
              <strong>Ook Thermal Box #TB-884</strong>
              <small>Food-grade insulation</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🧥</span>
            <div className="dp-gear-info">
              <strong>Rain Poncho & Night Vest</strong>
              <small>High-vis neon reflective</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🛡️</span>
            <div className="dp-gear-info">
              <strong>₹5 Lakh Accidental Cover</strong>
              <small>Bharti AXA Fleet Policy</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">📱</span>
            <div className="dp-gear-info">
              <strong>Handlebar Phone Mount</strong>
              <small>Bike handlebar safe mount</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
        </div>
      </div>

      {/* 6. Shift & Working Zone */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="clock" size={17}/>
            <span>Shift & Zone Preferences</span>
          </div>
          <button 
            type="button" 
            className="dp-text-link"
            onClick={() => notify('Operating zone set to Model Town & Sector 11 Panipat.')}
          >
            Manage
          </button>
        </div>

        <div className="dp-pref-rows">
          <div className="dp-pref-row">
            <span>Operating Shift</span>
            <strong>Morning (07:30 AM – 03:30 PM)</strong>
          </div>
          <div className="dp-pref-row">
            <span>Assigned Sector</span>
            <strong>Model Town, Sector 11 & GT Road (Panipat)</strong>
          </div>
          <div className="dp-pref-row">
            <span>Max Delivery Radius</span>
            <strong>5.0 km operating radius</strong>
          </div>
          <div className="dp-pref-row">
            <span>GPS Navigation Mode</span>
            <strong>Google Maps (Two-Wheeler Route)</strong>
          </div>
        </div>
      </div>

      {/* 7. Rider Actions & Support Menu */}
      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="truck" size={17}/>
          <div>
            <strong>Active Deliveries & Dispatch Board</strong>
            <small>View pending pickup orders and navigation</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => go('Route')}>
          <Icon name="ruler" size={17}/>
          <div>
            <strong>Live Delivery Route Map & Navigation</strong>
            <small>View interactive city delivery routes and live turn navigation</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => go('Earnings')}>
          <Icon name="wallet" size={17}/>
          <div>
            <strong>Earnings & Payout Statements</strong>
            <small>Today's earnings, daywise history & monthly totals</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <a className="dp-menu-link" href="tel:+919812044521" onClick={() => notify('Calling Panipat Fleet Dispatcher hotline...')}>
          <Icon name="phone" size={17}/>
          <div>
            <strong>Fleet Manager Emergency Hotline (SOS)</strong>
            <small>Direct phone support for order issues or accidents</small>
          </div>
          <span className="dp-sos-pill">SOS Call</span>
        </a>

        <button type="button" onClick={() => setModal('Switch account')}>
          <Icon name="profile" size={17}/>
          <div>
            <strong>Switch Business Role / Account</strong>
            <small>Change between Customer, Shopkeeper, Delivery</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => go('Landing')}>
          <Icon name="home" size={17}/>
          <div>
            <strong>Welcome & Login Portal</strong>
            <small>Return to front gateway</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button 
          type="button" 
          className="dp-logout-btn"
          onClick={() => {
            loginWithRole('customer');
            go('Landing');
            notify('Logged out from Delivery Partner account.');
          }}
        >
          <Icon name="logout" size={17}/>
          <div>
            <strong>Log out of Delivery Partner Account</strong>
            <small>End session and return to guest mode</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>
      </div>

      <p className="account-demo">Ook Mart Delivery Fleet Partner App · Panipat v2.4</p>
    </section>
  ) : role === 'Shopkeeper' || role === 'Retail Shopkeeper' || role === 'Wholesale Shopkeeper' || role === 'Wholesaler / Distributor' ? (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">
            {role.startsWith('Whole') ? 'BA' : 'RS'}
          </span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{role.startsWith('Whole') ? (authName || 'Bharat Aggarwal') : (authName || 'Ramesh Sharma')}</h1>
              <span className="mp-verified-badge"><Icon name="shield" size={12}/> Business Verified</span>
            </div>
            <p className="mp-sub">
              <span>{role.startsWith('Whole') ? '📦 Bharat Wholesale Traders' : '🏪 Sharma General Store'}</span>
            </p>
            <div className="mp-hub-tag">
              <Icon name="pin" size={12}/> {role.startsWith('Whole') ? 'GT Road, Panipat · GST: 06BBBBB1111B1Z2' : 'Model Town, Panipat · GST: 06AAAAA0000A1Z5'}
            </div>
          </div>
        </div>
      </div>

      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val">₹{role.startsWith('Whole') ? '1,84,000' : '24,580'}</div>
          <div className="dp-score-lbl">Today's Sales</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{role.startsWith('Whole') ? '42' : '28'}</div>
          <div className="dp-score-lbl">Active Orders</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{role.startsWith('Whole') ? '86' : '342'}</div>
          <div className="dp-score-lbl">Products</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val gold"><span>★</span> 4.8</div>
          <div className="dp-score-lbl">Rating</div>
        </div>
      </div>

      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="chart" size={17}/>
          <div>
            <strong>Store Dashboard & Orders</strong>
            <small>Manage inventory, orders and store revenue</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => setModal('Add product')}>
          <Icon name="plus" size={17}/>
          <div>
            <strong>Add New Product to Catalogue</strong>
            <small>Upload items, update prices & stock</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => setModal('Switch account')}>
          <Icon name="shop" size={17}/>
          <div>
            <strong>Switch Business Role / Account</strong>
            <small>Customer, Shopkeeper, Delivery Partner</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button type="button" onClick={() => go('Landing')}>
          <Icon name="home" size={17}/>
          <div>
            <strong>Welcome & Login Portal</strong>
            <small>Return to front gateway</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>

        <button 
          type="button" 
          className="dp-logout-btn"
          onClick={() => {
            loginWithRole('customer');
            go('Landing');
            notify('Logged out of merchant account.');
          }}
        >
          <Icon name="logout" size={17}/>
          <div>
            <strong>Log out of Store Account</strong>
            <small>End session and return to guest mode</small>
          </div>
          <Icon name="chevron" size={16}/>
        </button>
      </div>

      <p className="account-demo">Ook Mart Merchant Portal · Panipat v2.4</p>
    </section>
  ) : (
    <CustomerProfileView
      customerName={authName || 'Ananya Sharma'}
      onOpenQr={() => setModal('Customer QR')}
      onReorder={(items) => { items.forEach(it => { for (let i = 0; i < it.qty; i++) add(it.name); }); go('Cart'); }}
      onCompareWithAi={() => go('Smart Cart AI')}
      notify={notify}
      onLogout={() => { loginWithRole('customer'); go('Landing'); notify('Logged out. Welcome to Ook Mart!'); }}
    />
  )
)}
 <footer><span className="footer-brand"><Icon name="shop" size={16}/> A little local makes a big difference.</span><span>Made for your neighbourhood. Made for you.</span><span><Icon name="shield" size={14}/> Secure & trusted</span></footer></main></>)}</div>
 {page!=='Landing'&&page!=='Auth'&&page!=='Cart'&&count>0&&<button className="mobile-cart" onClick={()=>go('Cart')}><span className="cart-count"><Icon name="bag" size={18}/>{count}</span><span><strong>{count} {count===1?'item':'items'} in your basket</strong><small>₹{total} · {total>=199?'Free delivery unlocked':'Fresh from your local shop'}</small></span><b>View basket</b><Icon name="arrow" size={17}/></button>}
 {page!=='Landing'&&page!=='Auth'&&<nav className="mobile-bottom-nav" aria-label="Main navigation">{
  (role === 'Delivery Guy' ? [
    ['truck','Discover','Deliveries'],
    ['ruler','Route','Map Route'],
    ['wallet','Earnings','Earnings'],
    ['profile','Account','Profile']
  ] : role === 'Shopkeeper' || role === 'Wholesale Shopkeeper' ? [
    ['chart','Discover','Dashboard'],
    ['bag','Discover','Orders'],
    ['shop','Nearby shops','Catalogue'],
    ['profile','Account','Store']
  ] : [
    ['home','Discover','Home'],
    ['search','Search','Explore'],
    ['spark','Smart Cart AI','AI Basket'],
    ['bag','Cart','Cart'],
    ['profile','Account','Profile'],
  ]).map(([icon,target,label])=><button key={label} aria-current={page===target?'page':undefined} className={(page===target?'active ':'')+(target==='Smart Cart AI'?'smart-tab':'')} onClick={()=>{
    if (target === 'Distance Calculator') {
      setCalcShop(selectedShop || shops[0]);
      setModal('Distance Calculator');
    } else {
      go(target);
    }
  }}><span>{target==='Smart Cart AI'?<img src="/ook-mart-logo.svg" alt="Smart Cart" className="smart-cart-nav-logo"/>:<Icon name={icon} size={22}/>}</span><small>{label}</small>{page===target&&<i/>}</button>)}</nav>}
 {page!=='Landing'&&page!=='Auth'&&page!=='Cart'&&<button className="assistant-fab" onClick={()=>setModal('Your local shopping assistant')}><span className="fab-mascot-badge"><img src="/ook-mart-logo.svg" alt="" /></span><span>Ask Ook AI</span></button>}
 {toast&&<div className="toast"><Icon name="check" size={18}/>{toast}</div>}
 {modal&&modal!=='Add product'&&<div className="modal-backdrop" onClick={()=>setModal('')}><section className="modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setModal('')} aria-label="Close">×</button><span className="modal-icon"><Icon name={modal==='Your basket'?'bag':modal==='Distance Calculator'?'ruler':modal==='Delivery location'||modal==='Location Permission'?'pin':'spark'} size={26}/></span><h2>{modal}</h2>
 {modal==='Switch account'?<><p>One neighbourhood. Many ways to belong.</p><div className="account-options">{([['Customer','customer','bag','Personal account','Shop local with Smart Cart AI'],['Shopkeeper','shopkeeper','shop','Sharma General Store','Manage store inventory & orders'],['Delivery Guy','delivery guy','truck','Panipat Fleet Partner','Pick up orders & deliver to neighbours'],['Wholesale Shopkeeper','wholesale shopkeeper','chart','Bharat Wholesale Traders','Supply bulk goods to retail shops']] as const).map(([label,rKey,icon,sub,desc])=><button className={role===label?'selected':''} onClick={()=>{loginWithRole(rKey as any);setModal('')}} key={label}><Icon name={icon}/><span><strong>{label}</strong><small>{sub} · {desc}</small></span><Icon name="chevron" size={16}/></button>)}</div><div style={{marginTop:'12px',textAlign:'center'}}><button type="button" className="outline wide" onClick={()=>{setModal('');go('Landing');}}><Icon name="home" size={15}/> <span>Go to Welcome & Login Page</span></button></div><small className="muted">Interactive demo accounts for all 4 roles. 1-tap switch.</small></>:
 modal==='Your basket'?<>{count?products.filter(p=>cart[p.name]).map(p=><div className="basket-line" key={p.name}><img src={photo(p.img,100)} alt=""/><div><strong>{p.name}</strong><small>{p.size} × {cart[p.name]}</small></div><strong>₹{p.price*cart[p.name]}</strong><button className="remove" aria-label={`Remove ${p.name}`} onClick={()=>setCart(c=>({...c,[p.name]:Math.max(0,(c[p.name]||0)-1)}))}>−</button></div>):<p>Your basket is ready for something local. Add a few essentials to begin.</p>}<div className="total"><span>Item total</span><strong>₹{total}</strong></div><div className="total"><span>Delivery</span><strong>{total>=199?'Free':'₹20'}</strong></div>{count>0&&<><div className="total grand"><strong>Total</strong><strong>₹{total+(total>=199?0:20)}</strong></div><p className="muted">Delivering to {address}. Order is saved to live SQLite database.</p><button className="primary wide" onClick={async ()=>{setOrdered(true);const items=Object.keys(cart).filter(k=>cart[k]>0).map(k=>({name:k,qty:cart[k],price:products.find(p=>p.name===k)?.price||0}));await saveOrderToDatabase({customer_name:'Ananya Sharma',shop_name:selectedShop.name,address,total:total+(total>=199?0:20),items,lat:userLocation?.lat,lng:userLocation?.lng});setCart({});setModal('');go('My orders');notify('Demo order placed & saved to database!');}}>Place demo order <Icon name="arrow" size={17}/></button></>}</>:
 modal==='Location Permission'?<div className="location-permission-modal">
    <div className="perm-modal-icon">📍</div>
    <h3>GPS Permission & Panipat Location</h3>
    <p>Mobile browsers (Chrome / Safari) require an HTTPS connection to prompt for native GPS permissions over local Wi-Fi. Your app is locked to <strong>Panipat, Haryana</strong> (never routed to Delhi).</p>

    <div className="perm-options-box">
      <div className="perm-option-card">
        <strong>Option 1: Quick Panipat Locality Selector</strong>
        <p>Tap your area below to calculate instant distances to all 5 shops:</p>
        <div className="quick-sector-grid">
          {panipatPresets.map(p => (
            <button
              key={p.name}
              type="button"
              className="quick-sector-btn"
              onClick={() => {
                updateLocationAndShops({ lat: p.lat, lng: p.lng }, p.name, 10, true);
                setModal('');
                notify(`📍 Location set to ${p.name}`);
              }}
            >
              <b>{p.name.split(',')[0]}</b>
              <small>{p.landmark}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="perm-option-card">
        <strong>Option 2: Native Device GPS (Expo Go / Capacitor)</strong>
        <p>Open the app in Expo Go or as an installed APK to enable continuous native GPS with accuracy down to ±5 meters.</p>
      </div>
    </div>

    <button type="button" className="primary wide" onClick={() => { setModal(''); requestLiveLocation(); }}>
      <Icon name="locate" size={16}/> Retry Browser GPS Permission
    </button>
 </div>:
 modal==='Distance Calculator'?<div className="distance-calc-container">
    <div className="calc-hero-badge">
      <div className={`live-pulse-dot ${isGpsActive ? 'active' : ''}`}/>
      <div>
        <strong>{isGpsActive ? 'Live GPS Location' : 'Current Origin (Panipat)'}</strong>
        <p>{address} ({userLocation.lat.toFixed(4)}°, {userLocation.lng.toFixed(4)}°){gpsAccuracy ? ` · ±${Math.round(gpsAccuracy)}m accuracy` : ''}{gpsLockTime ? ` · ${gpsLockTime}` : ''}</p>
      </div>
      <button
        style={{marginLeft:'auto',background:'#285c3c',color:'#fff',fontSize:'10px',padding:'6px 10px',borderRadius:'7px',border:0,cursor:'pointer'}}
        onClick={requestLiveLocation}
        disabled={isLocating}
      >
        {isLocating ? 'Locating...' : '📍 Refresh GPS'}
      </button>
    </div>

    <div className="calc-section-label">Select Destination Shop (Panipat)</div>
    <div className="shop-selector-scroll">
      {shops.map(s => <button
        key={s.name}
        className={`shop-pill ${calcShop.name === s.name ? 'active' : ''}`}
        onClick={() => { setCalcShop(s); setSimulatedKm(null); }}
      >
        <span>{s.name.split(' ')[0]}</span>
        <small>({s.distance} km)</small>
      </button>)}
    </div>

    <div className="distance-metric-cards">
      <div className="metric-card highlight">
        <span className="metric-val">{activeRoadKm} km</span>
        <span className="metric-sub">Est. Road Distance</span>
      </div>
      <div className="metric-card">
        <span className="metric-val">{activeStraightKm} km</span>
        <span className="metric-sub">Straight Line (Haversine)</span>
      </div>
    </div>

    <div className="calc-section-label">Estimated Travel Time</div>
    <div className="travel-mode-tabs">
      <button className={`travel-mode-tab ${travelMode==='bike'?'active':''}`} onClick={()=>setTravelMode('bike')}>
        <Icon name="bike" size={15}/> 2-Wheeler ({bikeMins} min)
      </button>
      <button className={`travel-mode-tab ${travelMode==='car'?'active':''}`} onClick={()=>setTravelMode('car')}>
        <Icon name="car" size={15}/> Car/Auto ({drivingMins} min)
      </button>
      <button className={`travel-mode-tab ${travelMode==='walk'?'active':''}`} onClick={()=>setTravelMode('walk')}>
        <Icon name="walk" size={15}/> Walk ({walkingMins} min)
      </button>
    </div>

    <div className="delivery-rule-card">
      <Icon name="truck" size={24}/>
      <div>
        <strong>Doorstep Delivery from {calcShop.name}</strong>
        <p>Estimated Arrival: <b>~{deliveryEta} mins</b> (10m prep + {bikeMins}m route transit)</p>
        <span className="delivery-rule-badge">
          {deliveryFee === 0 ? '🎉 Free Delivery Unlocked' : `Delivery Fee: ₹${deliveryFee} (Free above ₹${activeRoadKm <= 2.2 ? 199 : activeRoadKm <= 5 ? 299 : 499})`}
        </span>
        {calcShop.phone && (
          <div style={{marginTop:'6px'}}>
            <a href={`tel:${calcShop.phone}`} style={{fontSize:'10px',color:'#285c3c',fontWeight:700,textDecoration:'none',display:'inline-flex',alignItems:'center',gap:'4px'}}>
              <Icon name="phone" size={11}/> Call Store: {calcShop.phone}
            </a>
          </div>
        )}
      </div>
    </div>

    <div className="distance-slider-box">
      <div className="slider-header">
        <span>Interactive Distance Simulator</span>
        <b>{activeRoadKm} km</b>
      </div>
      <input
        type="range"
        min="0.5"
        max="15.0"
        step="0.1"
        className="distance-slider-input"
        value={activeRoadKm}
        onChange={(e) => setSimulatedKm(parseFloat(e.target.value))}
      />
      <div className="slider-scale">
        <span>0.5 km (Hyperlocal)</span>
        <span>7.5 km (City)</span>
        <span>15 km (Outskirts)</span>
      </div>
      {simulatedKm !== null && <button
        style={{marginTop:'8px',background:'none',border:0,color:'#285c3c',fontSize:'10px',fontWeight:700,cursor:'pointer'}}
        onClick={() => setSimulatedKm(null)}
      >
        ↺ Reset to Live GPS Distance ({realRouteEstimate?.roadDistanceKm} km)
      </button>}
    </div>

    <div className="calc-section-label">All 5 Panipat Shops By Proximity</div>
    <div className="shops-distance-matrix">
      {shops.map((s, idx) => {
        const est = calculateRouteEstimate(userLocation, { lat: s.lat, lng: s.lng }, total);
        return (
          <div
            key={s.name}
            className={`matrix-shop-row ${calcShop.name === s.name ? 'selected' : ''}`}
            onClick={() => { setCalcShop(s); setSimulatedKm(null); }}
          >
            <div className="matrix-shop-left">
              <strong>{idx + 1}. {s.name}</strong>
              <small>{s.landmark ? `${s.landmark} · ` : ''}{s.address.split(',')[1] || s.address.split(',')[0]}</small>
              {s.owner && <small style={{color:'#678058',fontSize:'9px',marginTop:'2px',display:'block'}}>Owner: {s.owner} · {s.timing}</small>}
            </div>
            <div className="matrix-shop-right">
              <span className="matrix-shop-dist">{est.roadDistanceKm} km</span>
              <div className="matrix-shop-time">~{est.deliveryTimeEstimateMins}m delivery</div>
            </div>
          </div>
        );
      })}
    </div>

    <a
      className="maps-nav-btn"
      href={`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${calcShop.lat},${calcShop.lng}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon name="navigation" size={16}/>
      <span>Open Directions in Google Maps</span>
    </a>

    <button
      className="primary wide"
      style={{marginTop:'4px'}}
      onClick={() => {
        setSelectedShop(calcShop);
        setModal('');
        go('Shop');
      }}
    >
      Shop at {calcShop.name} <Icon name="arrow" size={16}/>
    </button>
  </div>:
  modal==='Delivery location'?<div className="location-modal-body">
     <div className="live-location-banner">
       <div className="live-indicator-dot"/>
       <div>
         <strong>Live Location Active</strong>
         <p>{address} {liveCoords ? `(${liveCoords.lat.toFixed(4)}°, ${liveCoords.lng.toFixed(4)}°)` : 'Panipat, Haryana'}</p>
       </div>
     </div>
     <button
       type="button"
       className="primary wide live-locate-btn"
       onClick={()=>{ requestLiveLocation(); setModal(''); }}
       disabled={isLocating}
     >
       <Icon name="pin" size={18}/>
       {isLocating ? 'Detecting GPS coordinates...' : '📍 Use Current Live Location (GPS)'}
     </button>
     <div className="divider-or"><span>OR SELECT PANIPAT LOCALITY</span></div>
     <div className="panipat-presets">
       {panipatPresets.map(p=><button
         key={p.name}
         type="button"
         className={`preset-area-card ${address.includes(p.name.split(',')[0]) ? 'active' : ''}`}
         onClick={()=>{
           updateLocationAndShops({ lat: p.lat, lng: p.lng }, p.name, 10, true);
           setModal('');
           notify(`Location set to ${p.name}`);
         }}
       >
         <span className="preset-icon"><Icon name="shop" size={18}/></span>
         <div className="preset-info">
           <strong>{p.name}</strong>
           <small>{p.desc} · Landmark: {p.landmark} (PIN {p.pincode})</small>
         </div>
         <Icon name="arrow" size={15}/>
       </button>)}
     </div>
     <button
       type="button"
       className="outline wide"
       style={{marginBottom:'14px',display:'flex',alignItems:'center',justifyContent:'center',gap:'6px'}}
       onClick={()=>{ setCalcShop(selectedShop || shops[0]); setModal('Distance Calculator'); }}
     >
       <Icon name="ruler" size={16}/>
       <span>Open Distance & Route Calculator</span>
     </button>
     <form onSubmit={e=>{e.preventDefault();setModal('');notify('Custom location saved')}}>
       <label>Custom neighbourhood address
         <input className="field" value={address} onChange={e=>setAddress(e.target.value)} required/>
       </label>
       <button className="outline wide">Save location</button>
     </form>
   </div>:
 products.some(p=>p.name===modal)?(()=>{const p=products.find(p=>p.name===modal)!;return <><img className="detail-product" src={photo(p.img,500)} alt={p.name}/><p>{p.brand} · {p.size} · ₹{p.price}</p><div className="evidence-box"><Icon name="shield"/><p><strong>Quality evidence: insufficient</strong><br/>Sample product information. Manufacturer specifications and independent test results have not been verified. Brand reputation is separate from product quality.</p></div><p className="muted">Packaging condition is confirmed on delivery. Shop rating reflects shop service, not product quality. No live recall data is available in this prototype.</p><button className="primary wide" onClick={()=>{add(p.name);notify('Added to your basket')}}>Add to basket · ₹{p.price}</button></>})():
 modal==='Add to shopping list'?<form onSubmit={e=>{e.preventDefault();notify('Item added to your demo list');setModal('')}}><p>Keep your everyday essentials in one place.</p><label>Product name<input className="field" placeholder="e.g. Toor dal" required/></label><label>Quantity<input className="field" placeholder="e.g. 1 kg" required/></label><button className="primary wide">Add item</button></form>:
 modal==='Your local shopping assistant'?<><p>Your helpful shortcut to a better local basket.</p><div className="assistant-message">Hello, Ananya. Planning your weekly shop? Ook Mart AI can help you compare your essentials across nearby shops, with transparent prices and explained recommendations.</div><button className="outline wide" onClick={()=>{go('Smart Cart AI');setModal('')}}><img src="/ook-mart-logo.svg" alt="" className="btn-mascot-inline"/>Compare with Smart Cart <Icon name="arrow" size={16}/></button><small className="muted">Demo assistant · Uses illustrative local inventory.</small></>:
 modal==='Customer QR'?<CustomerQrModal customerName={authName || 'Ananya Sharma'} onClose={()=>setModal('')} onSimulateScanSuccess={(msg)=>notify(msg)}/>:
 modal==='Notifications'?<><div className="basket-line"><Icon name="gift"/><div><strong>Your local loyalty is adding up.</strong><small>You have 240 Ook Points ready to use.</small></div></div><div className="basket-line"><Icon name="shop"/><div><strong>Fresh arrivals at Sharma General Store</strong><small>Your daily essentials are back in stock.</small></div></div></>:
 modal==='Shop information'?<><ShopMap name={selectedShop.name}/><p>Open daily, 7 am – 10 pm<br/>Delivery: {selectedShop.fee} · Minimum order ₹{selectedShop.min}<br/>Store pickup available.</p></>:
 <><p>{modal==='Help & support'?'Need a hand? We’re here for your neighbourhood.':"Behind every local shop is a familiar face, a family, and a neighbourhood that thrives together."}</p><div className="evidence-box"><Icon name="shop" size={24}/><p>{modal==='Help & support'?'For order questions, contact your local shop. For platform support, email help@ookmart.com. This is an interactive prototype.':'Discover nearby businesses, compare your basket fairly, and turn everyday essentials into everyday impact.'}</p></div><button className="primary wide" onClick={()=>{setModal('');go('Nearby shops')}}>Explore your neighbourhood <Icon name="arrow" size={16}/></button></>}
 </section></div>}
  {modal==='Add product' && <AddProductModal onClose={()=>setModal('')} onProductAdded={(newP)=>{ setProducts(prev => [newP, ...prev]); notify(`Added ${newP.name} with auto-enriched quality!`); }} notify={notify} />}
  {qualityModalProduct && <ProductQualityModal productName={qualityModalProduct} onClose={()=>setQualityModalProduct(null)} onAddToCart={(n)=>add(n)}/>}
</div>
}
