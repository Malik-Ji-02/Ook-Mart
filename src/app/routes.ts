import type { AuthRoleKey } from './AppContext';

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
  role: string;
  authRole: AuthRoleKey;
  defaultName: string;
} | null {
  if (pathname.startsWith('/shopkeeper')) {
    return { role: 'Shopkeeper', authRole: 'shopkeeper', defaultName: 'Ramesh Sharma' };
  }
  if (pathname.startsWith('/driver')) {
    return { role: 'Delivery Guy', authRole: 'delivery guy', defaultName: 'Vikas Kumar' };
  }
  if (pathname.startsWith('/wholesaler')) {
    return { role: 'Wholesale Shopkeeper', authRole: 'wholesale shopkeeper', defaultName: 'Bharat Aggarwal' };
  }
  if (pathname.startsWith('/customer')) {
    return { role: 'Customer', authRole: 'customer', defaultName: 'Ananya Sharma' };
  }
  return null;
}

export function pathToPage(pathname: string): string {
  if (pathname === '/' || pathname === '/landing') return 'Landing';
  if (pathname === '/auth') return 'Auth';
  if (pathname === '/customer/nearby' || pathname === '/shopkeeper/catalogue' || pathname === '/wholesaler/catalogue') {
    return 'Nearby shops';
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

export function pageToPath(role: string, page: string): string {
  if (page === 'Landing') return '/landing';
  if (page === 'Auth') return '/auth';

  if (role === 'Delivery Guy') {
    if (page === 'Route') return '/driver/route';
    if (page === 'Earnings') return '/driver/earnings';
    if (page === 'Account') return '/driver/account';
    if (page === 'Search') return '/driver/search';
    return '/driver/dispatch';
  }

  if (role === 'Shopkeeper' || role === 'Retail Shopkeeper') {
    if (page === 'Account') return '/shopkeeper/account';
    if (page === 'Nearby shops') return '/shopkeeper/catalogue';
    if (page === 'Search') return '/shopkeeper/search';
    return '/shopkeeper/dashboard';
  }

  if (role === 'Wholesale Shopkeeper' || role === 'Wholesaler / Distributor') {
    if (page === 'Account') return '/wholesaler/account';
    if (page === 'Nearby shops') return '/wholesaler/catalogue';
    if (page === 'Search') return '/wholesaler/search';
    return '/wholesaler/dashboard';
  }

  // Customer routes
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
