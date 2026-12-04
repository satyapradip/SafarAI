'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Car } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  DASHBOARD_LOAD_FAILED,
  DASHBOARD_NO_VEHICLE,
  DASHBOARD_NO_VEHICLE_BODY,
  type BatterySummary,
  type SectionState,
  type VehicleSummary,
} from '@/lib/dashboard';

interface VehicleCardProps {
  state: SectionState;
  vehicles: VehicleSummary[];
  /** Battery line for the first vehicle; null while it loads. */
  battery: BatterySummary | null;
  onRetry: () => void;
}

/**
 * The account's vehicle (GET /vehicles) with its battery health from recorded logs (GET /battery/vehicle/:id).
 * Only make, model, year and rated capacity are shown: SOC, connector, consumption and odometer may be schema
 * defaults (lib/dashboard.ts). Battery health is the backend's estimate, labelled as such, or Unknown.
 */
export function VehicleCard({ state, vehicles, battery, onRetry }: VehicleCardProps) {
  const [primary, ...others] = vehicles;

  return (
    <section
      aria-labelledby="vehicle-heading"
      aria-busy={state === 'loading'}
      className="flex flex-col border-t border-slate-200 px-1 py-5 lg:border-l lg:border-t-0 lg:px-6"
      data-testid="dashboard-vehicle"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="vehicle-heading" className="font-display text-lg font-semibold text-slate-900">
          Your vehicle
        </h2>
        <Car className="h-5 w-5 text-slate-400" aria-hidden="true" />
      </div>

      {state === 'loading' && (
        <div className="mt-5 space-y-3" role="status" aria-label="Loading your vehicle">
          <div className="h-6 w-2/3 rounded-badge bg-slate-100" />
          <div className="h-4 w-1/3 rounded-badge bg-slate-100" />
          <div className="mt-6 h-12 rounded-control bg-slate-100" />
        </div>
      )}

      {state === 'error' && (
        <div className="mt-5 flex flex-1 flex-col items-start gap-3" role="alert">
          <StatusBadge kind="unavailable" />
          <p className="text-sm text-slate-700">Your vehicles {DASHBOARD_LOAD_FAILED}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}

      {state === 'empty' && (
        <div className="mt-5 flex-1" role="status" data-testid="dashboard-no-vehicle">
          <p className="font-medium text-slate-900">{DASHBOARD_NO_VEHICLE}</p>
          <p className="mt-1.5 text-sm text-slate-700">{DASHBOARD_NO_VEHICLE_BODY}</p>
        </div>
      )}

      {state === 'ready' && primary && (
        <div className="mt-5 flex flex-1 flex-col">
          <p className="font-display text-display-3 font-semibold text-slate-900">{primary.title}</p>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs font-medium text-slate-500">Model year</dt>
              <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">{primary.year ?? 'Not recorded'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Rated battery</dt>
              <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">
                {primary.ratedCapacityKwh !== null ? `${primary.ratedCapacityKwh} kWh` : 'Not recorded'}
              </dd>
            </div>
          </dl>

          <div className="mt-5 border-t border-slate-200 pt-4" data-testid="dashboard-battery">
            <p className="text-xs font-medium text-slate-500">Battery health</p>
            <BatteryLine battery={battery} />
          </div>

          {others.length > 0 && (
            <p className="mt-4 text-sm text-slate-700">
              Also on your account: {others.map((v) => v.title).join(', ')}
            </p>
          )}

          <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-5">
            <Link
              href="/battery"
              className="inline-flex items-center gap-1.5 rounded-control text-sm font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              Battery health details
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/profile#vehicles"
              className="inline-flex items-center gap-1.5 rounded-control text-sm font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              Vehicle details
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

function BatteryLine({ battery }: { battery: BatterySummary | null }) {
  if (!battery) return <p className="mt-1 text-sm text-slate-500">Loading…</p>;
  if (battery.kind === 'ESTIMATED') {
    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="font-mono text-xl font-medium tabular-nums text-slate-900">{battery.sohPercent.toFixed(1)} %</span>
        <StatusBadge kind="estimated" detail={`${battery.logCount} recorded ${battery.logCount === 1 ? 'log' : 'logs'}`} />
      </div>
    );
  }
  if (battery.kind === 'UNAVAILABLE') {
    return (
      <div className="mt-1.5 space-y-1">
        <StatusBadge kind="unavailable" />
        <p className="text-sm text-slate-700">Battery health could not be loaded.</p>
      </div>
    );
  }
  return (
    <div className="mt-1.5 space-y-1">
      <StatusBadge kind="unknown" />
      <p className="text-sm text-slate-700">No battery logs are recorded, so health is unknown.</p>
    </div>
  );
}
