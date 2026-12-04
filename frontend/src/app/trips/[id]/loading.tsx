import React from 'react';

/** Route-level loading state: the same single h1 as the page's own loading state. */
export default function TripResultsLoading() {
  return (
    <div className="mx-auto flex min-h-[60vh] items-center justify-center px-4" role="status" aria-busy="true">
      <h1 className="font-display text-display-3 font-semibold text-slate-900">Loading your trip plan</h1>
    </div>
  );
}
