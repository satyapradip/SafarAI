import type { Metadata } from 'next';
import { RecoveryForm } from '@/components/auth/RecoveryForm';

export const metadata: Metadata = { title: 'Forgot password', referrer: 'no-referrer', robots: { index: false, follow: false } };

export default function RecoveryPage() {
  return <RecoveryForm />;
}
