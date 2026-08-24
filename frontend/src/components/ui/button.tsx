import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'default'
    | 'sky'
    | 'emerald'
    | 'destructive'
    | 'outline'
    | 'outline-pill'
    | 'secondary'
    | 'ghost'
    | 'glass';
  size?: 'default' | 'sm' | 'lg' | 'icon' | 'pill';
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center whitespace-nowrap text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer';

    const variants: Record<string, string> = {
      default:
        'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-50 dark:text-slate-900 dark:hover:bg-slate-200 shadow-md',
      sky:
        'bg-gradient-to-r from-azure-600 to-sky-600 text-white hover:from-azure-700 hover:to-sky-700 shadow-lg shadow-azure-600/30 hover:shadow-azure-600/50 font-semibold',
      emerald:
        'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:from-emerald-400 hover:to-teal-400 shadow-lg shadow-emerald-500/25 font-semibold',
      destructive:
        'bg-rose-600 text-white hover:bg-rose-700 shadow-lg shadow-rose-600/30 font-semibold',
      outline:
        'border border-slate-200 bg-transparent hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-50',
      'outline-pill':
        'border border-white/60 bg-white/10 backdrop-blur-md text-white hover:bg-white/25 rounded-full font-medium transition-all shadow-sm',
      secondary:
        'bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-50 dark:hover:bg-slate-700',
      ghost:
        'hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-50',
      glass:
        'bg-white/70 backdrop-blur-lg border border-white/80 text-slate-900 hover:bg-white/90 shadow-soft-float font-medium',
    };

    const sizes: Record<string, string> = {
      default: 'h-10 px-4 py-2 rounded-xl',
      sm: 'h-8 rounded-lg px-3 text-xs',
      lg: 'h-12 rounded-2xl px-6 text-base font-semibold',
      pill: 'h-11 px-6 rounded-full text-sm font-semibold',
      icon: 'h-10 w-10 rounded-xl',
    };

    return (
      <button
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
