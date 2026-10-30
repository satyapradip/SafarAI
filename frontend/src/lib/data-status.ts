/**
 * Provenance badges (DESIGN.md §5.5, §8). Every badge has text, so colour is never the only signal, and
 * "Live" is only for a real live source.
 */
export type DataStatusKind = 'live' | 'estimated' | 'unknown' | 'unavailable' | 'not-connected' | 'sourced' | 'critical';

export interface DataStatusStyle {
  label: string;
  /** Tailwind classes (v5 tokens only). */
  className: string;
  /** Whether a pulse is allowed: only for a genuinely live source (§30). */
  pulse: boolean;
}

export const DATA_STATUS: Record<DataStatusKind, DataStatusStyle> = {
  live: { label: 'Live', className: 'bg-cyan-500/10 text-cyan-700 border-cyan-500/30', pulse: true },
  estimated: { label: 'Estimated', className: 'bg-slate-100 text-slate-700 border-slate-200', pulse: false },
  unknown: { label: 'Unknown', className: 'bg-surface text-slate-700 border-slate-400 border-dashed', pulse: false },
  unavailable: { label: 'Unavailable', className: 'bg-amber-50 text-amber-700 border-amber-500/30', pulse: false },
  'not-connected': { label: 'Not connected', className: 'bg-amber-50 text-amber-700 border-amber-500/30', pulse: false },
  sourced: { label: 'Sourced', className: 'bg-emerald-50 text-emerald-700 border-emerald-600/30', pulse: false },
  critical: { label: 'Critical', className: 'bg-crimson-50 text-crimson-700 border-crimson-600/30', pulse: false },
};

/** The badge text: the kind's label, or a more specific label, plus optional detail ("Updated 4 min ago"). */
export function dataStatusText(kind: DataStatusKind, label?: string, detail?: string): string {
  const main = label?.trim() || DATA_STATUS[kind].label;
  return detail?.trim() ? `${main} · ${detail.trim()}` : main;
}
