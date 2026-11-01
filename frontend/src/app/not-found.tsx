import React from 'react';
import { NotFoundView } from '@/components/error/NotFoundView';

export const metadata = {
  title: { absolute: 'Page not found · SafarAI' },
  description: 'Uncharted horizon. Recalculating your travel trajectory with SafarAI Journey Intelligence.',
};

/**
 * Next.js Global 404 Not Found Page
 * Renders the atmospheric Lost Horizon 404 view for any unmapped URL across the entire application.
 */
export default function NotFound() {
  return <NotFoundView />;
}
