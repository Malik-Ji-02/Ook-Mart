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
import {
  devLoginApi,
  getAccessToken,
  logoutApi,
  switchRoleApi,
  type AuthSessionPayload,
  type AuthUser,
  type CanonicalRole,
} from './authClient';
import { triggerHaptic } from './haptics';
import { pageToPath, pathToPage } from './routes';
import { useAppEffects } from './useAppEffects';
import { customerStore } from '../data/customerStore';
import { useGpsLocation } from './useGpsLocation';
import { useI18n } from '../i18n/I18nContext';

export type { CanonicalRole as AuthRoleKey };

function useAppState() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const page = pathToPage(location.pathname);

  const [shopFilter, setShopFilter] = useState('All shops');
  const [qualityModalProduct, setQualityModalProduct] = useState<string | null>(null);
  const [role, setRole] = useState<CanonicalRole>('customer');
  const [authRoles, setAuthRoles] = useState<CanonicalRole[]>([]);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [modal, setModal] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All essentials');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartMeta, setCartMeta] = useState<Record<string, Product>>({});
  const [delivery, setDelivery] = useState('Delivery');
  const [shops, setShops] = useState<Shop[]>(() => getNearbyShops(defaultPanipatLocation));
  const [products, setProducts] = useState<Product[]>(allProducts);
  const [selectedShop, setSelectedShop] = useState<Shop>(() => getNearbyShops(defaultPanipatLocation)[0]);
  const [preference, setPreference] = useState('Balanced value');
  const [compared, setCompared] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [toast, setToast] = useState('');
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [ordered, setOrdered] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authRole, setAuthRole] = useState<CanonicalRole>('customer');
  const [authPhone, setAuthPhone] = useState('');
  const [authName, setAuthName] = useState('Ananya Testuser');
  const [needsName, setNeedsName] = useState(false);

  // MOCK: replaced in WP-8a/8b (driver runtime state)
  const [deliveryOnline, setDeliveryOnline] = useState(true);
  const [pickedUpDeliveries, setPickedUpDeliveries] = useState<string[]>([]);
  const [completedDeliveries, setCompletedDeliveries] = useState<string[]>([]);
  const [activeDeliveryId, setActiveDeliveryId] = useState<string | null>('1042');

  const [calcShop, setCalcShop] = useState<Shop>(() => getNearbyShops(defaultPanipatLocation)[0]);
  const [travelMode, setTravelMode] = useState<'bike' | 'car' | 'walk'>('bike');
  const [simulatedKm, setSimulatedKm] = useState<number | null>(null);

  function notify(s: string) {
    triggerHaptic('success');
    setToast(s);
    setTimeout(() => setToast(''), 3000);
  }

  function add(name: string, productMeta?: Product) {
    triggerHaptic('medium');
    setCart((c) => ({ ...c, [name]: (c[name] || 0) + 1 }));
    if (productMeta) {
      setCartMeta((m) => ({ ...m, [name]: productMeta }));
    }
  }

  function setPage(s: string, roleOverride?: CanonicalRole) {
    navigate(pageToPath(roleOverride ?? role, s));
  }

  function go(s: string, roleOverride?: CanonicalRole) {
    triggerHaptic('light');
    navigate(pageToPath(roleOverride ?? role, s));
    setSearch('');
    window.scrollTo(0, 0);
  }

  function applyAuthSession(session: AuthSessionPayload, redirectPage?: string) {
    setAuthUser(session.user);
    setAuthRoles(session.roles);
    setRole(session.activeRole);
    setAuthRole(session.activeRole);
    setAuthName(session.user.fullName);
    setAuthPhone(session.user.phoneE164.replace(/^\+91/, ''));
    setNeedsName(Boolean(session.needsName));
    if (redirectPage && !session.needsName) {
      go(redirectPage, session.activeRole);
    }
  }

  async function loginWithRole(rKey: CanonicalRole, _customName?: string, landingPage: string = 'Discover') {
    try {
      triggerHaptic('success');
      const session = await devLoginApi(rKey);
      applyAuthSession(session, landingPage);
      const greetName = session.user.fullName;
      notify(t('auth.signedInToast', { name: greetName, role: t(`role.${rKey}` as const) }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('auth.quickLoginUnavailable'));
    }
  }

  async function switchHeldRole(targetRole: CanonicalRole, landingPage: string = 'Discover') {
    try {
      const updated = await switchRoleApi(targetRole);
      setRole(updated.activeRole);
      setAuthRole(updated.activeRole);
      setAuthRoles(updated.roles);
      go(landingPage, updated.activeRole);
      notify(t('auth.switchedRoleToast', { role: t(`role.${updated.activeRole}` as const) }));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('auth.unableSwitchRole'));
    }
  }

  function logout(message?: string) {
    // Update hash immediately so AuthGuard sees #/landing even before React transition commits.
    if (typeof window !== 'undefined') {
      window.location.hash = '#/landing';
    }
    go('Landing', 'customer');
    void logoutApi();
    customerStore.clearCachedPaidBills();
    setCart({});
    setCartMeta({});
    setAuthUser(null);
    setAuthRoles([]);
    setRole('customer');
    setAuthRole('customer');
    setNeedsName(false);
    notify(message ?? t('auth.loggedOutToast'));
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
    authUser,
    applyAuthSession,
    setAuthReady,
    setRealtimeTick,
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
      ? total >= 199 ? 0 : 15
      : activeRoadKm <= 5.0
        ? total >= 299 ? 0 : 25
        : activeRoadKm <= 8.5
          ? total >= 499 ? 0 : 40
          : 60;

  const currentShops = shops.length ? shops : getNearbyShops(defaultPanipatLocation);
  const isAuthenticated = Boolean(authUser && getAccessToken());

  return {
    shopFilter, setShopFilter,
    qualityModalProduct, setQualityModalProduct,
    page, setPage,
    role, setRole,
    authRoles,
    authUser,
    authReady,
    isAuthenticated,
    needsName, setNeedsName,
    modal, setModal,
    search, setSearch,
    category, setCategory,
    cart, setCart,
    cartMeta,
    delivery, setDelivery,
    shops, setShops,
    products, setProducts,
    selectedShop, setSelectedShop,
    preference, setPreference,
    compared, setCompared,
    saved, setSaved,
    toast,
    realtimeTick,
    ordered, setOrdered,
    authMode, setAuthMode,
    authRole, setAuthRole,
    authPhone, setAuthPhone,
    authName, setAuthName,
    deliveryOnline, setDeliveryOnline,
    pickedUpDeliveries, setPickedUpDeliveries,
    completedDeliveries, setCompletedDeliveries,
    activeDeliveryId, setActiveDeliveryId,
    calcShop, setCalcShop,
    travelMode, setTravelMode,
    simulatedKm, setSimulatedKm,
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
    applyAuthSession,
    loginWithRole,
    switchHeldRole,
    logout,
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
