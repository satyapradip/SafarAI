import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from '@/providers/index';
import { FloatingCoPilotButton } from '@/components/copilot/FloatingCoPilotButton';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'SafarAI — Unified EV Journey Intelligence Platform',
  // Only implemented capabilities: holds are local (never charger reservations) and no dispatch or
  // roadside-assistance provider is connected (DOCS/PAGES.md §7.3, §6.6).
  description: 'Energy-aware EV route planning, charging station discovery, and battery health analytics.',
  keywords: ['EV', 'Electric Vehicle', 'Route Planner', 'Charging Station', 'Battery Health', 'SOH', 'PostGIS'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />
      </head>
      <body className={inter.className}>
        <Providers>
          {children}
          <FloatingCoPilotButton />
        </Providers>
      </body>
    </html>
  );
}
