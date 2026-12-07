import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';

export function MobileBottomNav() {
  const { page, role, go, selectedShop, shops, setCalcShop, setModal } = useAppContext();

  if (page === 'Landing' || page === 'Auth') return null;

  const items: Array<[string, string, string]> =
    role === 'Delivery Guy'
      ? [
          ['truck', 'Discover', 'Deliveries'],
          ['ruler', 'Route', 'Map Route'],
          ['wallet', 'Earnings', 'Earnings'],
          ['profile', 'Account', 'Profile'],
        ]
      : role === 'Shopkeeper' || role === 'Wholesale Shopkeeper'
        ? [
            ['chart', 'Discover', 'Dashboard'],
            ['bag', 'Discover', 'Orders'],
            ['shop', 'Nearby shops', 'Catalogue'],
            ['profile', 'Account', 'Store'],
          ]
        : [
            ['home', 'Discover', 'Home'],
            ['search', 'Search', 'Explore'],
            ['spark', 'Smart Cart AI', 'AI Basket'],
            ['bag', 'Cart', 'Cart'],
            ['profile', 'Account', 'Profile'],
          ];

  return (
    <nav className="mobile-bottom-nav" aria-label="Main navigation">
      {items.map(([icon, target, label]) => (
        <button
          key={label}
          aria-current={page === target ? 'page' : undefined}
          className={(page === target ? 'active ' : '') + (target === 'Smart Cart AI' ? 'smart-tab' : '')}
          onClick={() => {
            if (target === 'Distance Calculator') {
              setCalcShop(selectedShop || shops[0]);
              setModal('Distance Calculator');
            } else {
              go(target);
            }
          }}
        >
          <span>
            {target === 'Smart Cart AI' ? (
              <img src="/ook-mart-logo.svg" alt="Smart Cart" className="smart-cart-nav-logo" />
            ) : (
              <Icon name={icon} size={22} />
            )}
          </span>
          <small>{label}</small>
          {page === target && <i />}
        </button>
      ))}
    </nav>
  );
}
