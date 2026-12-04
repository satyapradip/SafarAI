'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Car, Info } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { formatRecordedDate } from '@/lib/dashboard';
import {
  UNVERIFIED_FIELD_REASON,
  VEHICLES_EMPTY_TITLE,
  formatCapacityKwh,
  type VehicleProfile,
} from '@/lib/vehicles';

interface VehicleListProps {
  state: 'loading' | 'error' | 'empty' | 'ready';
  vehicles: VehicleProfile[];
  error: unknown;
  onRetry: () => void;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  editor?: React.ReactNode;
}

/**
 * The vehicles section of the profile (DOCS/PAGES.md §5.5, §5.16).
 * See lib/vehicles.ts for which stored properties are withheld and why.
 */
export function VehicleList({ state, vehicles, error, onRetry, onAdd, onEdit, onRemove, editor }: VehicleListProps) {
  return (
    <section aria-labelledby="vehicles-heading" aria-busy={state === 'loading'} id="vehicles" className="scroll-mt-24" data-testid="profile-vehicles">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="vehicles-heading" className="font-display text-xl font-semibold text-slate-900">
            Vehicles
          </h2>
        </div>
        {state === 'ready' && (
          <Button type="button" variant="secondary" onClick={onAdd}>Add vehicle</Button>
        )}
      </div>

      <div className="mt-5 space-y-4">
        {editor}
        {state === 'loading' && (
          <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading your vehicles">
            {[0, 1].map((i) => (
              <div key={i} className="h-56 rounded-card border border-slate-200 bg-surface p-6">
                <div className="h-6 w-2/3 rounded-badge bg-slate-100" />
                <div className="mt-4 h-4 w-1/3 rounded-badge bg-slate-100" />
                <div className="mt-8 h-16 rounded-control bg-slate-100" />
              </div>
            ))}
          </div>
        )}

        {state === 'error' && <AccountLoadError error={error} onRetry={onRetry} subject="Your vehicles" headingLevel="h3" />}

        {state === 'empty' && (
          <EmptyState
            icon={<Car className="h-6 w-6" />}
            title={VEHICLES_EMPTY_TITLE}
            description="Add an EV when you know its rated battery capacity, or plan a trip without saving a vehicle."
            headingLevel="h3"
            data-testid="profile-no-vehicle"
            actions={
              <>
                <Button type="button" onClick={onAdd}>Add vehicle</Button>
                <ButtonLink href="/trips/plan" variant="secondary">Plan a trip</ButtonLink>
              </>
            }
          />
        )}

        {state === 'ready' && (
          <ul className="grid gap-4 md:grid-cols-2">
            {vehicles.map((vehicle) => (
              <li key={vehicle.id}>
                <VehicleItem vehicle={vehicle} onEdit={() => onEdit(vehicle.id)} onRemove={() => onRemove(vehicle.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function VehicleItem({ vehicle, onEdit, onRemove }: { vehicle: VehicleProfile; onEdit: () => void; onRemove: () => void }) {
  const titleId = `vehicle-${vehicle.id}`;
  return (
    <article aria-labelledby={titleId} className="flex h-full flex-col rounded-card border border-slate-200 bg-surface p-6" data-testid="vehicle-item">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={titleId} className="break-words font-display text-lg font-semibold text-slate-900">
            {vehicle.title}
          </h3>
          {vehicle.addedAt && (
            <p className="mt-0.5 text-sm text-slate-500">
              Added <time dateTime={vehicle.addedAt}>{formatRecordedDate(vehicle.addedAt)}</time>
            </p>
          )}
        </div>
        <Badge tone="neutral">On your account</Badge>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5">
        <div>
          <dt className="text-xs font-medium text-slate-500">Model year</dt>
          <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">
            {vehicle.year ?? <span className="font-sans text-sm text-slate-500">Not recorded</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Rated battery capacity</dt>
          <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-900">
            {vehicle.ratedCapacityKwh !== null ? (
              formatCapacityKwh(vehicle.ratedCapacityKwh)
            ) : (
              <span className="font-sans text-sm text-slate-500">Not recorded</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-5 rounded-control bg-surface-subtle p-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Not verified
        </p>
        <p className="mt-1 text-xs text-slate-600">{UNVERIFIED_FIELD_REASON}</p>
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Properties not verified">
          {vehicle.unverifiedFields.map((label) => (
            <li key={label} className="rounded-badge border border-dashed border-slate-300 px-2 py-0.5 text-xs text-slate-700">
              {label}
            </li>
          ))}
        </ul>
      </div>

      <Link
        href={`/battery?vehicle=${encodeURIComponent(vehicle.id)}`}
        className="mt-auto inline-flex items-center gap-1.5 self-start rounded-control pt-5 text-sm font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
      >
        Battery health for this vehicle
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onEdit}>Edit vehicle</Button>
        <Button type="button" variant="secondary" size="sm" onClick={onRemove}>Remove vehicle</Button>
      </div>
    </article>
  );
}
