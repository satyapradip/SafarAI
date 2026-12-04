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
      className="rounded-panel border border-slate-200 bg-surface p-4 shadow-raised sm:p-5"
    >
      <h2 id="trip-starter-title" className="font-display text-base font-semibold text-slate-900">
        Where are you driving?
      </h2>
      <p className="mt-0.5 text-sm text-slate-500">You will confirm each place from search results in the planner.</p>

      <div className="relative mt-4 grid gap-2">
        <div>
          <label htmlFor="trip-starter-from" className="sr-only">
            From
          </label>
          <Input
            id="trip-starter-from"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="From — city or place"
            autoComplete="off"
            className="h-12 pr-14"
          />
        </div>
        <div>
          <label htmlFor="trip-starter-to" className="sr-only">
            To
          </label>
          <Input
            id="trip-starter-to"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="To — city or place"
            autoComplete="off"
            className="h-12 pr-14"
          />
        </div>
        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap starting point and destination"
          className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-control border border-slate-200 bg-surface text-slate-500 hover:text-azure-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="submit"
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-control bg-action px-6 text-base font-semibold text-white transition-colors duration-micro ease-standard hover:bg-action-pressed focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
      >
        Plan this trip
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}
