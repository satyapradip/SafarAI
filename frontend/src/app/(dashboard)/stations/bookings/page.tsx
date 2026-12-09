import type { Metadata } from 'next';
import { ChargingHoldHistory } from '@/components/station/ChargingHoldHistory';

export const metadata: Metadata = { title: 'My charging holds' };

export default function StationBookingsPage() {
  return <ChargingHoldHistory />;
}
