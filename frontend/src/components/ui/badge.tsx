import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'secondary'
    | 'destructive'
    | 'outline'
    | 'sky'
    | 'emerald'
    | 'amber'
    | 'glass';
}

function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants: Record<string, string> = {
    default:
      'border-transparent bg-slate-900 text-slate-50 shadow hover:bg-slate-900/80 dark:bg-slate-50 dark:text-slate-900',
    secondary:
      'border-transparent bg-slate-100 text-slate-900 hover:bg-slate-100/80 dark:bg-slate-800 dark:text-slate-50',
    destructive:
      'border-transparent bg-rose-500/15 text-rose-500 border border-rose-500/30',
    outline: 'text-slate-950 border border-slate-200 dark:text-slate-50 dark:border-slate-800',
    sky: 'border-transparent bg-azure-500/15 text-azure-600 border border-azure-500/30 dark:text-azure-400 font-semibold',
    emerald:
      'border-transparent bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 dark:text-emerald-400 font-semibold',
    amber:
      'border-transparent bg-amber-500/15 text-amber-600 border border-amber-500/30 dark:text-amber-400 font-semibold',
    glass:
      'bg-white/30 backdrop-blur-md text-white border border-white/40 shadow-sm font-medium',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export { Badge };
