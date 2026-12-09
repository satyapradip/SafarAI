'use client';

import React from 'react';
import { useMutation } from '@tanstack/react-query';
import { CalendarDays, Sparkles } from 'lucide-react';
import { itineraryDaysForDisplay, type TripIntentResponse, type TripItineraryResponse } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { formatItineraryDate, itineraryDayFacts, itineraryNotices, itineraryRequest } from '@/lib/trip-results';
import type { TripConditions } from '@/lib/trip-plan';
import { ITINERARY_DEMO_NOTICE } from '@/lib/corridor-sources';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { RouteCostEstimate } from './RouteCostEstimate';
import { Badge } from '@/components/ui/badge';

/**
 * The day-by-day plan (POST /itinerary/plan), requested when the traveler asks. Each day is a stretch of the
 * provider's route, with times worked out from its drive times and, for an EV with its conditions entered, the
 * charging stops on that stretch (DEC-072). Item costs are not shown: most have no source and are unknown.
 * AI text is only ever a labelled note beside these facts.
 */
export function ItinerarySection({ sessionId, intent, conditions }: { sessionId: string; intent: TripIntentResponse['intent']; conditions: TripConditions | null }) {
  const mutation = useMutation({
    mutationFn: () => apiClient<TripItineraryResponse>('/itinerary/plan', { method: 'POST', body: JSON.stringify(itineraryRequest(sessionId, intent, conditions)) }),
  });
  const itinerary = mutation.data;
  const days = itinerary ? itineraryDaysForDisplay(itinerary) : [];
  const generator = itinerary?.generatedBy;

  return (
    <section aria-labelledby="itinerary-heading" className="rounded-card border border-slate-200 bg-surface p-5 sm:p-6" data-testid="trip-itinerary">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="itinerary-heading" className="font-display text-lg font-semibold text-slate-900">
            Day-by-day plan
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">
            Your {intent.durationDays === 1 ? 'day' : `${intent.durationDays} days`} along the route, with times from the route's drive times.
          </p>
        </div>
        {generator?.source === 'AI' && (
          <Badge tone="neutral" icon={<Sparkles className="h-3.5 w-3.5" />}>
            Day notes by AI ({generator.provider})
          </Badge>
        )}
      </div>

      {!itinerary && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => mutation.mutate()} isLoading={mutation.isPending} disabled={mutation.isPending} data-testid="itinerary-request">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {mutation.isPending ? 'Preparing your plan…' : mutation.isError ? 'Try again' : 'Show the day-by-day plan'}
          </Button>
          {mutation.isError && (
            <p role="alert" className="text-sm text-crimson-700">
              {mutation.error instanceof Error ? mutation.error.message : 'The plan could not be prepared.'}
            </p>
          )}
        </div>
      )}

      {itinerary && (
        <div className="mt-5 space-y-6">
          <RouteCostEstimate key={itinerary.mode} mode={itinerary.mode} km={itinerary.totalDistanceKm} />
          {itinerary.corridorDataOrigin === 'DEMO_SEED' && <Notice tone="warning">{ITINERARY_DEMO_NOTICE}</Notice>}
          {itineraryNotices(itinerary).map((notice) => (
            <Notice key={notice.text} tone={notice.tone}>
              {notice.text}
            </Notice>
          ))}
          {days.map((day) => {
            const facts = itineraryDayFacts(day);
            return (
              <div key={day.dayNumber} data-testid={`itinerary-day-${day.dayNumber}`}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Day {day.dayNumber} · {formatItineraryDate(day.date)}
                </h3>
                <p className="mt-1 font-medium text-slate-900">{day.theme}</p>
                {facts && <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-700">{facts}</p>}
                <p className="mt-1 text-sm text-slate-700">{day.summary}</p>
                {day.narrative && <p className="mt-1 text-sm text-slate-700">AI note: {day.narrative}</p>}
                {day.weatherSummary && (
                  <p className="mt-1 text-sm text-slate-700">
                    Forecast: {day.weatherSummary.condition}, {day.weatherSummary.avgTempC} °C, up to {day.weatherSummary.maxRainProbabilityPercent} % chance of rain.
                  </p>
                )}
                {day.items.length > 0 && (
                  <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
                    {day.items.map((item) => (
                      <li key={item.id} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-pill bg-azure-500" aria-hidden="true" />
                        <p className="font-mono text-xs tabular-nums text-slate-500">{item.timeSlot}</p>
                        <p className="font-medium text-slate-900">{item.title}</p>
                        <p className="text-sm text-slate-700">
                          {item.locationName}
                          {item.description ? ` — ${item.description}` : ''}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
