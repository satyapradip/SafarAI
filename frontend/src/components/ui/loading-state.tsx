import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Loading state for a region whose shape is not known in advance (DESIGN.md v5 §28). When the shape is known,
 * prefer a skeleton. The spinner is the only allowed infinite motion and stops under reduced motion.
 */
export function LoadingState({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center justify-center gap-2.5 py-12 text-sm text-slate-500', className)}>
      <Loader2 className="h-5 w-5 animate-spin text-azure-600" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
