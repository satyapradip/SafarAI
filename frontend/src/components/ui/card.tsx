import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Card — DESIGN.md v5 §5.3 surfaces. `surface` (default) is a plain bordered card; `raised` is the primary card
 * of a view or a hover/menu surface; `overlay` is only for content placed on top of a map.
 */
export type CardVariant = 'surface' | 'raised' | 'overlay';

const VARIANTS: Record<CardVariant, string> = {
  surface: 'bg-surface border border-slate-200 shadow-hairline',
  raised: 'bg-surface border border-slate-200 shadow-raised',
  overlay: 'bg-surface-overlay border border-slate-200 shadow-raised backdrop-blur-[8px]',
};

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({ className, variant = 'surface', ...props }, ref) => (
  <div ref={ref} className={cn('rounded-card text-slate-900', VARIANTS[variant], className)} {...props} />
));
Card.displayName = 'Card';
