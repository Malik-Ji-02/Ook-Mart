import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAppContext } from './AppContext';
import type { CanonicalRole } from './authClient';
import { pageToPath } from './routes';

interface AuthGuardProps {
  allowedRole: CanonicalRole | 'any';
  children: React.ReactNode;
}

export function AuthGuard({ allowedRole, children }: AuthGuardProps) {
  const { authReady, isAuthenticated, role } = useAppContext();
  const location = useLocation();

  if (!authReady) {
    return null;
  }

  const targetHash = typeof window !== 'undefined' ? window.location.hash : '';
  if (
    location.pathname === '/' ||
    location.pathname === '/landing' ||
    location.pathname === '/auth' ||
    targetHash === '#/' ||
    targetHash === '#/landing'
  ) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (allowedRole !== 'any' && role !== allowedRole) {
    return <Navigate to={pageToPath(role, 'Discover')} replace />;
  }

  return <>{children}</>;
}
