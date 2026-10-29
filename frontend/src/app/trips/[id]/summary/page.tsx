'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, FileX } from 'lucide-react';

/**
 * Post-trip summary (R0 containment).
 *
 * Trips are not persisted and no completed-trip record exists, so there is no real data for a summary:
 * no distance driven, energy used, regeneration, elevation, cost, carbon figures or completion
 * certificate. The page states that instead of computing a summary from query parameters or assumed
 * consumption. The trip journal is deferred.
 */
export default function TripSummaryPage() {
  const params = useParams();
  const tripId = params.id as string;

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div
        className="max-w-md w-full rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-4 shadow-soft-float"
        role="status"
        data-testid="trip-summary-unavailable"
      >
        <FileX className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-xl font-black text-slate-900 font-display">Trip summary unavailable</h1>
        <p className="text-sm text-slate-600 font-medium">
          SafarAI does not record completed trips yet, so there is no summary, energy, cost or carbon data for
          this trip.
        </p>
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 text-sm font-black text-azure-600 hover:text-azure-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to trip</span>
        </Link>
      </div>
    </main>
  );
}
