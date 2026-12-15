import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Page header — DESIGN.md v5 §4 (editorial typography): optional eyebrow, one h1, a short description and
 * the page's primary actions. One per page.
 */
export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-col gap-4 border-b border-slate-200 pb-5 xl:flex-row xl:items-end xl:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.14em] text-azure-700">{eyebrow}</p>}
        <h1 className="mt-1 break-words font-display text-display-2 lg:text-display-1 font-semibold tracking-[-0.05em] leading-tight text-slate-900">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-base text-slate-700">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
