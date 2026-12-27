import type { CanonicalRole } from './authClient';

export const LEGACY_HASH_REDIRECTS: Record<string, string> = {
  '#auth': '/auth',
  '#login': '/auth',
  '#signup': '/auth',
  '#landing': '/landing',
  '#home': '/landing',
  '#welcome': '/landing',
  '#discover': '/customer/discover',
  '#shops': '/customer/nearby',
  '#smartcart': '/customer/smart-cart',
  '#orders': '/customer/orders',
  '#profile': '/customer/account',
  '#delivery': '/driver/dispatch',
  '#route': '/driver/route',
  '#delivery-route': '/driver/route',
  '#map': '/driver/route',
  '#earnings': '/driver/earnings',
  '#delivery-earnings': '/driver/earnings',
  '#delivery-profile': '/driver/account',
  '#profile-delivery': '/driver/account',
  '#wholesale': '/wholesaler/dashboard',
};

export function getRoleFromPath(pathname: string): {
  role: CanonicalRole;
  defaultName: string;
} | null {
  if (pathname.startsWith('/shopkeeper')) {
    return { role: 'shopkeeper', defaultName: 'Ramesh Testuser' };
  }
  if (pathname.startsWith('/driver')) {
    return { role: 'driver', defaultName: 'Vikas Driver Testuser' };
  }
  if (pathname.startsWith('/wholesaler')) {
    return { role: 'wholesaler', defaultName: 'Bharat Testuser' };
  }
  if (pathname.startsWith('/admin')) {
    return { role: 'admin', defaultName: 'Vikram Admin Testuser' };
  }
  if (pathname.startsWith('/customer')) {
    return { role: 'customer', defaultName: 'Ananya Testuser' };
  }
  return null;
}

export function pathToPage(pathname: string): string {
  if (pathname === '/' || pathname === '/landing') return 'Landing';
  if (pathname === '/auth') return 'Auth';
  if (pathname === '/onboarding') return 'Onboarding';
  if (pathname.startsWith('/admin')) return 'Admin';
  if (pathname === '/customer/nearby' || pathname === '/shopkeeper/catalogue' || pathname === '/wholesaler/catalogue') {
    return 'Nearby shops';
  }
  if (pathname === '/shopkeeper/orders' || pathname.startsWith('/shopkeeper/orders/')) {
    return 'ShopOrders';
  }
  if (pathname === '/shopkeeper/create-bill') {
    return 'CreateBill';
  }
  if (pathname === '/wholesaler/orders' || pathname.startsWith('/wholesaler/orders/')) {
    return 'WsOrders';
  }
  if (pathname === '/wholesaler/create-bill') {
    return 'WsCreateBill';
  }
  if (pathname === '/wholesaler/store') {
    return 'Account';
  }
  if (pathname.endsWith('/search')) return 'Search';
  if (pathname === '/customer/smart-cart') return 'Smart Cart AI';
  if (pathname === '/customer/cart') return 'Cart';
  if (pathname.startsWith('/customer/shop')) return 'Shop';
  if (pathname === '/customer/rewards') return 'Rewards & loyalty';
  if (pathname === '/customer/favourites') return 'Favourites';
  if (pathname === '/customer/lists') return 'Shopping lists';
  if (pathname === '/customer/orders') return 'My orders';
  if (pathname === '/driver/route') return 'Route';
  if (pathname === '/driver/earnings') return 'Earnings';
  if (pathname.endsWith('/account')) return 'Account';
  return 'Discover';
}

export function pageToPath(role: CanonicalRole, page: string): string {
  if (page === 'Landing') return '/landing';
  if (page === 'Auth') return '/auth';
  if (page === 'Onboarding') return '/onboarding';

  if (role === 'driver') {
    if (page === 'Route') return '/driver/route';
    if (page === 'Earnings') return '/driver/earnings';
    if (page === 'Account') return '/driver/account';
    if (page === 'Search') return '/driver/search';
    return '/driver/dispatch';
  }

  if (role === 'shopkeeper') {
    if (page === 'Account') return '/shopkeeper/account';
    if (page === 'ShopOrders') return '/shopkeeper/orders';
    if (page === 'CreateBill') return '/shopkeeper/create-bill';
    if (page === 'Nearby shops') return '/shopkeeper/catalogue';
    if (page === 'Search') return '/shopkeeper/search';
    return '/shopkeeper/dashboard';
  }

  if (role === 'wholesaler') {
    if (page === 'Account') return '/wholesaler/store';
    if (page === 'WsOrders') return '/wholesaler/orders';
    if (page === 'WsCreateBill') return '/wholesaler/create-bill';
    if (page === 'Nearby shops') return '/wholesaler/catalogue';
    if (page === 'Search') return '/wholesaler/search';
    return '/wholesaler/dashboard';
  }

  if (role === 'admin') {
    return '/admin/overview';
  }

  switch (page) {
    case 'Nearby shops':
      return '/customer/nearby';
    case 'Search':
      return '/customer/search';
    case 'Smart Cart AI':
      return '/customer/smart-cart';
    case 'Cart':
      return '/customer/cart';
    case 'Shop':
      return '/customer/shop';
    case 'Rewards & loyalty':
      return '/customer/rewards';
    case 'Favourites':
      return '/customer/favourites';
    case 'Shopping lists':
      return '/customer/lists';
    case 'My orders':
      return '/customer/orders';
    case 'Account':
      return '/customer/account';
    default:
      return '/customer/discover';
  }
}
