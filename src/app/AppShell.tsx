import { CustomerDiscoverPage } from '../roles/customer/pages/CustomerDiscoverPage';
import { CustomerFavouritesPage } from '../roles/customer/pages/CustomerFavouritesPage';
import CustomerLoyaltyView from '../roles/customer/pages/CustomerLoyaltyView';
import CustomerProfileView from '../roles/customer/pages/CustomerProfileView';
import { CustomerShopDetailPage } from '../roles/customer/pages/CustomerShopDetailPage';
import ExploreSearch from '../roles/customer/pages/ExploreSearch';
import HouseholdPlannerView from '../roles/customer/pages/HouseholdPlannerView';
import MultiShopCart from '../roles/customer/pages/MultiShopCart';
import OrderHistoryView from '../roles/customer/pages/OrderHistoryView';
import SmartAiBasket from '../roles/customer/pages/SmartAiBasket';
import { DriverDispatchPage } from '../roles/driver/pages/DriverDispatchPage';
import { DriverEarningsPage } from '../roles/driver/pages/DriverEarningsPage';
import { DriverProfilePage } from '../roles/driver/pages/DriverProfilePage';
import { DriverRoutePage } from '../roles/driver/pages/DriverRoutePage';
import { ShopkeeperDashboardPage } from '../roles/shopkeeper/pages/ShopkeeperDashboardPage';
import { ShopkeeperProfilePage } from '../roles/shopkeeper/pages/ShopkeeperProfilePage';
import { WholesalerDashboardPage } from '../roles/wholesaler/pages/WholesalerDashboardPage';
import { WholesalerProfilePage } from '../roles/wholesaler/pages/WholesalerProfilePage';
import { AppModals } from '../shared/AppModals';
import { AuthPage } from '../shared/AuthPage';
import { DesktopSidebar } from '../shared/DesktopSidebar';
import { DesktopTopbar } from '../shared/DesktopTopbar';
import { Icon } from '../shared/Icon';
import { LandingPage } from '../shared/LandingPage';
import { MobileBottomNav } from '../shared/MobileBottomNav';
import { MobileHeader } from '../shared/MobileHeader';
import { useAppContext } from './AppContext';

