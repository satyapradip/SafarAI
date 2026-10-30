import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Empty and error states — DESIGN.md v5 §28. Every list or data view needs one; nothing is invented to fill
 * the space. Actions are passed as buttons/links (e.g. <Button>, <ButtonLink>).
 */
export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Heading level for the title within the page outline (default h2). */
  headingLevel?: 'h2' | 'h3';
  className?: string;
  /** For tests and analytics. */
  'data-testid'?: string;
}

export function EmptyState({ icon, title, description, actions, headingLevel = 'h2', className, ...rest }: EmptyStateProps) {
  const Heading = headingLevel;
  return (
    <div
      role="status"
      className={cn('rounded-card border border-slate-200 bg-surface px-6 py-10 text-center', className)}
      data-testid={rest['data-testid']}
    >
      {icon && (
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center text-slate-400" aria-hidden="true">
          {icon}
        </div>
      )}
      <Heading className="font-display text-lg font-semibold text-slate-900">{title}</Heading>
      {description && <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-700">{description}</p>}
      {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-3">{actions}</div>}
    </div>
  );
}

/** A failed load or action: announced as an alert, with a way forward (usually Retry). */
export function ErrorState({ title, description, actions, headingLevel = 'h2', className, ...rest }: Omit<EmptyStateProps, 'icon'>) {
  const Heading = headingLevel;
  return (
    <div
      role="alert"
      className={cn('rounded-card border border-crimson-600/30 bg-crimson-50 px-6 py-8 text-center', className)}
      data-testid={rest['data-testid']}
    >
      <AlertTriangle className="mx-auto mb-3 h-6 w-6 text-crimson-600" aria-hidden="true" />
      <Heading className="font-display text-lg font-semibold text-slate-900">{title}</Heading>
      {description && <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-700">{description}</p>}
      {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-3">{actions}</div>}
    </div>
  );
}
