'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, ArrowRight, BatteryCharging, LifeBuoy, Zap } from 'lucide-react';
import { wizardPrefillHref } from '@/lib/place-selection';

/**
 * Landing trip starter. It collects only what it passes on: the two place names go to the trip wizard as
 * search text (`/trips/plan?from=&to=`, lib/place-selection.ts), where the traveler chooses each place from
 * results. Vehicle, battery and emergency details are entered on their own pages, so they are links here,
 * not fields that would be discarded.
 */
export function FloatingTravelConsole() {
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

  const inputClass =
    'w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-500 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2';

  return (
    <section aria-labelledby="trip-starter-title" className="relative -mt-16 lg:-mt-20 z-40 max-w-5xl mx-auto px-4 sm:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-lg">
        <h2 id="trip-starter-title" className="text-base font-semibold font-display text-slate-900">
          Start planning a trip
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter two places. You will choose each one from search results in the trip planner.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto] items-end gap-3">
          <div>
            <label htmlFor="trip-starter-from" className="block text-sm font-medium text-slate-900 mb-1.5">
              From
            </label>
            <input
              id="trip-starter-from"
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="Starting city or place"
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap starting point and destination"
            className="hidden md:inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-azure-600 hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <div>
            <label htmlFor="trip-starter-to" className="block text-sm font-medium text-slate-900 mb-1.5">
              To
            </label>
            <input
              id="trip-starter-to"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Destination city or place"
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-azure-600 px-6 text-sm font-semibold text-white hover:bg-azure-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
          >
            Plan this trip
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <nav aria-label="Other tools" className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href="/stations" className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-azure-600">
            <Zap className="w-4 h-4 text-slate-400" aria-hidden="true" />
            Find charging stations
          </Link>
          <Link href="/battery" className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-azure-600">
            <BatteryCharging className="w-4 h-4 text-slate-400" aria-hidden="true" />
            Battery health
          </Link>
          <Link href="/sos" className="inline-flex items-center gap-1.5 font-medium text-rose-700 hover:text-rose-800">
            <LifeBuoy className="w-4 h-4" aria-hidden="true" />
            Emergency help
          </Link>
        </nav>
      </div>
    </section>
  );
}
