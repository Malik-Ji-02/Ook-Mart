import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import { AdminApp } from './AdminApp';
import '../ui/tokens.css';
import '../ui/components.css';
import './admin.css';

const rootEl = document.getElementById('admin-root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <MemoryRouter><AdminApp /></MemoryRouter>
    </StrictMode>,
  );
}
