import * as React from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Notice — an inline message within a page or form (DESIGN.md v5 §28): what is unknown, estimated,
 * unavailable or failed, and what to do next. `critical` is announced as an alert; the others as status.
 */
export type NoticeTone = 'info' | 'positive' | 'warning' | 'critical';

const TONES: Record<NoticeTone, { box: string; icon: React.ElementType; iconClass: string }> = {
  info: { box: 'border-azure-100 bg-azure-50', icon: Info, iconClass: 'text-azure-600' },
  positive: { box: 'border-emerald-600/20 bg-emerald-50', icon: CheckCircle2, iconClass: 'text-emerald-600' },
  warning: { box: 'border-amber-500/30 bg-amber-50', icon: AlertTriangle, iconClass: 'text-amber-700' },
  critical: { box: 'border-crimson-600/25 bg-crimson-50', icon: OctagonAlert, iconClass: 'text-crimson-600' },
};

export interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  children?: React.ReactNode;
  /** Buttons or links shown after the message. */
  actions?: React.ReactNode;
  className?: string;
  'data-testid'?: string;
}

export function Notice({ tone = 'info', title, children, actions, className, ...rest }: NoticeProps) {
  const { box, icon: Icon, iconClass } = TONES[tone];
  return (
    <div
      role={tone === 'critical' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-card border px-4 py-3 text-sm text-slate-700', box, className)}
      data-testid={rest['data-testid']}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-slate-900">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
        {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
