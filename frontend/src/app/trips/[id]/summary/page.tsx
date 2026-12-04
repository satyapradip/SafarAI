'use client';

import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { CompleteTripSchema, type CompleteTripInput, type TripDto } from '@safarai/types';
import { apiClient, ApiError } from '@/lib/api-client';
import { useAuth } from '@/providers/AuthProvider';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { TripItem } from '@/components/trips/TripHistory';
import { TripRecords } from '@/components/trips/TripRecords';
import { Button, ButtonLink } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { tripHistoryRow } from '@/lib/trip-history';

export default function TripSummaryPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const validId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
  const detail = useQuery({
    queryKey: ['account', userId, 'trip-detail', id],
    queryFn: ({ signal }) => apiClient<TripDto>(`/trips/${encodeURIComponent(id)}`, { signal }),
    enabled: userId !== null && validId,
  });
  const missing = !validId || (detail.error instanceof ApiError && detail.error.statusCode === 404);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pt-6 sm:px-6">
      <PageHeader title="Trip details" actions={<ButtonLink href="/trips" variant="secondary">Back to my trips</ButtonLink>} />
      {missing ? <p role="status">Trip details are unavailable.</p> : detail.isPending ? <LoadingState label="Loading trip details…" /> :
        detail.isError ? <AccountLoadError error={detail.error} onRetry={() => void detail.refetch()} subject="Trip details" /> :
        <>
          <TripItem row={tripHistoryRow(detail.data)} detailLink={false} />
          {detail.data.status === 'COMPLETED' && detail.data.distanceKm === null && (
            <TripMetricsForm tripId={detail.data.id} onSaved={() => {
              void detail.refetch();
              void queryClient.invalidateQueries({ queryKey: ['account', userId, 'trip-history'] });
              void queryClient.invalidateQueries({ queryKey: ['dashboard', userId, 'trips'] });
              void queryClient.invalidateQueries({ queryKey: ['account', userId, 'vehicles'] });
            }} />
          )}
          {user && <TripRecords key={`${user.id}:${detail.data.id}`} tripId={detail.data.id} user={user} />}
        </>}
    </div>
  );
}

function TripMetricsForm({ tripId, onSaved }: { tripId: string; onSaved: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: CompleteTripInput) => apiClient(`/trips/${encodeURIComponent(tripId)}/complete`, {
      method: 'POST', body: JSON.stringify(input),
    }),
    onSuccess: onSaved,
    onError: (failure) => setError(failure instanceof ApiError ? failure.message : 'The trip measurements could not be saved.'),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const energy = String(fields.get('energy') ?? '').trim();
    const distance = String(fields.get('distance') ?? '').trim();
    const parsed = CompleteTripSchema.safeParse({ tripId,
      distanceKm: distance === '' ? undefined : Number(distance), durationMinutes: Number(fields.get('duration')),
      vehicleMode: fields.get('mode'), ...(energy === '' ? {} : { energyUsedKwh: Number(energy) }),
    });
    if (!parsed.success) { setError('Enter the recorded distance, duration and vehicle type.'); return; }
    setError(null);
    save.mutate(parsed.data);
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-card border border-slate-200 bg-surface p-5">
      <h2 className="font-display text-lg font-semibold">Record trip measurements</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Distance travelled (km)" required>{(control) => <Input {...control} name="distance" type="number" min="0" max="20000" step="0.01" />}</Field>
        <Field label="Duration (minutes)" required>{(control) => <Input {...control} name="duration" type="number" min="1" max="100000" />}</Field>
        <Field label="Vehicle type" required>{(control) => <Select {...control} name="mode" defaultValue="">
          <option value="" disabled>Choose a vehicle type</option><option value="EV">Electric</option><option value="PETROL">Fuel-powered</option>
        </Select>}</Field>
        <Field label="Recorded energy used (kWh)" hint="Leave blank if unknown.">{(control) => <Input {...control} name="energy" type="number" min="0" max="9999.99" step="0.01" />}</Field>
      </div>
      {error && <p role="alert" className="text-sm text-crimson-700">{error}</p>}
      <Button type="submit" isLoading={save.isPending}>Save measurements</Button>
    </form>
  );
}
