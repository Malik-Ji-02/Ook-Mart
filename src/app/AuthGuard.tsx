import React from 'react';

interface AuthGuardProps {
  allowedRole: 'customer' | 'shopkeeper' | 'driver' | 'wholesaler';
  children: React.ReactNode;
}

// TODO(WP-3): Replace passthrough placeholder with real JWT/session authentication & RBAC check once WP-3 lands.
export function AuthGuard({ allowedRole, children }: AuthGuardProps) {
  void allowedRole;
  return <>{children}</>;
}
