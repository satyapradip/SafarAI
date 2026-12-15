import type { Metadata } from 'next';
import localFont from 'next/font/local';
import 'leaflet/dist/leaflet.css';
import '@/styles/tokens.css';
import './globals.css';
import { Providers } from '@/providers/index';
import { FloatingCoPilotButton } from '@/components/copilot/FloatingCoPilotButton';
import { ConnectionNotice } from '@/components/shared/ConnectionNotice';
import { RAIL_PREPAINT_SCRIPT } from '@/lib/navigation';
import { THEME_PREPAINT_SCRIPT } from '@/lib/theme';

// DESIGN.md §4: self-hosted through next/font (no render-blocking stylesheet, no request to Google from the
// browser). Each family is exposed as a CSS variable and mapped to font-display / font-sans / font-mono.
const display = localFont({ src: '../assets/fonts/space-grotesk-latin-wght-normal.woff2', weight: '300 700', display: 'swap', variable: '--font-display' });
const inter = localFont({ src: '../assets/fonts/inter-latin-wght-normal.woff2', weight: '100 900', display: 'swap', variable: '--font-sans' });
const editorial = localFont({ src: '../assets/fonts/instrument-serif-latin-400-italic.woff2', weight: '400', style: 'italic', display: 'swap', variable: '--font-editorial', preload: false });

export const metadata: Metadata = {
  // Each page names itself (route layouts set `title`); the landing page uses the default.
  title: {
    default: 'SafarAI — EV road trips and charging',
    template: '%s · SafarAI',
  },
  // Only implemented capabilities: holds are local (never charger reservations) and no dispatch or
  // roadside-assistance provider is connected (DOCS/PAGES.md §7.3, §6.6).
  description: 'Plan an EV road trip, estimate arrival charge and find charging stations along the way.',
  keywords: ['EV', 'Electric Vehicle', 'Route Planner', 'Charging Station', 'Battery Health', 'SOH', 'PostGIS'],
  openGraph: { siteName: 'SafarAI', type: 'website', title: 'SafarAI', description: 'Plan EV trips with route, energy and charging information.' },
  // Give existing browser tabs a new icon URL when the brand artwork changes.
  icons: {
    icon: [{ url: '/favicon.svg?v=road-2', type: 'image/svg+xml', sizes: 'any' }],
    apple: [{ url: '/apple-icon.png?v=road-2', sizes: '180x180', type: 'image/png' }],
  },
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
      className={`${display.variable} ${inter.variable} ${editorial.variable}`}
      // The pre-paint scripts set the rail and theme before hydration.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_PREPAINT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: RAIL_PREPAINT_SCRIPT }} />
      </head>
      <body>
        <Providers>
          {children}
          <FloatingCoPilotButton />
          <ConnectionNotice />
        </Providers>
      </body>
    </html>
  );
}
