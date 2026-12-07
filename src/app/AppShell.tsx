import { Route, Routes } from 'react-router-dom';
import { AppModals } from '../shared/AppModals';
import { AuthPage } from '../shared/AuthPage';
import { DesktopSidebar } from '../shared/DesktopSidebar';
import { DesktopTopbar } from '../shared/DesktopTopbar';
import { Icon } from '../shared/Icon';
import { LandingPage } from '../shared/LandingPage';
import { MobileBottomNav } from '../shared/MobileBottomNav';
import { MobileHeader } from '../shared/MobileHeader';
import { useAppContext } from './AppContext';
import { MainRoleRoutes } from './MainRoleRoutes';

export function AppShell() {
  const { page, setModal, count, total, toast, go } = useAppContext();

  const mainShellContent = (
    <>
      <MobileHeader />
      <main>
        {page !== 'Route' && (
          <div className="breadcrumb">
            Your neighbourhood <Icon name="chevron" size={12} /> <span>{page === 'Discover' ? 'Discover' : page}</span>
          </div>
        )}
        <MainRoleRoutes />
        <footer>
          <span className="footer-brand"><Icon name="shop" size={16} /> A little local makes a big difference.</span>
          <span>Made for your neighbourhood. Made for you.</span>
          <span><Icon name="shield" size={14} /> Secure & trusted</span>
        </footer>
      </main>
    </>
  );

  return (
    <div className="app">
      <DesktopSidebar />
      <div className="main-shell">
        <DesktopTopbar />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/*" element={mainShellContent} />
        </Routes>
      </div>
      {page !== 'Landing' && page !== 'Auth' && page !== 'Cart' && count > 0 && (
        <button className="mobile-cart" onClick={() => go('Cart')}>
          <span className="cart-count"><Icon name="bag" size={18} />{count}</span>
          <span>
            <strong>{count} {count === 1 ? 'item' : 'items'} in your basket</strong>
            <small>₹{total} · {total >= 199 ? 'Free delivery unlocked' : 'Fresh from your local shop'}</small>
          </span>
          <b>View basket</b>
          <Icon name="arrow" size={17} />
        </button>
      )}
      <MobileBottomNav />
      {page !== 'Landing' && page !== 'Auth' && page !== 'Cart' && (
        <button className="assistant-fab" onClick={() => setModal('Your local shopping assistant')}>
          <span className="fab-mascot-badge"><img src="/ook-mart-logo.svg" alt="" /></span>
          <span>Ask Ook AI</span>
        </button>
      )}
      {toast && <div className="toast"><Icon name="check" size={18} />{toast}</div>}
      <AppModals />
    </div>
  );
}
