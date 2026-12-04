'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { LoadingState } from '@/components/ui/loading-state';
import { isProtectedRoute, loginHrefFor } from '@/lib/auth-routes';

/**
 * Signed-in-only pages (lib/auth-routes.ts). While the session is being restored nothing of the page is
 * rendered (no flash of an empty or guest dashboard); a signed-out visitor is replaced to `/login?next=…` and
 * returns to the requested page after signing in. Public pages render unchanged.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const isProtected = isProtectedRoute(pathname);
  const mustSignIn = isProtected && !isLoading && !user;

  useEffect(() => {
    if (!mustSignIn) return;
    router.replace(loginHrefFor(pathname ?? '/', window.location.search));
  }, [mustSignIn, pathname, router]);

  if (!isProtected || user) return <>{children}</>;
  return (
    <LoadingState
      label={isLoading ? 'Checking your session…' : 'Redirecting to sign in…'}
      className="min-h-[50vh]"
    />
  );
}
