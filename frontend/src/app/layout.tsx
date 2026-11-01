import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Outfit } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import '@/styles/tokens.css';
import './globals.css';
import { Providers } from '@/providers/index';
import { FloatingCoPilotButton } from '@/components/copilot/FloatingCoPilotButton';

// DESIGN.md §4: self-hosted through next/font (no render-blocking stylesheet, no request to Google from the
// browser). Each family is exposed as a CSS variable and mapped to font-display / font-sans / font-mono.
const outfit = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-display' });
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono' });

export const metadata: Metadata = {
  // Each page names itself (route layouts set `title`); the landing page uses the default.
  title: {
    default: 'SafarAI — Unified EV Journey Intelligence Platform',
    template: '%s · SafarAI',
  },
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
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${outfit.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body>
        <Providers>
          {children}
          <FloatingCoPilotButton />
        </Providers>
      </body>
    </html>
  );
}
