'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Form fields — DESIGN.md v5 §5.5. <Field> owns the label, hint and error and links them to its control by id,
 * so a label is never left unconnected and an error is announced with the control.
 *
 *   <Field label="Email" error={errors.email}>
 *     {(control) => <Input type="email" {...control} />}
 *   </Field>
 */
export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  required?: boolean;
}

export interface FieldProps {
  label: string;
  hint?: string;
  /** Validation message; when set the control is marked invalid and the message is linked to it. */
  error?: string | null;
  required?: boolean;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
  className?: string;
  children: (control: FieldControlProps) => React.ReactNode;
}

export function Field({ label, hint, error, required, hideLabel, className, children }: FieldProps) {
  const id = React.useId();
  const controlId = `${id}-control`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={controlId} className={cn('block text-sm font-medium text-slate-900', hideLabel && 'sr-only')}>
        {label}
        {required && (
          <span className="text-crimson-600" aria-hidden="true">
            {' '}*
          </span>
        )}
      </label>
      {children({ id: controlId, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, required })}
      {hint && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-crimson-700">
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL =
  'w-full rounded-control border border-slate-200 bg-surface px-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-500 ' +
  'transition-colors duration-micro ease-standard hover:border-slate-300 ' +
  'focus:outline-none focus-visible:border-azure-500 focus-visible:ring-2 focus-visible:ring-azure-500/30 ' +
  'aria-[invalid=true]:border-crimson-600 aria-[invalid=true]:focus-visible:ring-crimson-600/30 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 read-only:bg-surface-subtle';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = 'text', ...props }, ref) => (
    <input ref={ref} type={type} className={cn(CONTROL, 'min-h-[44px] py-2.5', className)} {...props} />
  )
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref} className={cn(CONTROL, 'min-h-[44px] cursor-pointer py-2.5 pr-9', className)} {...props} />
  )
);
Select.displayName = 'Select';

export const Textarea =React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...props }, ref) => (
    <textarea ref={ref} rows={rows} className={cn(CONTROL, 'py-2.5', className)} {...props} />
  )
);
Textarea.displayName = 'Textarea';
