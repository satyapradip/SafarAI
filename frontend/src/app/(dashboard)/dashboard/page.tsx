'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Compass, RefreshCw } from 'lucide-react';
import type { BatteryHealthResponse, TripDto, VehicleDto } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { useLastPlannedTrip } from '@/lib/use-last-planned-trip';
import { useStoredPlanSession } from '@/lib/use-stored-plan-session';
import { Button, ButtonLink } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { JourneyCard } from '@/components/dashboard/JourneyCard';
import { VehicleCard } from '@/components/dashboard/VehicleCard';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { RecentTrips } from '@/components/dashboard/RecentTrips';
import {
  batterySummary,
  firstName,
  greetingFor,
  recentTripRows,
  sectionState,
  summarizeVehicle,
} from '@/lib/dashboard';

/**
 * Dashboard (DOCS/PAGES.md §5.4, DESIGN.md §11, DEC-063). Signed-in only (RequireAuth in the app shell).
 * Data: GET /vehicles, GET /trips, GET /battery/vehicle/:id for the first vehicle, and the trip last planned in
 * this browser. Every section has loading, error (with retry) and empty states; nothing is invented to fill one.
 * Weather is not shown: it needs a corridor and a configured provider, and an always-unavailable card adds noise.
 */
export default function DashboardPage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastTrip = useLastPlannedTrip();

  // Keys carry the user id, so another account's data is never served from the cache after a switch.
  const vehiclesQuery = useQuery({
    queryKey: ['dashboard', userId, 'vehicles'],
    queryFn: () => apiClient<VehicleDto[]>('/vehicles'),
    enabled: userId !== null,
  });
  const tripsQuery = useQuery({
    queryKey: ['dashboard', userId, 'trips'],
    queryFn: () => apiClient<TripDto[]>('/trips'),
    enabled: userId !== null,
  });

  const vehicles = (vehiclesQuery.data ?? []).map(summarizeVehicle);
  const primaryVehicleId = vehicles[0]?.id ?? null;
  const batteryQuery = useQuery({
    queryKey: ['dashboard', userId, 'battery', primaryVehicleId],
    queryFn: () => apiClient<BatteryHealthResponse>(`/battery/vehicle/${encodeURIComponent(primaryVehicleId ?? '')}`),
    enabled: primaryVehicleId !== null,
  });

  // The stored plan points at a trip-intent session, which the backend keeps for 24 hours (and only for its
  // creator). Checked once, shared with the header and sidebar, so no link points at a plan that is gone.
  const { status: storedSession } = useStoredPlanSession(lastTrip);

  const trips = tripsQuery.data ?? [];
  const isRefreshing = vehiclesQuery.isFetching || tripsQuery.isFetching || batteryQuery.isFetching;
  const updatedAt = Math.max(vehiclesQuery.dataUpdatedAt, tripsQuery.dataUpdatedAt);

  const refresh = () => {
    void vehiclesQuery.refetch();
    void tripsQuery.refetch();
    if (primaryVehicleId) void batteryQuery.refetch();
  };

  const name = firstName(user?.name);
  const now = new Date();

  return (
    <div className="space-y-8 lg:space-y-10">
      <PageHeader
        eyebrow={now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={name ? `${greetingFor(now)}, ${name}` : greetingFor(now)}
        description="Your journey, vehicle and recorded trips in one place."
        actions={
          <>
            <Button variant="secondary" onClick={refresh} disabled={isRefreshing} aria-describedby="dashboard-updated">
              <RefreshCw className={isRefreshing ? 'h-4 w-4 motion-safe:animate-spin' : 'h-4 w-4'} aria-hidden="true" />
              {isRefreshing ? 'Refreshing…' : 'Refresh'}
            </Button>
            <ButtonLink href="/trips/plan" variant="primary">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Plan a trip
            </ButtonLink>
          </>
        }
      />
      <p id="dashboard-updated" className="sr-only" aria-live="polite">
        {updatedAt > 0 && !isRefreshing
          ? `Updated at ${new Date(updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
          : ''}
      </p>

      <div className="grid gap-6 lg:grid-cols-3">
        <JourneyCard
          trip={lastTrip}
          session={storedSession}
          className="lg:col-span-2"
        />
        <VehicleCard
          state={sectionState({ isPending: vehiclesQuery.isPending, isError: vehiclesQuery.isError, count: vehicles.length })}
          vehicles={vehicles}
          battery={batteryQuery.isPending ? null : batterySummary(batteryQuery.data, batteryQuery.isError)}
          onRetry={() => void vehiclesQuery.refetch()}
        />
      </div>

      <QuickActions />

      <RecentTrips
        state={sectionState({ isPending: tripsQuery.isPending, isError: tripsQuery.isError, count: trips.length })}
        rows={recentTripRows(trips)}
        total={trips.length}
        onRetry={() => void tripsQuery.refetch()}
      />
    </div>
  );
}
