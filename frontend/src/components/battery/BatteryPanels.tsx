'use client';

import React from 'react';
import { PlugZap } from 'lucide-react';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatRecordedDate } from '@/lib/dashboard';
import { formatCapacityKwh } from '@/lib/vehicles';
import { formatOneDecimal, relativeAge, type BatteryEstimateView, type RecordedBatteryFacts } from '@/lib/battery-view';

/**
 * Battery page panels (DEC-069). Recorded values carry "Recorded" with the log date; model values carry
 * "Estimated". See lib/battery-view.ts for what is withheld and why.
 */
export function BatteryEstimatePanel({ view }: { view: BatteryEstimateView }) {
  const age = relativeAge(view.latest.recordedAt);
  return (
    <div className="space-y-6" data-testid="battery-estimate">
      <p className="text-sm text-slate-700" data-testid="battery-health-basis">
        Based on {view.logCount} recorded battery {view.logCount === 1 ? 'log' : 'logs'}. The latest was recorded{' '}
        <time dateTime={view.latest.recordedAt}>{formatRecordedDate(view.latest.recordedAt)}</time>
        {age ? ` (${age})` : ''}. Values do not update until a new log is recorded.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Figure
          label="State of health, latest log"
          value={view.latest.sohPercent !== null ? `${formatOneDecimal(view.latest.sohPercent)} %` : null}
          badge={<StatusBadge kind="sourced" label="Recorded" detail={formatRecordedDate(view.latest.recordedAt)} />}
          note="The reading stored in your most recent battery log."
          emphasis
        />
        <Figure
          label="State of health, model estimate"
          value={view.modelSohPercent !== null ? `${formatOneDecimal(view.modelSohPercent)} %` : null}
          badge={<StatusBadge kind="estimated" />}
          note="Calculated by SafarAI from the log’s charge cycles, fast charges and heat exposure. Not a diagnosis or warranty assessment."
          emphasis
        />
        <Figure
          label="Rated battery capacity"
          value={view.ratedCapacityKwh !== null ? formatCapacityKwh(view.ratedCapacityKwh) : null}
          note="Stored on your vehicle record."
        />
        <Figure
          label="Usable capacity"
          value={view.estimatedUsableKwh !== null ? formatCapacityKwh(view.estimatedUsableKwh) : null}
          badge={<StatusBadge kind="estimated" />}
          note="Rated capacity × model state of health × 92 % usable (a planning assumption)."
        />
      </div>

      <section aria-labelledby="battery-usage-heading" className="rounded-card border border-slate-200 bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="battery-usage-heading" className="font-display text-lg font-semibold text-slate-900">
            Usage in the latest log
          </h2>
          <StatusBadge kind="sourced" label="Recorded" detail={formatRecordedDate(view.latest.recordedAt)} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          <Fact label="Charge cycles" value={view.latest.totalChargeCycles?.toLocaleString('en-IN') ?? null} />
          <Fact label="DC fast charges" value={view.latest.fastChargeCount?.toLocaleString('en-IN') ?? null} />
          <Fact
            label="Fast-charge share"
            value={view.latest.fastChargeSharePercent !== null ? `${view.latest.fastChargeSharePercent} %` : null}
            missing="Needs charge cycles"
          />
          <Fact label="Average temperature" value={view.latest.avgTemperatureC !== null ? `${formatOneDecimal(view.latest.avgTemperatureC)} °C` : null} />
          <Fact label="High-temperature hours" value={view.latest.highTempExposureHrs !== null ? formatOneDecimal(view.latest.highTempExposureHrs) : null} />
        </dl>
      </section>

      <LogHistory history={view.history} />
    </div>
  );
}

function Figure({ label, value, badge, note, emphasis }: { label: string; value: string | null; badge?: React.ReactNode; note: string; emphasis?: boolean }) {
  return (
    <div className="flex flex-col rounded-card border border-slate-200 bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">{label}</p>
        {badge}
      </div>
      <p className={emphasis ? 'mt-3 font-mono text-display-3 font-medium tabular-nums text-slate-900' : 'mt-3 font-mono text-xl font-medium tabular-nums text-slate-900'}>
        {value ?? <span className="font-sans text-base font-normal text-slate-500">Not recorded</span>}
      </p>
      <p className="mt-2 text-xs text-slate-600">{note}</p>
    </div>
  );
}

function Fact({ label, value, missing = 'Not recorded' }: { label: string; value: string | null; missing?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">
        {value ?? <span className="font-sans text-sm text-slate-500">{missing}</span>}
      </dd>
    </div>
  );
}

function LogHistory({ history }: { history: RecordedBatteryFacts[] }) {
  return (
    <section aria-labelledby="battery-history-heading" className="rounded-card border border-slate-200 bg-surface">
      <div className="border-b border-slate-200 px-6 py-5">
        <h2 id="battery-history-heading" className="font-display text-lg font-semibold text-slate-900">
          Recorded logs
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">Newest first. State of health as stored in each log.</p>
      </div>
      {/* Scrolls sideways on narrow screens; focusable so keyboard users can scroll it, and named for screen readers. */}
      <div
        className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-azure-500"
        role="region"
        aria-labelledby="battery-history-heading"
        tabIndex={0}
      >
        <table className="w-full min-w-[30rem] text-left text-sm">
          <thead>
            <tr className="text-xs font-medium text-slate-500">
              <th scope="col" className="px-6 py-3 font-medium">Recorded</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Health</th>
              <th scope="col" className="px-3 py-3 text-right font-medium">Cycles</th>
              <th scope="col" className="px-6 py-3 text-right font-medium">Fast charges</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {history.map((log, i) => (
              <tr key={`${log.recordedAt}-${i}`}>
                <td className="px-6 py-3 text-slate-900">
                  <time dateTime={log.recordedAt}>{formatRecordedDate(log.recordedAt) || 'Unknown date'}</time>
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900">
                  {log.sohPercent !== null ? `${formatOneDecimal(log.sohPercent)} %` : <span className="font-sans text-slate-500">Not recorded</span>}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-900">
                  {log.totalChargeCycles?.toLocaleString('en-IN') ?? <span className="font-sans text-slate-500">—</span>}
                </td>
                <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-900">
                  {log.fastChargeCount?.toLocaleString('en-IN') ?? <span className="font-sans text-slate-500">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Live charge level: always unavailable, because SafarAI has no vehicle telemetry source (PAGES.md §5.11). */
export function LiveBatteryCard() {
  return (
    <section aria-labelledby="live-battery-heading" className="rounded-card border border-dashed border-slate-300 bg-surface p-6" data-testid="battery-live-unavailable">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="live-battery-heading" className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
          <PlugZap className="h-4 w-4 text-slate-400" aria-hidden="true" />
          Live charge level
        </h2>
        <StatusBadge kind="unavailable" />
      </div>
      <p className="mt-2 text-sm text-slate-700">
        SafarAI is not connected to your vehicle, so it cannot show the current charge level, range or charging
        status. Nothing is estimated in its place.
      </p>
    </section>
  );
}
