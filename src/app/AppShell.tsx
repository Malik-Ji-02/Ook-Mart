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
import { useI18n } from '../i18n/I18nContext';

export function AppShell() {
  const { page, setModal, count, total, toast, go } = useAppContext();
  const { t, formatRupees } = useI18n();

  const mainShellContent = (
    <>
      <MobileHeader />
      <main>
        {page !== 'Route' && (
          <div className="breadcrumb">
            {t('shell.breadcrumbRoot')} <Icon name="chevron" size={12} /> <span>{page === 'Discover' ? t('nav.home') : page}</span>
          </div>
        )}
        <MainRoleRoutes />
        <footer>
          <span className="footer-brand"><Icon name="shop" size={16} /> {t('shell.footerLocal')}</span>
          <span>{t('shell.footerMade')}</span>
          <span><Icon name="shield" size={14} /> {t('shell.footerSecure')}</span>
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
            <strong>{count === 1 ? t('shell.basketOne', { count }) : t('shell.basketMany', { count })}</strong>
            <small>{formatRupees(total)} · {total >= 199 ? t('shell.freeUnlocked') : t('shell.freshFromLocal')}</small>
          </span>
          <b>{t('shell.viewBasket')}</b>
          <Icon name="arrow" size={17} />
        </button>
      )}
      <MobileBottomNav />
      {page !== 'Landing' && page !== 'Auth' && page !== 'Cart' && (
        <button className="assistant-fab" onClick={() => setModal('Your local shopping assistant')}>
          <span className="fab-mascot-badge"><img src="/ook-mart-logo.svg" alt="" /></span>
          <span>{t('shell.askOokAi')}</span>
        </button>
      )}
      {toast && <div className="toast"><Icon name="check" size={18} />{toast}</div>}
      <AppModals />
    </div>
  );
}
