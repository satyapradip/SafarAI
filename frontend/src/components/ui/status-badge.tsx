import * as React from 'react';
import { DATA_STATUS, dataStatusText, type DataStatusKind } from '@/lib/data-status';
import { cn } from '@/lib/utils';

/**
 * Provenance / data-status badge — DESIGN.md v5 §5.5, §8 (`DataStatus`). Always text, never colour alone:
 *   <StatusBadge kind="estimated" />
 *   <StatusBadge kind="sourced" label="Open Charge Map" detail="Updated 3h ago" />
 * `live` is only for a real live source.
 */
export interface StatusBadgeProps {
  kind: DataStatusKind;
  /** Replaces the default label (e.g. a source name). */
  label?: string;
  /** Appended after a separator, e.g. "Updated 4 min ago". */
  detail?: string;
  className?: string;
}

export function StatusBadge({ kind, label, detail, className }: StatusBadgeProps) {
  const style = DATA_STATUS[kind];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-badge border px-2 py-0.5 text-xs font-medium leading-5',
        style.className,
        className
      )}
      data-status={kind}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full bg-current', style.pulse && 'motion-safe:animate-pulse')} aria-hidden="true" />
      {dataStatusText(kind, label, detail)}
    </span>
  );
}
