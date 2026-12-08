import { HashRouter } from 'react-router-dom';
import { AppProvider } from './app/AppContext';
import { AppShell } from './app/AppShell';
import { I18nProvider } from './i18n/I18nContext';

export default function App() {
  return (
    <I18nProvider>
      <HashRouter>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </HashRouter>
    </I18nProvider>
  );
}
