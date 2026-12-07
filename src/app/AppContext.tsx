import React, { createContext, useContext, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  allProducts,
  calculateRouteEstimate,
  defaultPanipatLocation,
  getNearbyShops,
  type Product,
  type Shop,
} from '../data/shopDatabase';
import { triggerHaptic } from './haptics';
import { pageToPath, pathToPage } from './routes';
import { useAppEffects } from './useAppEffects';
import { useGpsLocation } from './useGpsLocation';

export type AuthRoleKey = 'customer' | 'shopkeeper' | 'delivery guy' | 'wholesale shopkeeper';

function useAppState() {
  const navigate = useNavigate();
  const location = useLocation();
  const page = pathToPage(location.pathname);

  const [shopFilter, setShopFilter] = useState('All shops');
  const [qualityModalProduct, setQualityModalProduct] = useState<string | null>(null);
  const [role, setRole] = useState('Customer');
  const [modal, setModal] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All essentials');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [delivery, setDelivery] = useState('Delivery');
  const [shops, setShops] = useState<Shop[]>(() => getNearbyShops(defaultPanipatLocation));
  const [products, setProducts] = useState<Product[]>(allProducts);
  const [selectedShop, setSelectedShop] = useState<Shop>(() => getNearbyShops(defaultPanipatLocation)[0]);
  const [preference, setPreference] = useState('Balanced value');
  const [compared, setCompared] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [toast, setToast] = useState('');
  const [ordered, setOrdered] = useState(false);

  // MOCK: replaced in WP-3 (hardcoded default auth/role fields)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authRole, setAuthRole] = useState<AuthRoleKey>('customer');
  const [authPhone, setAuthPhone] = useState('9812345678');
  const [authPassword, setAuthPassword] = useState('••••••••');
  const [authName, setAuthName] = useState('Ananya Sharma');
  const [authShopName, setAuthShopName] = useState('Sharma General Store');
  const [authVehicle, setAuthVehicle] = useState('Hero Splendor (HR-06-AB-1234)');
  const [authGst, setAuthGst] = useState('06AAAAA0000A1Z5');

  // MOCK: replaced in WP-8a/8b (driver runtime state)
  const [deliveryOnline, setDeliveryOnline] = useState(true);
  const [pickedUpDeliveries, setPickedUpDeliveries] = useState<string[]>([]);
  const [completedDeliveries, setCompletedDeliveries] = useState<string[]>([]);
  const [activeDeliveryId, setActiveDeliveryId] = useState<string | null>('1042');

  // Distance Calculator State
  const [calcShop, setCalcShop] = useState<Shop>(() => getNearbyShops(defaultPanipatLocation)[0]);
  const [travelMode, setTravelMode] = useState<'bike' | 'car' | 'walk'>('bike');
  const [simulatedKm, setSimulatedKm] = useState<number | null>(null);

  function notify(s: string) {
    triggerHaptic('success');
    setToast(s);
    setTimeout(() => setToast(''), 3000);
  }

  function add(name: string) {
    triggerHaptic('medium');
    setCart((c) => ({ ...c, [name]: (c[name] || 0) + 1 }));
  }

  function setPage(s: string, roleOverride?: string) {
    navigate(pageToPath(roleOverride ?? role, s));
  }

  function go(s: string, roleOverride?: string) {
    triggerHaptic('light');
    navigate(pageToPath(roleOverride ?? role, s));
    setSearch('');
    window.scrollTo(0, 0);
  }

  function loginWithRole(rKey: AuthRoleKey, customName?: string, landingPage: string = 'Discover') {
    triggerHaptic('success');
    setAuthRole(rKey);
    let nextRole = 'Customer';
    if (rKey === 'customer') {
      nextRole = 'Customer';
      setRole('Customer');
      setAuthName(customName || 'Ananya Sharma');
      notify(`Welcome back, ${customName || 'Ananya'}! Logged in as Customer.`);
    } else if (rKey === 'shopkeeper') {
      nextRole = 'Shopkeeper';
      setRole('Shopkeeper');
      setAuthName(customName || 'Ramesh Sharma');
      notify(`Welcome, ${customName || 'Ramesh ji'}! Sharma General Store dashboard active.`);
    } else if (rKey === 'delivery guy') {
      nextRole = 'Delivery Guy';
      setRole('Delivery Guy');
      setAuthName(customName || 'Vikas Kumar');
      notify(`Welcome, ${customName || 'Vikas'}! Delivery fleet navigation active.`);
    } else if (rKey === 'wholesale shopkeeper') {
      nextRole = 'Wholesale Shopkeeper';
      setRole('Wholesale Shopkeeper');
      setAuthName(customName || 'Bharat Aggarwal');
      notify(`Welcome, ${customName || 'Bharat ji'}! Bharat Wholesale portal active.`);
    }
    go(landingPage, nextRole);
  }

  const gps = useGpsLocation({ setShops, setModal, notify });

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = products.reduce((sum, p) => sum + p.price * (cart[p.name] || 0), 0);

  useAppEffects({
    setProducts,
    setShops,
    setSelectedShop,
    setCalcShop,
    setAuthMode,
    role,
    setRole,
    setAuthRole,
    setAuthName,
    shops,
    selectedShop,
    modal,
    setModal,
    page,
    pathname: location.pathname,
    navigate,
    go,
  });

  const activeCalcShop = calcShop || selectedShop || shops[0];
  const realRouteEstimate = activeCalcShop
    ? calculateRouteEstimate(gps.userLocation, { lat: activeCalcShop.lat, lng: activeCalcShop.lng }, total)
    : null;
  const activeRoadKm = simulatedKm !== null ? simulatedKm : realRouteEstimate?.roadDistanceKm ?? 1.2;
  const activeStraightKm =
    simulatedKm !== null
      ? Math.round((simulatedKm / 1.25) * 10) / 10
      : realRouteEstimate?.straightDistanceKm ?? 1.0;
  const walkingMins = Math.max(1, Math.round((activeRoadKm / 4.5) * 60));
  const bikeMins = Math.max(2, Math.round((activeRoadKm / 18) * 60));
  const drivingMins = Math.max(3, Math.round((activeRoadKm / 26) * 60));
  const deliveryEta = 10 + bikeMins;
  const deliveryFee =
    activeRoadKm <= 2.2
      ? total >= 199
        ? 0
        : 15
      : activeRoadKm <= 5.0
        ? total >= 299
          ? 0
          : 25
        : activeRoadKm <= 8.5
          ? total >= 499
            ? 0
            : 40
          : 60;

  const currentShops = shops.length ? shops : getNearbyShops(defaultPanipatLocation);

  return {
    shopFilter,
    setShopFilter,
    qualityModalProduct,
    setQualityModalProduct,
    page,
    setPage,
    role,
    setRole,
    modal,
    setModal,
    search,
    setSearch,
    category,
    setCategory,
    cart,
    setCart,
    delivery,
    setDelivery,
    shops,
    setShops,
    products,
    setProducts,
    selectedShop,
    setSelectedShop,
    preference,
    setPreference,
    compared,
    setCompared,
    saved,
    setSaved,
    toast,
    ordered,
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
    currentShops,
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
    ...gps,
  };
}

export type AppContextValue = ReturnType<typeof useAppState>;

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const value = useAppState();
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
