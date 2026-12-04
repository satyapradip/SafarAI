'use client';

import React, { Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BatteryWarning, Car, Gauge, RefreshCw } from 'lucide-react';
import type { BatteryHealthResponse, VehicleDto } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { PageHeader } from '@/components/ui/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { BatteryEstimatePanel, LiveBatteryCard } from '@/components/battery/BatteryPanels';
import { BATTERY_STATE_COPY, deriveBatteryHealthState } from '@/lib/battery-health-state';
import { batteryEstimateView } from '@/lib/battery-view';
import { vehicleProfiles } from '@/lib/vehicles';

/**
 * Battery (DOCS/PAGES.md §5.11, DEC-069). Signed-in only. Data: `GET /vehicles` and `GET /battery/vehicle/:id`
 * for the chosen vehicle (`?vehicle=<id>`, default the oldest). Recorded log values and model estimates are
 * labelled apart (lib/battery-view.ts); live charge level is unavailable because no telemetry source exists.
 * No fallback vehicle or dataset: loading, empty, unknown and error states say what is missing.
 */
export default function BatteryPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading battery health…" className="min-h-[40vh]" />}>
      <BatteryContent />
    </Suspense>
  );
}

function BatteryContent() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const vehiclesQuery = useQuery({
    queryKey: ['account', userId, 'vehicles'],
    queryFn: () => apiClient<VehicleDto[]>('/vehicles'),
    enabled: userId !== null,
  });
  const vehicles = vehicleProfiles(vehiclesQuery.data);

  // The requested vehicle only if it is one of this account's; otherwise the oldest (the backend's primary).
  const requested = searchParams.get('vehicle');
  const selected = vehicles.find((v) => v.id === requested) ?? vehicles[0] ?? null;
  const selectedId = selected?.id ?? null;

  const healthQuery = useQuery({
    queryKey: ['account', userId, 'battery', selectedId],
    queryFn: () => apiClient<BatteryHealthResponse>(`/battery/vehicle/${encodeURIComponent(selectedId ?? '')}`),
    enabled: selectedId !== null,
  });

  const selectVehicle = (id: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('vehicle', id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const view = deriveBatteryHealthState({
    vehiclesLoaded: vehiclesQuery.isSuccess,
    vehicleCount: vehicles.length,
    health: healthQuery.data ?? null,
    healthFailed: healthQuery.isError,
  });
  const estimate = view.kind === 'ESTIMATED' ? batteryEstimateView(view.health) : null;
  const isRefreshing = vehiclesQuery.isFetching || healthQuery.isFetching;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Battery"
        title="Battery health"
        description="Estimated from the battery logs recorded for your vehicle. SafarAI is not connected to your vehicle, so there is no live reading."
        actions={
          vehicles.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                void vehiclesQuery.refetch();
                if (selectedId) void healthQuery.refetch();
              }}
              disabled={isRefreshing}
            >
              <RefreshCw className={isRefreshing ? 'h-4 w-4 motion-safe:animate-spin' : 'h-4 w-4'} aria-hidden="true" />
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
          )
        }
      />

      {vehiclesQuery.isPending && <LoadingState label="Loading your vehicles…" className="min-h-[30vh]" />}

      {vehiclesQuery.isError && <AccountLoadError error={vehiclesQuery.error} onRetry={() => void vehiclesQuery.refetch()} subject="Your vehicles" />}

      {vehiclesQuery.isSuccess && view.kind === 'NO_VEHICLE' && (
        <EmptyState
          icon={<Car className="h-6 w-6" />}
          title={BATTERY_STATE_COPY.NO_VEHICLE.title}
          description={`${BATTERY_STATE_COPY.NO_VEHICLE.body} Vehicles cannot be added in SafarAI yet.`}
          data-testid="battery-state-no_vehicle"
          actions={<ButtonLink href="/profile#vehicles" variant="secondary">View your profile</ButtonLink>}
        />
      )}

      {selected && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            {vehicles.length > 1 ? (
              <Field label="Vehicle" className="w-full max-w-sm">
                {(control) => (
                  <Select {...control} value={selected.id} onChange={(e) => selectVehicle(e.target.value)}>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                        {v.year ? ` (${v.year})` : ''}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : (
              <p className="flex items-center gap-2 text-sm text-slate-700">
                <Car className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>
                  Vehicle: <span className="font-medium text-slate-900">{selected.title}</span>
                  {selected.year ? ` (${selected.year})` : ''}
                </span>
              </p>
            )}

            {healthQuery.isPending && <LoadingState label="Loading battery health…" className="min-h-[24vh]" />}

            {healthQuery.isError && (
              <AccountLoadError error={healthQuery.error} onRetry={() => void healthQuery.refetch()} subject="Battery health" />
            )}

            {view.kind === 'NO_HISTORY' && (
              <EmptyState
                icon={<BatteryWarning className="h-6 w-6" />}
                title={BATTERY_STATE_COPY.NO_HISTORY.title}
                description={BATTERY_STATE_COPY.NO_HISTORY.body}
                data-testid="battery-state-no_history"
              />
            )}

            {view.kind === 'ESTIMATED' && estimate && <BatteryEstimatePanel view={estimate} />}
          </div>

          <aside className="min-w-0 space-y-6" aria-label="Live battery and planning">
            <LiveBatteryCard />
            <div className="rounded-card border border-slate-200 bg-surface p-6">
              <p className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
                <Gauge className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Planning a trip
              </p>
              <p className="mt-2 text-sm text-slate-700">
                Trip planning uses the charge level you enter for each trip, not a stored or live value.
              </p>
              <ButtonLink href="/trips/plan" variant="secondary" size="sm" className="mt-4">
                Plan a trip
              </ButtonLink>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
