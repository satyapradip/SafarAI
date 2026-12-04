import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Badge — DESIGN.md v5 §5.5. A short status label in sentence case, always text (never colour alone).
 * Use sparingly: one badge per item at most. Data provenance uses <StatusBadge>, not this.
 */
export type BadgeTone = 'neutral' | 'info' | 'positive' | 'warning' | 'critical';

const TONES: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  info: 'border-azure-100 bg-azure-50 text-azure-700',
  positive: 'border-emerald-600/20 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-500/30 bg-amber-50 text-amber-700',
  critical: 'border-crimson-600/20 bg-crimson-50 text-crimson-700',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: React.ReactNode;
}

export function Badge({ tone = 'neutral', icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-badge border px-2 py-0.5 text-xs font-medium leading-5',
        TONES[tone],
        className
      )}
      {...props}
    >
      {icon && (
        <span className="flex h-3.5 w-3.5 items-center justify-center" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
