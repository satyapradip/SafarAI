'use client';

import React from 'react';
import { DRIVE_TIME_UNKNOWN, ROUGH_DISTANCE_EXPLANATION, ROUGH_DISTANCE_LABEL } from '@/lib/trip-estimates';
import { resolvePlace } from '@/lib/place-selection';
import { CONNECTOR_LABELS } from '@/lib/trip-plan';
import { PREFERENCE_LABELS, type PlannerForm, type SavedVehicleOption } from '@/lib/trip-planner-form';
import { formatDistanceKm } from '@/lib/dashboard';

/**
 * The plan before it is submitted (DESIGN.md §12): only what the traveler entered. The distance is the labelled
 * straight-line estimate (route distance and drive time come from the routing provider after submitting).
 */
export function PlannerSummary({
  form,
  savedVehicles,
  roughDistanceKm,
  children,
}: {
  form: PlannerForm;
  savedVehicles: readonly SavedVehicleOption[];
  roughDistanceKm: number | null;
  children: React.ReactNode;
}) {
  const origin = resolvePlace(form.origin);
  const destination = resolvePlace(form.destination);
  const saved = form.vehicle?.kind === 'saved' ? savedVehicles.find((v) => v.id === (form.vehicle as { vehicleId: string }).vehicleId) : undefined;
  const vehicle =
    form.mode !== 'EV'
      ? 'Petrol or diesel'
      : saved
        ? `${saved.make} ${saved.model} · ${saved.batteryCapacityKwh} kWh`
        : form.vehicle?.kind === 'manual' && form.manualVehicleName.trim()
          ? `${form.manualVehicleName.trim()}${form.manualCapacityKwh ? ` · ${form.manualCapacityKwh} kWh` : ''}`
          : null;
  const c = form.conditions;

  const rows: Array<{ label: string; value: React.ReactNode | null }> = [
    { label: 'Date', value: form.startDate ? `${form.startDate} · ${form.durationDays} ${form.durationDays === 1 ? 'day' : 'days'}` : null },
    { label: 'Vehicle', value: vehicle },
    ...(form.mode === 'EV'
      ? [
          { label: 'Battery now', value: form.startingSocPercent ? <span className="font-mono tabular-nums">{form.startingSocPercent} %</span> : null },
          {
            label: 'Conditions',
            value:
              c.ambientTemperatureC || c.payloadKg || c.hvacActive !== null
                ? [
                    c.ambientTemperatureC && `${c.ambientTemperatureC} °C outside`,
                    c.hvacActive === true ? `AC on${c.targetCabinTempC ? ` (${c.targetCabinTempC} °C)` : ''}` : c.hvacActive === false ? 'AC off' : null,
                    c.payloadKg && `${c.payloadKg} kg load`,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : null,
          },
          { label: 'Connectors', value: c.supportedConnectors.length > 0 ? c.supportedConnectors.map((x) => CONNECTOR_LABELS[x]).join(', ') : 'Not stated (unknown)' },
        ]
      : []),
    { label: 'Preferences', value: `${form.travelerCount} · ${PREFERENCE_LABELS.group[form.groupType]} · ${form.interests.map((i) => PREFERENCE_LABELS.interest[i]).join(', ')}` },
  ];

  return (
    <section aria-labelledby="planner-summary-heading" className="space-y-5 rounded-card border border-slate-200 bg-surface p-5 shadow-raised sm:p-6" data-testid="planner-summary">
      <h2 id="planner-summary-heading" className="text-xs font-semibold uppercase tracking-[0.08em] text-azure-700">
        Your trip
      </h2>

      <div className="flex items-stretch gap-3">
        <div className="flex w-3 shrink-0 flex-col items-center py-1.5" aria-hidden="true">
          <span className="h-3 w-3 rounded-pill border-2 border-azure-600 bg-surface" />
          <span className="my-1 w-0.5 flex-1 rounded-pill bg-slate-200" />
          <span className="h-3 w-3 rounded-pill bg-azure-600" />
        </div>
        <div className="min-w-0 space-y-3">
          <p className="truncate font-display text-base font-semibold text-slate-900">
            <span className="sr-only">From: </span>
            {origin?.name ?? <span className="font-sans text-sm font-normal text-slate-500">Starting point not chosen</span>}
          </p>
          <p className="truncate font-display text-base font-semibold text-slate-900">
            <span className="sr-only">To: </span>
            {destination?.name ?? <span className="font-sans text-sm font-normal text-slate-500">Destination not chosen</span>}
          </p>
        </div>
      </div>

      <div className="rounded-control bg-surface-subtle p-3.5">
        <p className="text-xs font-medium text-slate-500">{ROUGH_DISTANCE_LABEL}</p>
        <p className="mt-0.5 font-mono text-lg tabular-nums text-slate-900">{roughDistanceKm !== null ? `≈ ${formatDistanceKm(roughDistanceKm)}` : '—'}</p>
        <p className="mt-1 text-xs text-slate-500">{ROUGH_DISTANCE_EXPLANATION}</p>
        <p className="mt-0.5 text-xs text-slate-500">{DRIVE_TIME_UNKNOWN}</p>
      </div>

      <dl className="space-y-2.5 text-sm">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="shrink-0 text-slate-500">{label}</dt>
            <dd className="min-w-0 text-right text-slate-900">{value ?? <span className="text-slate-500">Not entered</span>}</dd>
          </div>
        ))}
      </dl>

      <div data-avoid-floating="" className="space-y-3 border-t border-slate-200 pt-5">{children}</div>
    </section>
  );
}
