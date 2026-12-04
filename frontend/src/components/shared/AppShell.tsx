'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useCopilot } from '@/components/copilot/FloatingCoPilotButton';
import { isFullBleedRoute, usesAppShell } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { ErrorBoundary } from './ErrorBoundary';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';

/**
 * The application shell (DESIGN.md §9, §29): header, navigation rail (icons at md, full at ≥ lg), menu sheet
 * and bottom bar (< md), around one <main>. The shell owns page padding; trip pages are full width and
 * manage their own layout. The live trip renders without the shell (driving surface).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const withShell = usesAppShell(pathname);
  const { setShellMounted } = useCopilot();

  // The header carries the Copilot action from md up, so the floating button is only needed below md.
  useEffect(() => {
    if (!withShell) return;
    setShellMounted(true);
    return () => setShellMounted(false);
  }, [withShell, setShellMounted]);

  if (!withShell) return <>{children}</>;

  const fullBleed = isFullBleedRoute(pathname);

  return (
    <div className="journey-surface flex min-h-screen flex-col bg-canvas text-slate-900">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-control bg-azure-600 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Skip to main content
      </a>
      <Navbar />
      <div className="flex flex-1">
        <Sidebar />
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            // Below md: room for the bottom bar plus the floating Copilot button above it, so the end of
            // the page can always scroll clear of both.
            'min-w-0 flex-1 pb-40 focus:outline-none md:pb-8',
            !fullBleed && 'mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8'
          )}
        >
          <ErrorBoundary>
            <RequireAuth>{children}</RequireAuth>
          </ErrorBoundary>
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}
