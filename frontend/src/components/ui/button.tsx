import * as React from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Buttons — DESIGN.md v5 §5.5. Four variants and three heights (32 / 40 / 48px); an icon button is square.
 * A link that looks like a button is <ButtonLink> (a real <a>), never a <button> inside an <a>.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BASE =
  'trip-action inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control font-sans font-semibold ' +
  'transition duration-micro ease-standard select-none motion-safe:active:scale-[0.98] ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-action text-white hover:bg-action-pressed',
  secondary: 'border border-slate-200 bg-surface text-slate-900 hover:border-slate-300 hover:bg-surface-subtle',
  ghost: 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-crimson-600 text-white hover:bg-red-800',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-[48px] px-3 text-xs sm:min-h-8',
  md: 'min-h-[48px] px-4 text-sm sm:min-h-10',
  lg: 'h-12 px-6 text-base',
  icon: 'h-12 w-12 sm:h-10 sm:w-10',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, marks the button busy and disables it while work is in progress. */
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading = false, disabled, type = 'button', children, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

export interface ButtonLinkProps extends Omit<React.ComponentProps<typeof Link>, 'className'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/** A navigation link styled as a button. */
function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}

export { Button, ButtonLink };
