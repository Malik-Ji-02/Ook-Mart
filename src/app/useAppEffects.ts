import { useEffect, useRef } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  defaultPanipatLocation,
  fetchProductsFromApi,
  fetchShopsFromApi,
  type Product,
  type Shop,
} from '../data/shopDatabase';
import type { AuthRoleKey } from './AppContext';

export function useAppEffects({
  setProducts,
  setShops,
  setSelectedShop,
  setCalcShop,
  setPage,
  setAuthMode,
  setRole,
  setAuthRole,
  setAuthName,
  shops,
  selectedShop,
  modal,
  setModal,
  page,
  go,
}: {
  setProducts: (p: Product[]) => void;
  setShops: (s: Shop[]) => void;
  setSelectedShop: (s: Shop) => void;
  setCalcShop: (s: Shop) => void;
  setPage: (p: string) => void;
  setAuthMode: (m: 'login' | 'signup') => void;
  setRole: (r: string) => void;
  setAuthRole: (r: AuthRoleKey) => void;
  setAuthName: (n: string) => void;
  shops: Shop[];
  selectedShop: Shop;
  modal: string;
  setModal: (m: string) => void;
  page: string;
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

  useEffect(() => {
    function syncHash() {
      const h = (window.location.hash || '').toLowerCase();
      if (h === '#auth' || h === '#login') {
        setPage('Auth');
        setAuthMode('login');
      } else if (h === '#signup') {
        setPage('Auth');
        setAuthMode('signup');
      } else if (h === '#landing' || h === '#home' || h === '#welcome') {
        setPage('Landing');
      } else if (h === '#discover') {
        setPage('Discover');
      } else if (h === '#shops') {
        setPage('Nearby shops');
      } else if (h === '#smartcart') {
        setPage('Smart Cart AI');
      } else if (h === '#orders') {
        setPage('My orders');
      } else if (h === '#delivery') {
        setRole('Delivery Guy');
        setAuthRole('delivery guy');
        setAuthName('Vikas Kumar');
        setPage('Discover');
      } else if (h === '#route' || h === '#delivery-route' || h === '#map') {
        setRole('Delivery Guy');
        setAuthRole('delivery guy');
        setAuthName('Vikas Kumar');
        setPage('Route');
      } else if (h === '#earnings' || h === '#delivery-earnings') {
        setRole('Delivery Guy');
        setAuthRole('delivery guy');
        setAuthName('Vikas Kumar');
        setPage('Earnings');
      } else if (h === '#delivery-profile' || h === '#profile-delivery') {
        setRole('Delivery Guy');
        setAuthRole('delivery guy');
        setAuthName('Vikas Kumar');
        setPage('Account');
      } else if (h === '#profile') {
        setPage('Account');
      } else if (h === '#wholesale') {
        setRole('Wholesale Shopkeeper');
        setAuthRole('wholesale shopkeeper');
        setAuthName('Bharat Aggarwal');
        setPage('Discover');
      }
    }
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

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
