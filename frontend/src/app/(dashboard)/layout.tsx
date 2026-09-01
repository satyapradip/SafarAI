import React from 'react';
import { Navbar } from '@/components/shared/Navbar';
import { Sidebar } from '@/components/shared/Sidebar';
import { MobileBottomNav } from '@/components/shared/MobileBottomNav';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';

/**
 * SafarAI Core Dashboard Layout Shell
 * Features top Navbar, collapsible desktop Sidebar, and fixed MobileBottomNav for responsive mobile browsing.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <Navbar />
      <div className="flex flex-1 relative">
        <Sidebar />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full overflow-y-auto">
          <ErrorBoundary>
            {children}
          </ErrorBoundary>
        </main>
      </div>
      {/* Mobile-only bottom navigation bar */}
      <MobileBottomNav />
    </div>
  );
}
