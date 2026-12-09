import { Navigate, Route, Routes } from 'react-router-dom';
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
import { OnboardingPortalPage } from '../roles/onboarding/pages/OnboardingPortalPage';
import { AdminDashboardPage } from '../roles/admin/pages/AdminDashboardPage';
import { useAppContext } from './AppContext';
import { AuthGuard } from './AuthGuard';
import { useI18n } from '../i18n/I18nContext';

export function MainRoleRoutes() {
  const { t } = useI18n();
  const {
    setPage,
    setModal,
    cart,
    setCart,
    shops,
    products,
    setSelectedShop,
    authName,
    deliveryOnline,
    pickedUpDeliveries,
    setPickedUpDeliveries,
    completedDeliveries,
    setCompletedDeliveries,
    activeDeliveryId,
    setActiveDeliveryId,
    notify,
    add,
    go,
    logout,
    userLocation,
    address,
    setQualityModalProduct,
  } = useAppContext();

  const wrapCustomer = (el: React.ReactNode) => <AuthGuard allowedRole="customer">{el}</AuthGuard>;
  const wrapShopkeeper = (el: React.ReactNode) => <AuthGuard allowedRole="shopkeeper">{el}</AuthGuard>;
  const wrapDriver = (el: React.ReactNode) => <AuthGuard allowedRole="driver">{el}</AuthGuard>;
  const wrapWholesaler = (el: React.ReactNode) => <AuthGuard allowedRole="wholesaler">{el}</AuthGuard>;
  const wrapAdmin = (el: React.ReactNode) => <AuthGuard allowedRole="admin">{el}</AuthGuard>;
  const wrapAnyAuth = (el: React.ReactNode) => <AuthGuard allowedRole="any">{el}</AuthGuard>;

  return (
    <Routes>
      {/* Public customer storefront routes (allow guest browsing) */}
      <Route path="/customer/discover" element={<CustomerDiscoverPage />} />
      <Route path="/customer/nearby" element={<CustomerDiscoverPage />} />
      <Route
        path="/customer/smart-cart"
        element={wrapCustomer(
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
          />,
        )}
      />
      <Route
        path="/customer/cart"
        element={wrapCustomer(
          <MultiShopCart
            cart={cart}
            products={products}
            shops={shops}
            onUpdateQty={(name, delta) =>
              setCart((c) => ({ ...c, [name]: Math.max(0, (c[name] || 0) + delta) }))
            }
            onRemoveProducts={(names) =>
              setCart((c) => {
                const next = { ...c };
                for (const name of names) delete next[name];
                return next;
              })
            }
            onOrderPlaced={(bill) => {
              go('My orders');
              notify(t('cart.orderSubmittedToast', { shop: bill.shopName }));
            }}
            notify={notify}
            userLocation={userLocation}
            onBrowseShops={() => go('Discover')}
          />,
        )}
      />
      <Route path="/customer/shop" element={<CustomerShopDetailPage />} />
      <Route path="/customer/shop/:shopId" element={<CustomerShopDetailPage />} />
      <Route
        path="/customer/search"
        element={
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
        }
      />
      <Route
        path="/customer/rewards"
        element={wrapCustomer(<CustomerLoyaltyView onOpenQr={() => setModal('Customer QR')} notify={notify} />)}
      />
      <Route path="/customer/favourites" element={wrapCustomer(<CustomerFavouritesPage />)} />
      <Route
        path="/customer/lists"
        element={wrapCustomer(
          <HouseholdPlannerView
            onAddListToCart={(items) => items.forEach((i) => add(i.name))}
            onCompareWithAi={() => go('Smart Cart AI')}
            notify={notify}
          />,
        )}
      />
      <Route
        path="/customer/orders"
        element={wrapCustomer(
          <OrderHistoryView
            onReorder={(items) => items.forEach((i) => add(i.name))}
            notify={notify}
            onViewInvoice={() => setPage('Account')}
          />,
        )}
      />
      <Route
        path="/customer/account"
        element={wrapCustomer(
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
              logout('Logged out. Welcome to Ook Mart!');
            }}
          />,
        )}
      />

      {/* Shopkeeper routes */}
      <Route path="/shopkeeper/dashboard" element={wrapShopkeeper(<ShopkeeperDashboardPage />)} />
      <Route path="/shopkeeper/orders" element={wrapShopkeeper(<ShopkeeperDashboardPage />)} />
      <Route path="/shopkeeper/catalogue" element={wrapShopkeeper(<ShopkeeperDashboardPage />)} />
      <Route path="/shopkeeper/search" element={wrapShopkeeper(<ShopkeeperDashboardPage />)} />
      <Route path="/shopkeeper/account" element={wrapShopkeeper(<ShopkeeperProfilePage />)} />

      {/* Driver routes */}
      <Route path="/driver/dispatch" element={wrapDriver(<DriverDispatchPage />)} />
      <Route path="/driver/search" element={wrapDriver(<DriverDispatchPage />)} />
      <Route
        path="/driver/route"
        element={wrapDriver(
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
          />,
        )}
      />
      <Route
        path="/driver/earnings"
        element={wrapDriver(
          <DriverEarningsPage
            riderName={authName || 'Vikas Kumar'}
            completedDeliveries={completedDeliveries}
            deliveryOnline={deliveryOnline}
            notify={notify}
            go={go}
          />,
        )}
      />
      <Route path="/driver/account" element={wrapDriver(<DriverProfilePage />)} />

      {/* Wholesaler routes */}
      <Route path="/wholesaler/dashboard" element={wrapWholesaler(<WholesalerDashboardPage />)} />
      <Route path="/wholesaler/orders" element={wrapWholesaler(<WholesalerDashboardPage />)} />
      <Route path="/wholesaler/catalogue" element={wrapWholesaler(<WholesalerDashboardPage />)} />
      <Route path="/wholesaler/search" element={wrapWholesaler(<WholesalerDashboardPage />)} />
      <Route path="/wholesaler/account" element={wrapWholesaler(<WholesalerProfilePage />)} />

      {/* Onboarding (available to any authenticated user) */}
      <Route path="/onboarding" element={wrapAnyAuth(<OnboardingPortalPage />)} />

      {/* Admin routes */}
      <Route path="/admin/overview" element={wrapAdmin(<AdminDashboardPage />)} />
      <Route path="/admin/*" element={wrapAdmin(<AdminDashboardPage />)} />

      {/* Catch-all fallback */}
      <Route path="*" element={<Navigate to="/customer/discover" replace />} />
    </Routes>
  );
}
