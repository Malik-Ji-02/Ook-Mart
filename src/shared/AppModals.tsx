import { useState } from 'react';
import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchProductsFromApi, fetchShopsFromApi, panipatPresets } from '../data/shopDatabase';
import { addHouseholdListItemApi, createHouseholdListApi, fetchHouseholdListsApi } from '../data/intelligenceApi';
import CustomerQrModal from '../roles/customer/components/CustomerQrModal';
import ProductQualityModal from '../roles/customer/components/ProductQualityModal';
import AddProductModal from '../roles/shopkeeper/components/AddProductModal';
import { Button, Modal, TextField } from '../ui';
import { DeliveryLocationModal } from './DeliveryLocationModal';
import { DistanceCalculatorModal } from './DistanceCalculatorModal';
import { Icon } from './Icon';
import { resolveProductPhotoSrc } from './media';
import ShopMap from './ShopMap';

export function AppModals() {
  const { t, formatRupees } = useI18n();
  const {
    modal,
    setModal,
    go,
    count,
    products,
    setProducts,
    setShops,
    cart,
    cartMeta,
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
  const [savingListItem, setSavingListItem] = useState(false);

  async function saveListItem(form: HTMLFormElement) {
    const data = new FormData(form);
    const itemLabel = String(data.get('product') || '').trim();
    const sizeLabel = String(data.get('quantity') || '').trim();
    if (!itemLabel || !sizeLabel) return;
    setSavingListItem(true);
    try {
      const { lists } = await fetchHouseholdListsApi();
      const list = lists[0] || (await createHouseholdListApi('Shopping list')).list;
      await addHouseholdListItemApi(list.id, { itemLabel, sizeLabel, qty: 1 });
      notify('Item saved to your shopping list.');
      setModal('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save the list item.');
    } finally {
      setSavingListItem(false);
    }
  }

  return (
    <>
      {modal && modal !== 'Add product' && modal !== 'Customer QR' && (
        <Modal onClose={() => setModal('')} title={modal}>
            {modal === 'Your basket' ? (
              <>
                {count ? (
                  Object.keys(cart).filter((name) => cart[name] > 0).map((name) => cartMeta[name] || products.find((p) => p.name === name)).filter((p): p is NonNullable<typeof p> => Boolean(p)).map((p) => (
                    <div className="basket-line" key={p.id || p.name}>
                      <img src={resolveProductPhotoSrc(p, 100)} alt="" />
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
                  <p>{t('cart.emptyBody')}</p>
                )}
                <div className="total"><span>{t('pos.subtotal')}</span><strong>{formatRupees(total)}</strong></div>
                {count > 0 && (
                  <>
                    <p className="muted">{t('cart.modalCheckoutHint', { address })}</p>
                    <button
                      className="primary wide"
                      onClick={() => {
                        setModal('');
                        go('Cart');
                      }}
                    >
                      {t('cart.goCheckoutBtn')} <Icon name="arrow" size={17} />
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
                    <p>Choose an approximate area to search nearby shops:</p>
                    <div className="quick-sector-grid">
                      {panipatPresets.map((p) => (
                        <button
                          key={p.name}
                          type="button"
                          className="quick-sector-btn"
                          onClick={() => {
                            updateLocationAndShops({ lat: p.lat, lng: p.lng }, `${p.name} (approximate)`, undefined, false);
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
                    <img className="detail-product" src={resolveProductPhotoSrc(p, 500)} alt={p.name} />
                    <p>{p.brand} · {p.size} · ₹{p.price}</p>
                    <div className="evidence-box">
                      <Icon name="shield" />
                      <p><strong>Quality evidence</strong><br />Check the catalog quality panel and the package label for available evidence. Independent testing is not confirmed here.</p>
                    </div>
                    <p className="muted">Packaging condition is confirmed on delivery. Shop rating reflects shop service, not product quality. No live recall data is available in this prototype.</p>
        <button className="primary wide" disabled={p.inStock === false} onClick={() => { add(p.name, p); notify('Added to your basket'); }}>Add to basket · ₹{p.price}</button>
                  </>
                );
              })()
            ) : modal === 'Add to shopping list' ? (
              <form className="ui-stack ui-stack--md" onSubmit={(e) => { e.preventDefault(); void saveListItem(e.currentTarget); }}>
                <p>Keep your everyday essentials in one place.</p>
                <TextField label="Product name" name="product" required />
                <TextField label="Quantity or pack size" name="quantity" required />
                <Button type="submit" variant="primary" fullWidth disabled={savingListItem}>Add item</Button>
              </form>
            ) : modal === 'Your local shopping assistant' ? (
              <>
                <p>Compare your basket against current shop catalogue and inventory data.</p>
                <div className="assistant-message">Ook Mart Smart Cart can compare the products and prices currently available from connected shops.</div>
                <Button variant="secondary" fullWidth onClick={() => { go('Smart Cart AI'); setModal(''); }}>
                  <img src="/ook-mart-logo.svg" alt="" className="btn-mascot-inline" />Compare with Smart Cart <Icon name="arrow" size={16} />
                </Button>
              </>
            ) : modal === 'Notifications' ? (
              <div className="ui-card ui-text-muted">Live notifications are not connected yet.</div>
            ) : modal === 'Shop information' ? (
              selectedShop ? (
                <>
                  <ShopMap name={selectedShop.name} lat={selectedShop.lat} lng={selectedShop.lng} address={selectedShop.address} />
                  <p>{selectedShop.name}<br />{selectedShop.address}<br />Delivery: {selectedShop.fee} · Minimum order {formatRupees(selectedShop.min)}</p>
                </>
              ) : <div className="ui-card ui-text-muted">Shop details are unavailable until the live shop directory loads.</div>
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
        </Modal>
      )}
      {modal === 'Customer QR' && (
        <CustomerQrModal customerName={authName || 'Customer'} onClose={() => setModal('')} onSimulateScanSuccess={(msg) => notify(msg)} />
      )}
      {modal === 'Add product' && (
        <AddProductModal
          onClose={() => setModal('')}
          onProductAdded={() => { void fetchProductsFromApi().then(setProducts); void fetchShopsFromApi(userLocation.lat, userLocation.lng).then(setShops); }}
          notify={notify}
        />
      )}
      {qualityModalProduct && (
        <ProductQualityModal productName={qualityModalProduct} onClose={() => setQualityModalProduct(null)} onAddToCart={(n) => add(n)} />
      )}
    </>
  );
}
