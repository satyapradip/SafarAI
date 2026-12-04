'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A numbered planner section (DESIGN.md §12): editorial heading, short description, content. */
export function PlannerSection({
  step,
  title,
  description,
  children,
  id,
}: {
  step: number;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  id: string;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-card border border-slate-200 bg-surface p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-azure-50 font-mono text-sm font-medium text-azure-700"
          aria-hidden="true"
        >
          {step}
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-heading`} className="font-display text-lg font-semibold text-slate-900">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-sm text-slate-700">{description}</p>}
        </div>
      </div>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

/**
 * A selectable card backed by a real radio or checkbox input (keyboard and screen-reader behaviour come from
 * the native control; the card is its label).
 */
export function OptionCard({
  type,
  name,
  checked,
  onChange,
  title,
  description,
  icon,
  disabled,
}: {
  type: 'radio' | 'checkbox';
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        'relative flex min-h-[48px] cursor-pointer items-start gap-3 rounded-control border bg-surface p-3.5 transition-colors duration-micro',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-azure-500 has-[:focus-visible]:ring-offset-2',
        checked ? 'border-azure-600 bg-azure-50' : 'border-slate-200 hover:border-slate-400',
        disabled && 'cursor-not-allowed opacity-60'
      )}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} disabled={disabled} className="sr-only" />
      {icon && (
        <span className={cn('mt-0.5 shrink-0', checked ? 'text-azure-700' : 'text-slate-500')} aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        {description && <span className="mt-0.5 block text-xs text-slate-700">{description}</span>}
      </span>
      <span
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border',
          type === 'radio' ? 'rounded-pill' : 'rounded-badge',
          checked ? 'border-azure-600 bg-azure-600 text-white' : 'border-slate-400 bg-surface'
        )}
        aria-hidden="true"
      >
        {checked && <Check className="h-3.5 w-3.5" />}
      </span>
    </label>
  );
}

/** A compact toggle chip backed by a checkbox or radio (multi-select preferences, quick values). */
export function Chip({
  type = 'checkbox',
  name,
  checked,
  onChange,
  children,
}: {
  type?: 'checkbox' | 'radio';
  name: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-pill border px-3.5 text-sm font-medium transition-colors duration-micro',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-azure-500 has-[:focus-visible]:ring-offset-2',
        checked ? 'border-azure-600 bg-azure-50 text-azure-700' : 'border-slate-200 bg-surface text-slate-700 hover:border-slate-400'
      )}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} className="sr-only" />
      {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </label>
  );
}

/** A field group (fieldset) with a visible legend and an optional linked error. */
export function FieldGroup({
  legend,
  hint,
  error,
  children,
  className,
}: {
  legend: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  return (
    <fieldset className={cn('space-y-2', className)} aria-describedby={[hint ? `${id}-hint` : '', error ? `${id}-error` : ''].join(' ').trim() || undefined} aria-invalid={error ? true : undefined}>
      <legend className="text-sm font-medium text-slate-900">{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-crimson-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}
