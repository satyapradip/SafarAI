import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Page title. The page itself is a Client Component.
// Absolute: the parent trips/[id] layout sets a plain title, which ends the root "%s · SafarAI" template (DEC-070).
export const metadata: Metadata = { title: { absolute: 'Live trip · SafarAI' } };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
