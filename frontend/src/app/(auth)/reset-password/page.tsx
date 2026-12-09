import type { Metadata } from 'next';
import { RecoveryForm } from '@/components/auth/RecoveryForm';

export const metadata: Metadata = { title: 'Reset password', referrer: 'no-referrer', robots: { index: false, follow: false } };

export default function RecoveryPage() {
  return <RecoveryForm reset />;
}
