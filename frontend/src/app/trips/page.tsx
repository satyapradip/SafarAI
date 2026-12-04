import type { Metadata } from 'next';
import { TripHistory } from '@/components/trips/TripHistory';

// Page title (the root layout adds " · SafarAI"). The list itself is a Client Component.
export const metadata: Metadata = { title: 'My trips' };

/** My Trips (DOCS/PAGES.md §5.6). Signed-in only (lib/auth-routes.ts). */
export default function TripsPage() {
  return <TripHistory />;
}
