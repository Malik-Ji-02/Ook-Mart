import { createCustomerBillApi, type BillDocDto } from '../data/billingApi';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CustomerDiscoverPage } from '../roles/customer/pages/CustomerDiscoverPage';
import { CustomerFavouritesPage } from '../roles/customer/pages/CustomerFavouritesPage';
import { CustomerShopDetailPage } from '../roles/customer/pages/CustomerShopDetailPage';
import ExploreSearch from '../roles/customer/pages/ExploreSearch';
import MultiShopCart from '../roles/customer/pages/MultiShopCart';
import { useAppContext } from './AppContext';
import { AuthGuard } from './AuthGuard';
import { useI18n } from '../i18n/I18nContext';

const CustomerLoyaltyView = lazy(() => import('../roles/customer/pages/CustomerLoyaltyView'));
const CustomerProfileView = lazy(() => import('../roles/customer/pages/CustomerProfileView'));
const HouseholdPlannerView = lazy(() => import('../roles/customer/pages/HouseholdPlannerView'));
const OrderHistoryView = lazy(() => import('../roles/customer/pages/OrderHistoryView'));
const SmartAiBasket = lazy(() => import('../roles/customer/pages/SmartAiBasket'));
const CustomerServicesPage = lazy(() => import('../roles/customer/pages/CustomerServicesPage').then((m) => ({ default: m.CustomerServicesPage })));
const DriverDispatchPage = lazy(() => import('../roles/driver/pages/DriverDispatchPage').then((m) => ({ default: m.DriverDispatchPage })));
const DriverEarningsPage = lazy(() => import('../roles/driver/pages/DriverEarningsPage').then((m) => ({ default: m.DriverEarningsPage })));
const DriverProfilePage = lazy(() => import('../roles/driver/pages/DriverProfilePage').then((m) => ({ default: m.DriverProfilePage })));
const DriverRoutePage = lazy(() => import('../roles/driver/pages/DriverRoutePage').then((m) => ({ default: m.DriverRoutePage })));
const ShopkeeperAnalyticsDashboard = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperAnalyticsDashboard').then((m) => ({ default: m.ShopkeeperAnalyticsDashboard })));
const ShopkeeperOrdersPage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperOrdersPage').then((m) => ({ default: m.ShopkeeperOrdersPage })));
const ShopkeeperOrderDetailPage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperOrderDetailPage').then((m) => ({ default: m.ShopkeeperOrderDetailPage })));
const ShopkeeperBillHistoryPage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperBillHistoryPage').then((m) => ({ default: m.ShopkeeperBillHistoryPage })));
const ShopkeeperCreateBillWizard = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperCreateBillWizard').then((m) => ({ default: m.ShopkeeperCreateBillWizard })));
const ShopkeeperCataloguePage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperCataloguePage').then((m) => ({ default: m.ShopkeeperCataloguePage })));
const ShopkeeperBuyGoodsPage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperBuyGoodsPage').then((m) => ({ default: m.ShopkeeperBuyGoodsPage })));
const ShopkeeperProfilePage = lazy(() => import('../roles/shopkeeper/pages/ShopkeeperProfilePage').then((m) => ({ default: m.ShopkeeperProfilePage })));
const WholesalerDashboardPage = lazy(() => import('../roles/wholesaler/pages/WholesalerDashboardPage').then((m) => ({ default: m.WholesalerDashboardPage })));
const WholesalerOrdersPage = lazy(() => import('../roles/wholesaler/pages/WholesalerOrdersPage').then((m) => ({ default: m.WholesalerOrdersPage })));
const WholesalerOrderDetailPage = lazy(() => import('../roles/wholesaler/pages/WholesalerOrderDetailPage').then((m) => ({ default: m.WholesalerOrderDetailPage })));
const WholesalerBillHistoryPage = lazy(() => import('../roles/wholesaler/pages/WholesalerBillHistoryPage').then((m) => ({ default: m.WholesalerBillHistoryPage })));
const WholesalerCreateBillPage = lazy(() => import('../roles/wholesaler/pages/WholesalerCreateBillPage').then((m) => ({ default: m.WholesalerCreateBillPage })));
const WholesalerCataloguePage = lazy(() => import('../roles/wholesaler/pages/WholesalerCataloguePage').then((m) => ({ default: m.WholesalerCataloguePage })));
const WholesalerProfilePage = lazy(() => import('../roles/wholesaler/pages/WholesalerProfilePage').then((m) => ({ default: m.WholesalerProfilePage })));
const OnboardingPortalPage = lazy(() => import('../roles/onboarding/pages/OnboardingPortalPage').then((m) => ({ default: m.OnboardingPortalPage })));
const AdminDashboardPage = lazy(() => import('../roles/admin/pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const UiGalleryPage = lazy(() => import('../ui/UiGalleryPage').then((m) => ({ default: m.UiGalleryPage })));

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

  function reorderBill(_items: { name: string; qty: number }[], bill?: BillDocDto) {
    if (!bill) { notify('This order cannot be reordered.'); return; }
    void createCustomerBillApi({ shopId: bill.shopId, fulfillMode: bill.fulfillMode,
      items: bill.lines.map(l => ({ invItemId: l.invItemId, qty: l.qty })) })
      .then(() => { notify('New order draft created. Review current prices before submitting.'); go('Orders'); })
      .catch(e => notify(e instanceof Error ? e.message : 'Unable to reorder these items.'));
  }

  const wrapCustomer = (el: React.ReactNode) => <AuthGuard allowedRole="customer">{el}</AuthGuard>;
  const wrapShopkeeper = (el: React.ReactNode) => <AuthGuard allowedRole="shopkeeper">{el}</AuthGuard>;
  const wrapDriver = (el: React.ReactNode) => <AuthGuard allowedRole="driver">{el}</AuthGuard>;
  const wrapWholesaler = (el: React.ReactNode) => <AuthGuard allowedRole="wholesaler">{el}</AuthGuard>;
  const wrapAdmin = (el: React.ReactNode) => <AuthGuard allowedRole="admin">{el}</AuthGuard>;
  const wrapAnyAuth = (el: React.ReactNode) => <AuthGuard allowedRole="any">{el}</AuthGuard>;

  return (
    <Suspense fallback={<div style={{ padding: '20px', color: '#4d6149', fontSize: '13px' }}>Loading…</div>}>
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
              if (s) setSelectedShop(s);
              items.forEach((it) => {
                const product = products.find((p) => p.name === it.name && (!s || p.shopId === s.id));
                for (let i = 0; i < it.qty; i++) add(it.name, product);
              });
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
            onAddToCart={(product) => add(product.name, product)}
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
          <SmartAiBasket
            shops={shops}
            products={products}
            initialTab="planner"
            onSelectShopAndCart={(shop, items) => {
              if (shop) setSelectedShop(shop);
              items.forEach((it) => {
                const product = products.find((p) => p.name === it.name && (!shop || p.shopId === shop.id));
                for (let i = 0; i < it.qty; i++) add(it.name, product);
              });
              go('Cart');
            }}
            notify={notify}
            onOpenQualityModal={(name) => setQualityModalProduct(name)}
          />,
        )}
      />
      <Route
        path="/customer/services"
        element={<CustomerServicesPage />}
      />
      <Route
        path="/customer/orders"
        element={wrapCustomer(
          <OrderHistoryView
            onReorder={reorderBill}
            notify={notify}
            onViewInvoice={() => setPage('Account')}
          />,
        )}
      />
      <Route
        path="/customer/account"
        element={wrapCustomer(
          <CustomerProfileView
            customerName={authName || 'Customer'}
            onOpenQr={() => setModal('Customer QR')}
            onReorder={reorderBill}
            onCompareWithAi={() => go('Smart Cart AI')}
            notify={notify}
            onLogout={() => {
              logout('Logged out. Welcome to Ook Mart!');
            }}
          />,
        )}
      />
      <Route
        path="/customer/account/details"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Details" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />
      <Route
        path="/customer/account/loyalty"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Loyalty" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />
      <Route
        path="/customer/account/bills"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Bills" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />
      <Route
        path="/customer/account/orders"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Orders" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />
      <Route
        path="/customer/account/preferences"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Preferences" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />
      <Route
        path="/customer/account/support"
        element={wrapCustomer(<CustomerProfileView customerName={authName || 'Customer'} initialTab="Support" onOpenQr={() => setModal('Customer QR')} onReorder={reorderBill} onCompareWithAi={() => go('Smart Cart AI')} notify={notify} onLogout={() => logout('Logged out. Welcome to Ook Mart!')} />)}
      />

      {/* Shopkeeper routes */}
      <Route path="/shopkeeper/dashboard" element={wrapShopkeeper(<ShopkeeperAnalyticsDashboard />)} />
      <Route path="/shopkeeper/orders" element={wrapShopkeeper(<ShopkeeperOrdersPage />)} />
      <Route path="/shopkeeper/orders/history" element={wrapShopkeeper(<ShopkeeperBillHistoryPage />)} />
      <Route path="/shopkeeper/orders/:billId" element={wrapShopkeeper(<ShopkeeperOrderDetailPage />)} />
      <Route path="/shopkeeper/create-bill" element={wrapShopkeeper(<ShopkeeperCreateBillWizard />)} />
      <Route path="/shopkeeper/catalogue" element={wrapShopkeeper(<ShopkeeperCataloguePage />)} />
      <Route path="/shopkeeper/buy-goods" element={wrapShopkeeper(<ShopkeeperBuyGoodsPage />)} />
      <Route path="/shopkeeper/search" element={wrapShopkeeper(<ShopkeeperCataloguePage />)} />
      <Route path="/shopkeeper/account" element={wrapShopkeeper(<ShopkeeperProfilePage />)} />

      {/* Driver routes */}
      <Route path="/driver/dispatch" element={wrapDriver(<DriverDispatchPage />)} />
      <Route path="/driver/search" element={wrapDriver(<DriverDispatchPage />)} />
      <Route
        path="/driver/route"
        element={wrapDriver(
          <DriverRoutePage
            riderName={authName || 'Driver'}
            riderCoords={userLocation}
            activeDeliveryId={activeDeliveryId}
            setActiveDeliveryId={setActiveDeliveryId}
            notify={notify}
            go={go}
          />,
        )}
      />
      <Route
        path="/driver/earnings"
        element={wrapDriver(
          <DriverEarningsPage
            riderName={authName || 'Driver'}
            deliveryOnline={deliveryOnline}
            notify={notify}
            go={go}
          />,
        )}
      />
      <Route path="/driver/account" element={wrapDriver(<DriverProfilePage />)} />

      {/* Wholesaler routes */}
      <Route path="/wholesaler/dashboard" element={wrapWholesaler(<WholesalerDashboardPage />)} />
      <Route path="/wholesaler/orders" element={wrapWholesaler(<WholesalerOrdersPage />)} />
      <Route path="/wholesaler/orders/history" element={wrapWholesaler(<WholesalerBillHistoryPage />)} />
      <Route path="/wholesaler/orders/:orderId" element={wrapWholesaler(<WholesalerOrderDetailPage />)} />
      <Route path="/wholesaler/create-bill" element={wrapWholesaler(<WholesalerCreateBillPage />)} />
      <Route path="/wholesaler/catalogue" element={wrapWholesaler(<WholesalerCataloguePage />)} />
      <Route path="/wholesaler/search" element={wrapWholesaler(<WholesalerCataloguePage />)} />
      <Route path="/wholesaler/store" element={wrapWholesaler(<WholesalerProfilePage />)} />
      <Route path="/wholesaler/account" element={wrapWholesaler(<WholesalerProfilePage />)} />

      {/* Onboarding (available to any authenticated user) */}
      <Route path="/onboarding" element={wrapAnyAuth(<OnboardingPortalPage />)} />

      {/* Admin routes */}
      <Route path="/admin/overview" element={wrapAdmin(<AdminDashboardPage />)} />
      <Route path="/admin/*" element={wrapAdmin(<AdminDashboardPage />)} />

      {/* Dev-only UI gallery */}
      {import.meta.env.DEV && <Route path="/dev/ui-gallery" element={<UiGalleryPage />} />}

      {/* Catch-all fallback */}
      <Route path="*" element={<Navigate to="/customer/discover" replace />} />
      </Routes>
    </Suspense>
  );
}
