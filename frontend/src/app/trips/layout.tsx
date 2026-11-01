import React from 'react';
import { AppShell } from '@/components/shared/AppShell';

/**
 * Trip pages (wizard, results, summary) use the same app shell as the rest of the app. The live trip under
 * /trips/[id]/live is rendered without it by AppShell (it has its own driving controls).
 */
export default function TripsLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