export function AppShell() {
  const {
    page,
    setPage,
    role,
    setModal,
    cart,
    setCart,
    shops,
    products,
    setSelectedShop,
    toast,
    authName,
    deliveryOnline,
    pickedUpDeliveries,
    setPickedUpDeliveries,
    completedDeliveries,
    setCompletedDeliveries,
    activeDeliveryId,
    setActiveDeliveryId,
    count,
    total,
    notify,
    add,
    go,
    loginWithRole,
    userLocation,
    address,
    setQualityModalProduct,
  } = useAppContext();

  return (
    <div className="app">
      <DesktopSidebar />
      <div className="main-shell">
        <DesktopTopbar />
        {page === 'Landing' ? (
          <LandingPage />
        ) : page === 'Auth' ? (
          <AuthPage />
        ) : (
          <>
            <MobileHeader />
            <main>
              {page !== 'Route' && (
                <div className="breadcrumb">
                  Your neighbourhood <Icon name="chevron" size={12} /> <span>{page === 'Discover' ? 'Discover' : page}</span>
                </div>
              )}
              {role === 'Delivery Guy' && page === 'Route' ? (
                <DriverRoutePage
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
              ) : role === 'Delivery Guy' && page === 'Earnings' ? (
                <DriverEarningsPage
                  riderName={authName || 'Vikas Kumar'}
                  completedDeliveries={completedDeliveries}
                  deliveryOnline={deliveryOnline}
                  notify={notify}
                  go={go}
                />
              ) : role === 'Delivery Guy' && page !== 'Account' ? (
                <DriverDispatchPage />
              ) : role === 'Wholesale Shopkeeper' && page !== 'Account' ? (
                <WholesalerDashboardPage />
              ) : role !== 'Customer' && page !== 'Account' ? (
                <ShopkeeperDashboardPage />
              ) : (
                <>
                  {(page === 'Discover' || page === 'Nearby shops') && <CustomerDiscoverPage />}
                  {page === 'Smart Cart AI' && (
                    <SmartAiBasket
                      shops={shops}
                      products={products}
                      onSelectShopAndCart={(s, items) => {
                        setSelectedShop(s);
                        items.forEach((it) => {
                          for (let i = 0; i < it.qty; i++) add(it.name);
                        });
                        notify(`Loaded ${items.length} items from ${s.name} into cart!`);
                        go('Cart');
                      }}
                      notify={notify}
                      onOpenQualityModal={(name) => setQualityModalProduct(name)}
                    />
                  )}
                  {page === 'Cart' && (
                    <MultiShopCart
                      cart={cart}
                      products={products}
                      shops={shops}
                      onUpdateQty={(name, delta) =>
                        setCart((c) => ({ ...c, [name]: Math.max(0, (c[name] || 0) + delta) }))
                      }
                      onClearCart={() => setCart({})}
                      onOrderPlaced={(newOrder) => {
                        setPage('Account');
                        notify(`Order #${newOrder.orderNumber} confirmed!`);
                      }}
                      notify={notify}
                      userAddress={address}
                    />
                  )}
                  {page === 'Shop' && <CustomerShopDetailPage />}
                  {page === 'Search' && (
                    <ExploreSearch
                      products={products}
                      shops={shops}
                      cart={cart}
                      onAddToCart={(name) => add(name)}
                      onOpenQualityModal={(name) => setQualityModalProduct(name)}
                      onSelectShop={(s) => {
                        setSelectedShop(s);
                        go('Shop');
                      }}
                    />
                  )}
                  {page === 'Rewards & loyalty' && (
                    <CustomerLoyaltyView onOpenQr={() => setModal('Customer QR')} notify={notify} />
                  )}
                  {page === 'Favourites' && <CustomerFavouritesPage />}
                  {page === 'Shopping lists' && (
                    <HouseholdPlannerView
                      onAddListToCart={(items) => items.forEach((i) => add(i.name))}
                      onCompareWithAi={() => go('Smart Cart AI')}
                      notify={notify}
                    />
                  )}
                  {page === 'My orders' && (
                    <OrderHistoryView
                      onReorder={(items) => items.forEach((i) => add(i.name))}
                      notify={notify}
                      onViewInvoice={() => setPage('Account')}
                    />
                  )}
                </>
              )}
              {page === 'Account' && (
                role === 'Delivery Guy' ? (
                  <DriverProfilePage />
                ) : role === 'Shopkeeper' || role === 'Retail Shopkeeper' ? (
                  <ShopkeeperProfilePage />
                ) : role === 'Wholesale Shopkeeper' || role === 'Wholesaler / Distributor' ? (
                  <WholesalerProfilePage />
                ) : (
                  <CustomerProfileView
                    customerName={authName || 'Ananya Sharma'}
                    onOpenQr={() => setModal('Customer QR')}
                    onReorder={(items) => {
                      items.forEach((it) => {
                        for (let i = 0; i < it.qty; i++) add(it.name);
                      });
                      go('Cart');
                    }}
                    onCompareWithAi={() => go('Smart Cart AI')}
                    notify={notify}
                    onLogout={() => {
                      loginWithRole('customer');
                      go('Landing');
                      notify('Logged out. Welcome to Ook Mart!');
                    }}
                  />
                )
              )}
              <footer>
                <span className="footer-brand"><Icon name="shop" size={16} /> A little local makes a big difference.</span>
                <span>Made for your neighbourhood. Made for you.</span>
                <span><Icon name="shield" size={14} /> Secure & trusted</span>
              </footer>
            </main>
          </>
        )}
      </div>
      {page !== 'Landing' && page !== 'Auth' && page !== 'Cart' && count > 0 && (
        <button className="mobile-cart" onClick={() => go('Cart')}>
          <span className="cart-count"><Icon name="bag" size={18} />{count}</span>
          <span>
            <strong>{count} {count === 1 ? 'item' : 'items'} in your basket</strong>
            <small>₹{total} · {total >= 199 ? 'Free delivery unlocked' : 'Fresh from your local shop'}</small>
          </span>
          <b>View basket</b>
          <Icon name="arrow" size={17} />
        </button>
      )}
      <MobileBottomNav />
      {page !== 'Landing' && page !== 'Auth' && page !== 'Cart' && (
        <button className="assistant-fab" onClick={() => setModal('Your local shopping assistant')}>
          <span className="fab-mascot-badge"><img src="/ook-mart-logo.svg" alt="" /></span>
          <span>Ask Ook AI</span>
        </button>
      )}
      {toast && <div className="toast"><Icon name="check" size={18} />{toast}</div>}
      <AppModals />
    </div>
  );
}
