import type { BatteryHealthEstimate, BatteryHealthLogDto } from '@safarai/types';

/**
 * What the Battery page shows for a vehicle with recorded battery logs (DOCS/PAGES.md §5.11, DEC-069).
 *
 * Two kinds of figure, never mixed:
 * - **Recorded**: values stored in a battery log (`POST /battery/vehicle/:id/logs`) — the SOH reading, charge
 *   cycles, DC fast charges, average and high-temperature exposure, and when the log was recorded.
 * - **Estimated**: the backend's rule-based model (`SohEstimator`). Its SOH is computed from the latest log's
 *   counters (clamped to 60–100 %), not read from the battery, and its usable capacity applies the 92 % usable
 *   planning assumption. Both are labelled estimates.
 *
 * Deliberately not shown, although the API returns them:
 * - `estimatedRemainingLifetimeKm`: rests on an unsourced assumption (200,000 km to 70 % SOH), not on this vehicle.
 * - `fastChargeRatioPercent` when the log has no charge cycles: the backend reports 0 %, which would be a
 *   fabricated zero; the ratio is computed here only when cycles > 0.
 * - `actionableTips`: fixed rule text, including praise ("Excellent charging profile") that a 0 % ratio can
 *   trigger without evidence.
 * Live charge level is never shown: SafarAI has no vehicle telemetry source.
 */

export interface RecordedBatteryFacts {
  recordedAt: string;
  sohPercent: number | null;
  totalChargeCycles: number | null;
  fastChargeCount: number | null;
  /** Fast charges as a share of cycles; null without cycles (never a 0 % stand-in). */
  fastChargeSharePercent: number | null;
  avgTemperatureC: number | null;
  highTempExposureHrs: number | null;
}

export interface BatteryEstimateView {
  latest: RecordedBatteryFacts;
  /** Model SOH; null if out of range. */
  modelSohPercent: number | null;
  /** Rated capacity stored on the vehicle; null if not positive. */
  ratedCapacityKwh: number | null;
  /** Model usable capacity; null if not positive. */
  estimatedUsableKwh: number | null;
  logCount: number;
  /** Recorded logs, newest first. */
  history: RecordedBatteryFacts[];
}

const finite = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return value !== null && value !== undefined && Number.isFinite(n) ? n : null;
};
const nonNegative = (value: unknown): number | null => {
  const n = finite(value);
  return n !== null && n >= 0 ? n : null;
};
const percent = (value: unknown): number | null => {
  const n = finite(value);
  return n !== null && n > 0 && n <= 100 ? n : null;
};
const positive = (value: unknown): number | null => {
  const n = finite(value);
  return n !== null && n > 0 ? n : null;
};

export function recordedFacts(log: BatteryHealthLogDto): RecordedBatteryFacts {
  const cycles = nonNegative(log.totalChargeCycles);
  const fast = nonNegative(log.fastChargeCount);
  return {
    recordedAt: log.recordedAt,
    sohPercent: percent(log.sohPercent),
    totalChargeCycles: cycles,
    fastChargeCount: fast,
    fastChargeSharePercent: cycles !== null && cycles > 0 && fast !== null && fast <= cycles ? Math.round((fast / cycles) * 100) : null,
    avgTemperatureC: finite(log.avgTemperatureC),
    highTempExposureHrs: nonNegative(log.highTempExposureHrs),
  };
}

const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
};

export function batteryEstimateView(health: BatteryHealthEstimate): BatteryEstimateView | null {
  const history = [...health.historicalLogs].sort((a, b) => time(b.recordedAt) - time(a.recordedAt)).map(recordedFacts);
  const latest = history[0];
  if (!latest) return null;
  return {
    latest,
    modelSohPercent: percent(health.currentSohPercent),
    ratedCapacityKwh: positive(health.nominalCapacityKwh),
    estimatedUsableKwh: positive(health.currentUsableCapacityKwh),
    logCount: history.length,
    history,
  };
}

/** "today", "yesterday", "5 days ago", "3 months ago", "2 years ago"; '' for an unparseable or future time. */
export function relativeAge(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const days = Math.floor((now.getTime() - t) / 86_400_000);
  if (days < 0) return '';
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months} months ago`;
  return `${Math.floor(days / 365.25)} years ago`;
}

/** Up to one decimal, trailing zero dropped: 96.7, 97. */
export function formatOneDecimal(value: number): string {
  return Number(value.toFixed(1)).toLocaleString('en-IN');
}
