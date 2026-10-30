'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { DRIVE_TIME_UNKNOWN, ROUGH_DISTANCE_EXPLANATION, ROUGH_DISTANCE_LABEL } from '@/lib/trip-estimates';
import {
  SAME_PLACE_MESSAGE,
  placeIssueMessage,
  resolvePlace,
  selectPlace,
  type PlaceDraft,
  type RouteSelection,
} from '@/lib/place-selection';
import { PlaceSearchField } from './PlaceSearchField';

interface StepRouteProps {
  originDraft: PlaceDraft;
  destinationDraft: PlaceDraft;
  onUpdateOrigin: (draft: PlaceDraft) => void;
  onUpdateDestination: (draft: PlaceDraft) => void;
  selection: RouteSelection;
  /** Show validation messages (after the traveler tries to continue or submit). */
  showErrors: boolean;
  /** Rough straight-line × 1.25 distance; null when it cannot be estimated. Never a route distance. */
  distanceKmEstimated?: number | null;
}

// Quick-picks fill both places with curated coordinates through the same validated selection as search.
// No distance is shown for them: the only distance before planning is the labelled rough estimate below.
const POPULAR_CORRIDORS = [
  {
    title: 'Mumbai → Goa',
    tag: 'Coastal Highway NH66',
    origin: { name: 'Mumbai, Maharashtra', latitude: 19.076, longitude: 72.8777 },
    destination: { name: 'Panaji, Goa', latitude: 15.2993, longitude: 74.124 },
  },
  {
    title: 'Delhi → Jaipur',
    tag: 'Delhi–Jaipur Expressway',
    origin: { name: 'New Delhi, Delhi', latitude: 28.6139, longitude: 77.209 },
    destination: { name: 'Jaipur, Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  },
  {
    title: 'Bengaluru → Ooty',
    tag: 'Nilgiri ghat road',
    origin: { name: 'Bengaluru, Karnataka', latitude: 12.9716, longitude: 77.5946 },
    destination: { name: 'Ooty, Tamil Nadu', latitude: 11.4102, longitude: 76.695 },
  },
  {
    title: 'Pune → Mahabaleshwar',
    tag: 'Sahyadri ghats',
    origin: { name: 'Pune, Maharashtra', latitude: 18.5204, longitude: 73.8567 },
    destination: { name: 'Mahabaleshwar, Maharashtra', latitude: 17.9237, longitude: 73.6586 },
  },
];

export const StepRoute: React.FC<StepRouteProps> = ({
  originDraft,
  destinationDraft,
  onUpdateOrigin,
  onUpdateDestination,
  selection,
  showErrors,
  distanceKmEstimated,
}) => {
  const handleSelectCorridor = (corridor: (typeof POPULAR_CORRIDORS)[number]) => {
    const origin = selectPlace(corridor.origin);
    const destination = selectPlace(corridor.destination);
    if (!origin || !destination) return;
    onUpdateOrigin(origin);
    onUpdateDestination(destination);
  };

  const originResolved = resolvePlace(originDraft);
  const destinationResolved = resolvePlace(destinationDraft);

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-azure-700">Step 2 · Route</p>
        <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 mt-2 tracking-tight">
          Where does your journey begin?
        </h2>
        <p className="text-slate-600 text-sm max-w-lg mx-auto mt-1">
          Search for your starting point and destination, then choose each from the results.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <PlaceSearchField
            label="Starting point"
            placeholder="e.g. Bandra, Mumbai"
            draft={originDraft}
            onChange={onUpdateOrigin}
            error={selection.originIssue ? placeIssueMessage('origin', selection.originIssue) : null}
            showError={showErrors}
          />
          <PlaceSearchField
            label="Destination"
            placeholder="e.g. Anjuna, Goa"
            draft={destinationDraft}
            onChange={onUpdateDestination}
            error={
              selection.destinationIssue
                ? placeIssueMessage('destination', selection.destinationIssue)
                : selection.samePlace
                  ? SAME_PLACE_MESSAGE
                  : null
            }
            showError={showErrors || selection.samePlace}
          />
        </div>

        {/* Rough distance preview: an estimate, not a route. Drive time comes only from route planning. */}
        {typeof distanceKmEstimated === 'number' && distanceKmEstimated > 0 && (
          <div
            className="mt-5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-sm text-slate-900"
            data-testid="wizard-rough-distance"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 bg-slate-900 text-white rounded-md text-xs font-semibold">
                {ROUGH_DISTANCE_LABEL}
              </span>
              <span className="font-mono tabular-nums">≈ {distanceKmEstimated} km</span>
              <span className="text-slate-600">{ROUGH_DISTANCE_EXPLANATION}</span>
            </div>
            <div className="text-slate-600">{DRIVE_TIME_UNKNOWN}</div>
          </div>
        )}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 mb-3 px-1">Popular corridors</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {POPULAR_CORRIDORS.map((corridor) => {
            const isSelected =
              originResolved?.name === corridor.origin.name && destinationResolved?.name === corridor.destination.name;

            return (
              <button
                key={corridor.title}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectCorridor(corridor)}
                className={`min-h-[72px] p-3.5 rounded-xl border text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 ${
                  isSelected
                    ? 'bg-azure-50 border-azure-600 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center justify-between text-sm font-semibold">
                  {corridor.title}
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-xs text-slate-600 line-clamp-1">{corridor.tag}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
