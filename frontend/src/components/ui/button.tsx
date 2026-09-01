import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * SafarAI Professional Neo-Brutalist & Glassmorphic Button Primitive
 * Combines high-contrast tactile click physics with frosted translucent glass depth.
 */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'default'
    | 'neo'
    | 'neo-azure'
    | 'neo-emerald'
    | 'neo-beige'
    | 'neo-outline'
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
      'inline-flex items-center justify-center whitespace-nowrap text-sm font-bold ring-offset-background transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none';

    const variants: Record<string, string> = {
      default:
        'bg-slate-900 text-white hover:bg-slate-800 shadow-md active:scale-[0.98]',
      neo:
        'border-2 border-slate-900 bg-slate-900 text-white shadow-neo hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none',
      'neo-azure':
        'border-2 border-slate-900 bg-azure-600 text-white shadow-neo hover:bg-azure-500 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none',
      'neo-emerald':
        'border-2 border-slate-900 bg-emerald-400 text-slate-950 shadow-neo hover:bg-emerald-300 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none font-black',
      'neo-beige':
        'border-2 border-slate-900 bg-beige-100 text-slate-900 shadow-neo hover:bg-beige-200 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none',
      'neo-outline':
        'border-2 border-slate-900 bg-white text-slate-900 shadow-neo hover:bg-slate-50 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none',
      sky:
        'bg-gradient-to-r from-azure-600 to-sky-600 text-white hover:from-azure-700 hover:to-sky-700 shadow-md shadow-azure-600/25 active:scale-[0.98]',
      emerald:
        'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:from-emerald-400 hover:to-teal-400 shadow-md shadow-emerald-500/20 active:scale-[0.98] font-black',
      destructive:
        'bg-rose-600 text-white hover:bg-rose-700 shadow-md shadow-rose-600/25 active:scale-[0.98]',
      outline:
        'border-2 border-slate-200 bg-white text-slate-900 hover:bg-slate-50 hover:border-slate-300 shadow-sm active:scale-[0.98]',
      'outline-pill':
        'border-2 border-white/80 bg-white/20 backdrop-blur-xl text-white hover:bg-white/30 rounded-full font-bold transition-all shadow-sm active:scale-[0.98]',
      secondary:
        'bg-beige-100 text-slate-900 hover:bg-beige-200 border border-beige-300 shadow-sm active:scale-[0.98]',
      ghost:
        'hover:bg-slate-100 hover:text-slate-900 active:scale-[0.98]',
      glass:
        'bg-white/85 backdrop-blur-xl border-2 border-slate-900/10 text-slate-900 hover:bg-white shadow-soft-float font-bold active:scale-[0.98]',
    };

    const sizes: Record<string, string> = {
      default: 'h-10 px-4 py-2 rounded-xl text-xs sm:text-sm',
      sm: 'h-8 rounded-lg px-3 text-xs',
      lg: 'h-12 rounded-2xl px-6 text-sm sm:text-base font-bold',
      pill: 'h-11 px-6 rounded-full text-xs sm:text-sm font-bold',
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
