import React from 'react';
import { NotFoundView } from '@/components/error/NotFoundView';

export const metadata = {
  title: { absolute: 'Page not found · SafarAI' },
  description: 'Uncharted horizon. Recalculating your travel trajectory with SafarAI Journey Intelligence.',
};

/**
 * Direct /404 Preview Page
 * Allows direct navigation, inspection, and bookmarking of the atmospheric 404 Lost Horizon view.
 */
export default function NotFoundPage() {
  return <NotFoundView />;
}
