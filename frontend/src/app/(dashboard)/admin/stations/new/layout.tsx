import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Page title (the root layout adds " · SafarAI"). The page itself is a Client Component.
export const metadata: Metadata = { title: 'Add a charging station' };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
