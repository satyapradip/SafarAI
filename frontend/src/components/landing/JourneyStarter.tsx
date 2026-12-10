'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, ArrowUpDown } from 'lucide-react';
import { wizardPrefillHref } from '@/lib/place-selection';
import { Input } from '@/components/ui/field';

/**
 * Landing trip starter. It collects only what it passes on: the two place names go to the trip wizard as search
 * text (`/trips/plan?from=&to=`, lib/place-selection.ts), where the traveler chooses each place from results.
 * Nothing is prefilled: no vehicle, battery level, route or location is assumed.
 */
export function JourneyStarter() {
  const router = useRouter();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(wizardPrefillHref(origin, destination));
  };

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="trip-starter-title"
      // The floating Copilot button hides while it would cover the trip starter (phones).
      data-avoid-floating=""
      className="journey-glass rounded-panel border border-slate-200/80 p-4 shadow-overlay sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h2 id="trip-starter-title" className="font-display text-base font-semibold text-slate-900">Where are you driving?</h2>
        <span className="text-xs text-slate-700">No account needed</span>
      </div>
      <div className="relative mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="trip-starter-from" className="mb-1 block text-xs font-semibold text-slate-700">
            From
          </label>
          <Input
            id="trip-starter-from"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="Starting point"
            autoComplete="off"
            className="h-12 text-base md:text-sm bg-surface/65 pr-12 sm:pr-3"
          />
        </div>
        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap starting point and destination"
          className="group absolute right-1 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-surface text-azure-700 shadow-raised transition-colors duration-micro ease-standard hover:bg-surface-subtle sm:static sm:translate-y-0 sm:shadow-none"
        >
          <ArrowUpDown className="h-4 w-4 sm:rotate-90 motion-safe:transition-transform motion-safe:duration-micro motion-safe:group-active:rotate-180 sm:motion-safe:group-active:rotate-[270deg]" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <label htmlFor="trip-starter-to" className="mb-1 block text-xs font-semibold text-slate-700">
            To
          </label>
          <Input
            id="trip-starter-to"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Destination"
            autoComplete="off"
            className="h-12 text-base md:text-sm bg-surface/65 pr-12 sm:pr-3"
          />
        </div>
      </div>

      <button
        type="submit"
        className="group journey-nav mt-3 inline-flex h-12 w-full items-center justify-between gap-2 rounded-control bg-action px-4 text-base font-semibold text-white transition duration-micro ease-standard hover:bg-action-pressed focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 motion-safe:active:scale-[0.98]"
      >
        Plan this trip
        <ArrowRight className="h-4 w-4 motion-safe:transition-transform motion-safe:duration-micro motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1" aria-hidden="true" />
      </button>
    </form>
  );
}
