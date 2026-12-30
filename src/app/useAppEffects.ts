import { useEffect, useRef } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { NavigateFunction } from 'react-router-dom';
import {
  defaultPanipatLocation,
  fetchProductsFromApi,
  fetchShopsFromApi,
  type Product,
  type Shop,
} from '../data/shopDatabase';
import {
  refreshSessionApi,
  type AuthSessionPayload,
  type AuthUser,
  type CanonicalRole,
} from './authClient';
import { subscribeRealtimeEvents } from './sseClient';
import { getRoleFromPath, LEGACY_HASH_REDIRECTS } from './routes';

export function useAppEffects({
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
  pathname,
  navigate,
  go,
}: {
  setProducts: (p: Product[]) => void;
  setShops: (s: Shop[]) => void;
  setSelectedShop: (s: Shop | null) => void;
  setCalcShop: (s: Shop | null) => void;
  setAuthMode: (m: 'login' | 'signup') => void;
  role: CanonicalRole;
  setRole: (r: CanonicalRole) => void;
  setAuthRole: (r: CanonicalRole) => void;
  setAuthName: (n: string) => void;
  authUser: AuthUser | null;
  applyAuthSession: (session: AuthSessionPayload, redirectPage?: string) => void;
  setAuthReady: (ready: boolean) => void;
  setRealtimeTick: React.Dispatch<React.SetStateAction<number>>;
  shops: Shop[];
  selectedShop: Shop | null;
  modal: string;
  setModal: (m: string) => void;
  page: string;
  pathname: string;
  navigate: NavigateFunction;
  go: (p: string) => void;
}) {
  useEffect(() => {
    const matched = getRoleFromPath(pathname);
    refreshSessionApi(matched?.role)
      .then((session) => {
        if (session) {
          applyAuthSession(session);
        }
      })
      .finally(() => setAuthReady(true));

    fetchProductsFromApi().then(setProducts);
    fetchShopsFromApi().then((dbShops) => {
      setShops(dbShops);
      if (dbShops && dbShops.length > 0) {
        setSelectedShop(dbShops[0]);
        setCalcShop(dbShops[0]);
      } else {
        setSelectedShop(null);
        setCalcShop(null);
      }
    });
  }, []);

  useEffect(() => {
    const refreshLiveCatalog = () => {
      fetchShopsFromApi().then((dbShops) => {
        if (dbShops) setShops(dbShops);
      });
      fetchProductsFromApi().then(setProducts);
      setRealtimeTick((n) => n + 1);
    };
    const onFocus = () => refreshLiveCatalog();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshLiveCatalog();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const unsubscribe = subscribeRealtimeEvents({
      onShopStatus: () => refreshLiveCatalog(),
      onInventoryUpdated: () => refreshLiveCatalog(),
      onTierUpdated: () => setRealtimeTick((n) => n + 1),
      onBillEvent: () => setRealtimeTick((n) => n + 1),
      onDeliveryEvent: () => setRealtimeTick((n) => n + 1),
      onWholesaleUpdated: () => setRealtimeTick((n) => n + 1),
      onAnyUpdate: () => refreshLiveCatalog(),
      onPollTick: refreshLiveCatalog,
    });
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribe();
    };
  }, [authUser?.id, role]);

  useEffect(() => {
    function syncLegacyHash() {
      const h = (window.location.hash || '').toLowerCase();
      const mapped = LEGACY_HASH_REDIRECTS[h];
      if (mapped) {
        if (h === '#signup') setAuthMode('signup');
        if (h === '#auth' || h === '#login') setAuthMode('login');
        navigate(mapped, { replace: true });
      }
    }
    syncLegacyHash();
    window.addEventListener('hashchange', syncLegacyHash);
    return () => window.removeEventListener('hashchange', syncLegacyHash);
  }, [navigate]);

  // Only align guest fallback role when unauthenticated; authenticated role comes strictly from server session
  useEffect(() => {
    if (authUser) return;
    const matched = getRoleFromPath(pathname);
    if (matched && matched.role !== role) {
      setRole(matched.role);
      setAuthRole(matched.role);
      setAuthName(matched.defaultName);
    }
  }, [pathname, authUser]);

  useEffect(() => {
    if (!shops.length) {
      setSelectedShop(null);
      setCalcShop(null);
      return;
    }
    if (!shops.some((shop) => shop.id === selectedShop?.id)) {
      setSelectedShop(shops[0]);
      setCalcShop(shops[0]);
    }
  }, [shops, selectedShop, setCalcShop]);

  const modalRef = useRef(modal);
  modalRef.current = modal;
  const pageRef = useRef(page);
  pageRef.current = page;

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      SplashScreen.hide().catch(() => {});
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      StatusBar.setBackgroundColor({ color: '#285c3c' }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handler: { remove: () => void } | null = null;
    CapApp.addListener('backButton', () => {
      if (modalRef.current) {
        setModal('');
      } else if (pageRef.current !== 'Discover') {
        go('Discover');
      } else {
        CapApp.exitApp();
      }
    })
      .then((h) => {
        handler = h;
      })
      .catch(() => {});
    return () => {
      if (handler) handler.remove();
    };
  }, []);
}
