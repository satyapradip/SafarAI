import React from 'react';
import { AppShell } from '@/components/shared/AppShell';

/** Application pages share the app shell (header, navigation rail / menu, mobile bottom bar). */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
