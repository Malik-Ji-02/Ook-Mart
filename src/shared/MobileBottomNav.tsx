import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';

export function MobileBottomNav() {
  const { page, role, go, selectedShop, shops, setCalcShop, setModal } = useAppContext();
  const { t } = useI18n();

  if (page === 'Landing' || page === 'Auth') return null;

  const items: Array<[string, string, string]> =
    role === 'driver'
      ? [
          ['truck', 'Discover', t('nav.deliveries')],
          ['ruler', 'Route', t('nav.mapRoute')],
          ['wallet', 'Earnings', t('nav.earnings')],
          ['profile', 'Account', t('nav.profile')],
        ]
      : role === 'admin'
        ? [
            ['chart', 'Admin', t('nav.adminOverview')],
            ['shop', 'Onboarding', t('nav.partner')],
          ]
        : role === 'shopkeeper'
          ? [
              ['chart', 'Discover', t('nav.dashboard')],
              ['bag', 'ShopOrders', t('nav.orders')],
              ['plus', 'CreateBill', t('nav.createBill')],
              ['shop', 'Nearby shops', t('nav.catalogue')],
              ['profile', 'Account', t('nav.store')],
            ]
          : role === 'wholesaler'
            ? [
                ['chart', 'Discover', t('nav.dashboard')],
                ['bag', 'WsOrders', t('nav.orders')],
                ['plus', 'WsCreateBill', t('nav.createBill')],
                ['shop', 'Nearby shops', t('nav.catalogue')],
                ['profile', 'Account', t('nav.store')],
              ]
        : [
            ['home', 'Discover', t('nav.home')],
            ['search', 'Search', t('nav.explore')],
            ['spark', 'Smart Cart AI', t('nav.aiBasket')],
            ['bag', 'Cart', t('nav.cart')],
            ['profile', 'Account', t('nav.profile')],
          ];

  return (
    <nav className="mobile-bottom-nav" aria-label="Main navigation">
      {items.map(([icon, target, label]) => (
        <button
          key={icon + target}
          aria-current={page === target ? 'page' : undefined}
          className={(page === target ? 'active ' : '') + (target === 'Smart Cart AI' ? 'smart-tab' : '')}
          onClick={() => {
            if (target === 'Distance Calculator') {
              setCalcShop(selectedShop || shops[0] || null);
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
