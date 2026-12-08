import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { panipatPresets, saveOrderToDatabase } from '../data/shopDatabase';
import CustomerQrModal from '../roles/customer/components/CustomerQrModal';
import ProductQualityModal from '../roles/customer/components/ProductQualityModal';
import AddProductModal from '../roles/shopkeeper/components/AddProductModal';
import { DeliveryLocationModal } from './DeliveryLocationModal';
import { DistanceCalculatorModal } from './DistanceCalculatorModal';
import { Icon } from './Icon';
import { photo } from './media';
import ShopMap from './ShopMap';

export function AppModals() {
  const { t } = useI18n();
  const {
    modal,
    setModal,
    role,
    loginWithRole,
    switchHeldRole,
    authRoles,
    isAuthenticated,
    go,
    count,
    products,
    setProducts,
    cart,
    setCart,
    total,
    address,
    setOrdered,
    selectedShop,
    userLocation,
    notify,
    updateLocationAndShops,
    requestLiveLocation,
    add,
    authName,
    qualityModalProduct,
    setQualityModalProduct,
  } = useAppContext();

  return (
    <>
      {modal && modal !== 'Add product' && (
        <div className="modal-backdrop" onClick={() => setModal('')}>
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setModal('')} aria-label="Close">×</button>
            <span className="modal-icon">
              <Icon
                name={
                  modal === 'Your basket'
                    ? 'bag'
                    : modal === 'Distance Calculator'
                      ? 'ruler'
                      : modal === 'Delivery location' || modal === 'Location Permission'
                        ? 'pin'
                        : 'spark'
                }
                size={26}
              />
            </span>
            <h2>{modal === 'Switch account' ? t('modal.switchTitle') : modal}</h2>
            {modal === 'Switch account' ? (
              <>
                <p>{t('modal.switchSub')}</p>
                <div className="account-options">
                  {([
                    [t('role.customer'), 'customer', 'bag', t('modal.switchCustomerSub'), t('modal.switchCustomerDesc')],
                    [t('role.shopkeeper'), 'shopkeeper', 'shop', t('modal.switchShopkeeperSub'), t('modal.switchShopkeeperDesc')],
                    [t('role.driver'), 'driver', 'truck', t('modal.switchDriverSub'), t('modal.switchDriverDesc')],
                    [t('role.wholesaler'), 'wholesaler', 'chart', t('modal.switchWholesalerSub'), t('modal.switchWholesalerDesc')],
                  ] as const)
                    .filter(([, rKey]) => (isAuthenticated && !import.meta.env.DEV ? authRoles.includes(rKey) : true))
                    .map(([label, rKey, icon, sub, desc]) => {
                      const canSwitchHeld = isAuthenticated && authRoles.includes(rKey);
                      return (
                        <button
                          className={role === rKey ? 'selected' : ''}
                          onClick={() => {
                            if (canSwitchHeld) {
                              void switchHeldRole(rKey);
                            } else if (import.meta.env.DEV) {
                              void loginWithRole(rKey);
                            } else {
                              go('Auth');
                            }
                            setModal('');
                          }}
                          key={rKey}
                        >
                          <Icon name={icon} />
                          <span>
                            <strong>{label}</strong>
                            <small>{sub} · {desc}</small>
                          </span>
                          <Icon name="chevron" size={16} />
                        </button>
                      );
                    })}
                </div>
                <div style={{ marginTop: '12px', textAlign: 'center' }}>
                  <button type="button" className="outline wide" onClick={() => { setModal(''); go('Landing'); }}>
                    <Icon name="home" size={15} /> <span>{t('modal.goLandingBtn')}</span>
                  </button>
                </div>
                <small className="muted">
                  {import.meta.env.DEV ? t('modal.switchFootDev') : t('modal.switchFootProd')}
                </small>
              </>
            ) : modal === 'Your basket' ? (
              <>
                {count ? (
                  products.filter((p) => cart[p.name]).map((p) => (
                    <div className="basket-line" key={p.id || p.name}>
                      <img src={photo(p.img, 100)} alt="" />
                      <div><strong>{p.name}</strong><small>{p.size} × {cart[p.name]}</small></div>
                      <strong>₹{p.price * cart[p.name]}</strong>
                      <button
                        className="remove"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => setCart((c) => ({ ...c, [p.name]: Math.max(0, (c[p.name] || 0) - 1) }))}
                      >−</button>
                    </div>
                  ))
                ) : (
                  <p>Your basket is ready for something local. Add a few essentials to begin.</p>
                )}
                <div className="total"><span>Item total</span><strong>₹{total}</strong></div>
                <div className="total"><span>Delivery</span><strong>{total >= 199 ? 'Free' : '₹20'}</strong></div>
                {count > 0 && (
                  <>
                    <div className="total grand"><strong>Total</strong><strong>₹{total + (total >= 199 ? 0 : 20)}</strong></div>
                    <p className="muted">Delivering to {address}. Order is saved to live SQLite database.</p>
                    <button
                      className="primary wide"
                      onClick={async () => {
                        setOrdered(true);
                        const items = Object.keys(cart)
                          .filter((k) => cart[k] > 0)
                          .map((k) => ({ name: k, qty: cart[k], price: products.find((p) => p.name === k)?.price || 0 }));
                        await saveOrderToDatabase({
                          customer_name: 'Ananya Sharma',
                          shop_name: selectedShop.name,
                          address,
                          total: total + (total >= 199 ? 0 : 20),
                          items,
                          lat: userLocation?.lat,
                          lng: userLocation?.lng,
                        });
                        setCart({});
                        setModal('');
                        go('My orders');
                        notify('Demo order placed & saved to database!');
                      }}
                    >
                      Place demo order <Icon name="arrow" size={17} />
                    </button>
                  </>
                )}
              </>
            ) : modal === 'Location Permission' ? (
              <div className="location-permission-modal">
                <div className="perm-modal-icon">📍</div>
                <h3>GPS Permission & Panipat Location</h3>
                <p>Mobile browsers (Chrome / Safari) require an HTTPS connection to prompt for native GPS permissions over local Wi-Fi. Your app is locked to <strong>Panipat, Haryana</strong> (never routed to Delhi).</p>
                <div className="perm-options-box">
                  <div className="perm-option-card">
                    <strong>Option 1: Quick Panipat Locality Selector</strong>
                    <p>Tap your area below to calculate instant distances to all 5 shops:</p>
                    <div className="quick-sector-grid">
                      {panipatPresets.map((p) => (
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
                  <Icon name="locate" size={16} /> Retry Browser GPS Permission
                </button>
              </div>
            ) : modal === 'Distance Calculator' ? (
              <DistanceCalculatorModal />
            ) : modal === 'Delivery location' ? (
              <DeliveryLocationModal />
            ) : products.some((p) => p.name === modal) ? (
              (() => {
                const p = products.find((p) => p.name === modal)!;
                return (
                  <>
                    <img className="detail-product" src={photo(p.img, 500)} alt={p.name} />
                    <p>{p.brand} · {p.size} · ₹{p.price}</p>
                    <div className="evidence-box">
                      <Icon name="shield" />
                      <p><strong>Quality evidence: insufficient</strong><br />Sample product information. Manufacturer specifications and independent test results have not been verified. Brand reputation is separate from product quality.</p>
                    </div>
                    <p className="muted">Packaging condition is confirmed on delivery. Shop rating reflects shop service, not product quality. No live recall data is available in this prototype.</p>
                    <button className="primary wide" onClick={() => { add(p.name); notify('Added to your basket'); }}>Add to basket · ₹{p.price}</button>
                  </>
                );
              })()
            ) : modal === 'Add to shopping list' ? (
              <form onSubmit={(e) => { e.preventDefault(); notify('Item added to your demo list'); setModal(''); }}>
                <p>Keep your everyday essentials in one place.</p>
                <label>Product name<input className="field" placeholder="e.g. Toor dal" required /></label>
                <label>Quantity<input className="field" placeholder="e.g. 1 kg" required /></label>
                <button className="primary wide">Add item</button>
              </form>
            ) : modal === 'Your local shopping assistant' ? (
              <>
                <p>Your helpful shortcut to a better local basket.</p>
                <div className="assistant-message">Hello, Ananya. Planning your weekly shop? Ook Mart AI can help you compare your essentials across nearby shops, with transparent prices and explained recommendations.</div>
                <button className="outline wide" onClick={() => { go('Smart Cart AI'); setModal(''); }}>
                  <img src="/ook-mart-logo.svg" alt="" className="btn-mascot-inline" />Compare with Smart Cart <Icon name="arrow" size={16} />
                </button>
                <small className="muted">Demo assistant · Uses illustrative local inventory.</small>
              </>
            ) : modal === 'Customer QR' ? (
              <CustomerQrModal customerName={authName || 'Ananya Sharma'} onClose={() => setModal('')} onSimulateScanSuccess={(msg) => notify(msg)} />
            ) : modal === 'Notifications' ? (
              <>
                <div className="basket-line"><Icon name="gift" /><div><strong>Your local loyalty is adding up.</strong><small>You have 240 Ook Points ready to use.</small></div></div>
                <div className="basket-line"><Icon name="shop" /><div><strong>Fresh arrivals at Sharma General Store</strong><small>Your daily essentials are back in stock.</small></div></div>
              </>
            ) : modal === 'Shop information' ? (
              <>
                <ShopMap name={selectedShop.name} />
                <p>Open daily, 7 am – 10 pm<br />Delivery: {selectedShop.fee} · Minimum order ₹{selectedShop.min}<br />Store pickup available.</p>
              </>
            ) : (
              <>
                <p>{modal === 'Help & support' ? 'Need a hand? We’re here for your neighbourhood.' : 'Behind every local shop is a familiar face, a family, and a neighbourhood that thrives together.'}</p>
                <div className="evidence-box">
                  <Icon name="shop" size={24} />
                  <p>{modal === 'Help & support' ? 'For order questions, contact your local shop. For platform support, email help@ookmart.com. This is an interactive prototype.' : 'Discover nearby businesses, compare your basket fairly, and turn everyday essentials into everyday impact.'}</p>
                </div>
                <button className="primary wide" onClick={() => { setModal(''); go('Nearby shops'); }}>Explore your neighbourhood <Icon name="arrow" size={16} /></button>
              </>
            )}
          </section>
        </div>
      )}
      {modal === 'Add product' && (
        <AddProductModal
          onClose={() => setModal('')}
          onProductAdded={(newP) => { setProducts((prev) => [newP, ...prev]); notify(`Added ${newP.name} with auto-enriched quality!`); }}
          notify={notify}
        />
      )}
      {qualityModalProduct && (
        <ProductQualityModal productName={qualityModalProduct} onClose={() => setQualityModalProduct(null)} onAddToCart={(n) => add(n)} />
      )}
    </>
  );
}
