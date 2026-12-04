'use client';

import { useQuery } from '@tanstack/react-query';
import type { TripIntentResponse } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { ApiError, apiClient } from './api-client';
import { storedSessionStatus, type LastPlannedTrip, type StoredSessionStatus } from './dashboard';
import { realTripId } from './trip-navigation';

/** The query key of a trip-intent session as seen by one account (null = guest). Shared by every caller. */
export const tripIntentQueryKey = (sessionId: string | null, userId: string | null) => ['trip-intent', sessionId, userId] as const;

/**
 * Whether the trip planned in this browser still exists on the backend (GET /trips/intent/:id). The dashboard,
 * the header and the sidebar share one query (same key), so one request answers all of them. The request waits
 * for the session restore, because the backend answers per account (another account's session is a 404).
 */
export function useStoredPlanSession(trip: LastPlannedTrip | null): { status: StoredSessionStatus; intent: TripIntentResponse | null } {
  const { user, isLoading: authLoading } = useAuth();
  const sessionId = realTripId(trip);
  const userId = user?.id ?? null;
  const query = useQuery({
    queryKey: tripIntentQueryKey(sessionId, userId),
    queryFn: () => apiClient<TripIntentResponse>(`/trips/intent/${encodeURIComponent(sessionId ?? '')}`),
    enabled: sessionId !== null && !authLoading,
    staleTime: 5 * 60 * 1000,
  });
  return {
    status: storedSessionStatus({
      hasSessionId: sessionId !== null,
      isPending: query.isPending,
      notFound: query.error instanceof ApiError && query.error.statusCode === 404,
      failed: query.isError,
    }),
    intent: query.data ?? null,
  };
}
