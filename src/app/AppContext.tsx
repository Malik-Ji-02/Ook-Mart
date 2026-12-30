import React, { createContext, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  calculateRouteEstimate,
  type Product,
  type Shop,
} from '../data/shopDatabase';
import {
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
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [preference, setPreference] = useState('Balanced value');
  const [compared, setCompared] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try {
      const value = authUser?.id ? JSON.parse(localStorage.getItem('ook_favourites:' + authUser.id) || '[]') : [];
      setSaved(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
    } catch { setSaved([]); }
  }, [authUser?.id]);
  function toggleSavedShop(id: string) {
    if (!authUser?.id) return;
    const next = saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id];
    setSaved(next);
    try { localStorage.setItem('ook_favourites:' + authUser.id, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  const [toast, setToast] = useState('');
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [ordered, setOrdered] = useState(false);

  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [authRole, setAuthRole] = useState<CanonicalRole>('customer');
  const [authPhone, setAuthPhone] = useState('');
  const [authName, setAuthName] = useState('');
  const [needsName, setNeedsName] = useState(false);

  const [deliveryOnline, setDeliveryOnline] = useState(false);
  const [activeDeliveryId, setActiveDeliveryId] = useState<string | null>(null);

  const [calcShop, setCalcShop] = useState<Shop | null>(null);
  const [travelMode, setTravelMode] = useState<'bike' | 'car' | 'walk'>('bike');
  const [simulatedKm, setSimulatedKm] = useState<number | null>(null);

  function notify(s: string) {
    triggerHaptic('success');
    setToast(s);
    setTimeout(() => setToast(''), 3000);
  }

  function add(name: string, productMeta?: Product) {
    const product = productMeta || products.find((p) => p.name === name);
    if (!product?.shopId || product.inStock === false) {
      notify('This item is unavailable in the live catalogue.');
      return;
    }
    if (cart[name] && cartMeta[name] && cartMeta[name].id !== product.id) {
      notify('Remove the existing item before selecting this shop’s version.');
      return;
    }
    if (typeof product.availableQty === 'number' && (cart[name] || 0) >= product.availableQty) {
      notify('No more stock is available for this item.');
      return;
    }
    triggerHaptic('medium');
    setCart((c) => ({ ...c, [name]: (c[name] || 0) + 1 }));
    setCartMeta((m) => ({ ...m, [name]: product }));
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
    setAuthPhone('');
    setNeedsName(Boolean(session.needsName));
    if (redirectPage && !session.needsName) {
      go(redirectPage, session.activeRole);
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
    customerStore.clearCachedPaidBills(authUser?.id);
    setCart({});
    setCartMeta({});
    setAuthUser(null);
    setAuthRoles([]);
    setAuthPhone('');
    setRole('customer');
    setAuthRole('customer');
    setNeedsName(false);
    notify(message ?? t('auth.loggedOutToast'));
  }

  const gps = useGpsLocation({ cityCode: authUser?.cityCode, setShops, setModal });
  function updateAccountIdentity(fullName: string, email: string | null) {
    setAuthName(fullName);
    setAuthUser(u => u ? { ...u, fullName, emailAddr: email } : u);
  }
  function setSelectedCity(code: string) {
    setAuthUser(u => u ? { ...u, cityCode: code } : u);
    setCart({}); setCartMeta({}); setSelectedShop(null);
    setRealtimeTick(t => t + 1);
  }

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = Object.entries(cart).reduce((sum, [name, qty]) => {
    const product = cartMeta[name] || products.find((p) => p.name === name);
    return sum + (product ? (product.sellPaise ?? product.price * 100) * qty / 100 : 0);
  }, 0);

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
    userLocation: gps.userLocation,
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

  const currentShops = shops;
  const isAuthenticated = Boolean(authUser && getAccessToken());

  return {
    shopFilter, setShopFilter,
    qualityModalProduct, setQualityModalProduct,
    page, setPage,
    role, setRole,
    authRoles,
    authUser,
    updateAccountIdentity,
    setSelectedCity,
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
    saved, setSaved, toggleSavedShop,
    toast,
    realtimeTick,
    ordered, setOrdered,
    authMode, setAuthMode,
    authRole, setAuthRole,
    authPhone, setAuthPhone,
    authName, setAuthName,
    deliveryOnline, setDeliveryOnline,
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
