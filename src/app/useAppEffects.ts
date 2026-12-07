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
import type { AuthRoleKey } from './AppContext';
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
  setSelectedShop: (s: Shop) => void;
  setCalcShop: (s: Shop) => void;
  setAuthMode: (m: 'login' | 'signup') => void;
  role: string;
  setRole: (r: string) => void;
  setAuthRole: (r: AuthRoleKey) => void;
  setAuthName: (n: string) => void;
  shops: Shop[];
  selectedShop: Shop;
  modal: string;
  setModal: (m: string) => void;
  page: string;
  pathname: string;
  navigate: NavigateFunction;
  go: (p: string) => void;
}) {
  useEffect(() => {
    fetchProductsFromApi().then((prods) => {
      if (prods && prods.length > 0) setProducts(prods);
    });
    fetchShopsFromApi(defaultPanipatLocation.lat, defaultPanipatLocation.lng).then((dbShops) => {
      if (dbShops && dbShops.length > 0) {
        setShops(dbShops);
        setSelectedShop(dbShops[0]);
        setCalcShop(dbShops[0]);
      }
    });
  }, []);

  // Redirect legacy bare hashes (e.g. #auth, #route, #earnings) to canonical router paths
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

  // Keep active role aligned when deep-linking or using browser back/forward across role prefixes
  useEffect(() => {
    const matched = getRoleFromPath(pathname);
    if (matched && matched.role !== role) {
      setRole(matched.role);
      setAuthRole(matched.authRole);
      setAuthName(matched.defaultName);
    }
  }, [pathname]);

  useEffect(() => {
    if (shops.length && !shops.some((shop) => shop.name === selectedShop?.name)) {
      setSelectedShop(shops[0]);
    }
  }, [shops, selectedShop]);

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
