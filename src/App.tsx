import { HashRouter } from 'react-router-dom';
import { AppProvider } from './app/AppContext';
import { AppShell } from './app/AppShell';

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </HashRouter>
  );
}
