'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreateExpenseRequestSchema, ExpenseCategoryEnum, tripJournalSchema, type ExpenseItemDto, type TripJournalDto, type UserDto } from '@safarai/types';
import { apiClient, ApiError } from '@/lib/api-client';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { LoadingState } from '@/components/ui/loading-state';

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const categoryLabels = { CHARGING: 'Charging', FUEL: 'Fuel', FOOD: 'Food', STAY: 'Stay', TOLL: 'Toll', OTHER: 'Other' };

export function TripRecords({ tripId, user }: { tripId: string; user: UserDto }) {
  const path = `/trips/${encodeURIComponent(tripId)}`;
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <JournalPanel path={path} userId={user.id} />
      <ExpensesPanel path={path} tripId={tripId} user={user} />
    </div>
  );
}

function JournalPanel({ path, userId }: { path: string; userId: string }) {
  const client = useQueryClient();
  const key = ['account', userId, 'journal', path];
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => apiClient<TripJournalDto>(`${path}/journal`, { signal }) });
  const save = useMutation({
    mutationFn: (data: TripJournalDto) => apiClient<TripJournalDto>(`${path}/journal`, { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: (data) => client.setQueryData(key, data),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('note') ?? '').trim();
    const parsed = tripJournalSchema.safeParse({ note: note || null });
    if (parsed.success) save.mutate(parsed.data);
  }

  return (
    <section aria-labelledby="journal-heading" className="rounded-card border border-slate-200 bg-surface p-5">
      <h2 id="journal-heading" className="font-display text-lg font-semibold">Trip journal</h2>
      {query.isPending && <LoadingState label="Loading journal…" />}
      {query.isError && <AccountLoadError error={query.error} onRetry={() => void query.refetch()} subject="Trip journal" />}
      {query.data && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="Private note" hint="Clear the note and save to remove it.">
            {(control) => <Textarea {...control} name="note" rows={5} maxLength={4000} defaultValue={query.data.note ?? ''} onChange={() => save.reset()} />}
          </Field>
          {save.isSuccess && <p role="status" className="text-sm">Journal saved.</p>}
          {save.isError && <p role="alert" className="text-sm text-crimson-700">Your note could not be saved. Please try again.</p>}
          <Button type="submit" variant="secondary" isLoading={save.isPending}>Save note</Button>
        </form>
      )}
    </section>
  );
}

function ExpensesPanel({ path, tripId, user }: { path: string; tripId: string; user: UserDto }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const client = useQueryClient();
  const key = ['account', user.id, 'expenses', path];
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => apiClient<ExpenseItemDto[]>(`${path}/expenses`, { signal }) });
  const add = useMutation({
    mutationFn: (data: ReturnType<typeof CreateExpenseRequestSchema.parse>) => apiClient<ExpenseItemDto>(`${path}/expenses`, { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: (expense) => client.setQueryData<ExpenseItemDto[]>(key, (list) => [...(list ?? []), expense]),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiClient(`${path}/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => { client.setQueryData<ExpenseItemDto[]>(key, (list) => list?.filter((item) => item.id !== id)); setConfirmId(null); },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount = Number(fields.get('amount'));
    const parsed = CreateExpenseRequestSchema.safeParse({ tripId, title: String(fields.get('title') ?? '').trim(), amount,
      category: fields.get('category'), splitType: 'EQUAL', paidByTravelerId: user.id, paidByTravelerName: user.name,
      shares: [{ travelerId: user.id, travelerName: user.name, shareAmount: amount }] });
    if (!parsed.success) { setFormError('Enter a title, category and positive amount.'); return; }
    setFormError(null);
    add.mutate(parsed.data, { onSuccess: () => form.reset() });
  }

  return (
    <section aria-labelledby="expenses-heading" className="min-w-0 rounded-card border border-slate-200 bg-surface p-5">
      <h2 id="expenses-heading" className="font-display text-lg font-semibold">Trip expenses</h2>
      {query.isPending && <LoadingState label="Loading expenses…" />}
      {query.isError && <AccountLoadError error={query.error} onRetry={() => void query.refetch()} subject="Trip expenses" />}
      {query.data && (
        <>
          {query.data.length === 0 ? <p className="mt-3 text-sm text-slate-700">No expenses recorded.</p> : (
            <ul className="mt-3 divide-y divide-slate-200">
              {query.data.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <p className="min-w-0 break-words">{item.title} <span className="font-semibold">{rupees.format(item.amount)}</span></p>
                  {confirmId === item.id ? (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="danger" isLoading={remove.isPending} onClick={() => remove.mutate(item.id)}>Confirm removal</Button>
                      <Button variant="secondary" disabled={remove.isPending} onClick={() => setConfirmId(null)}>Cancel</Button>
                    </div>
                  ) : <Button variant="ghost" onClick={() => { remove.reset(); setConfirmId(item.id); }} aria-label={`Remove ${item.title}`}>Remove</Button>}
                </li>
              ))}
            </ul>
          )}
          {remove.isError && <p role="alert" className="text-sm text-crimson-700">This expense could not be removed. Please try again.</p>}
          <form onSubmit={submit} className="mt-4 grid gap-3">
            <Field label="Expense name" required>{(control) => <Input {...control} name="title" minLength={2} maxLength={200} />}</Field>
            <Field label="Amount (₹)" required>{(control) => <Input {...control} name="amount" type="number" min="0.01" max="10000000" step="0.01" />}</Field>
            <Field label="Category" required>{(control) => <Select {...control} name="category" defaultValue="OTHER">
              {Object.values(ExpenseCategoryEnum).map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}
            </Select>}</Field>
            {(formError || add.isError) && <p role="alert" className="text-sm text-crimson-700">{formError ?? (add.error instanceof ApiError ? add.error.message : 'This expense could not be saved.')}</p>}
            {add.isSuccess && <p role="status" className="text-sm">Expense added.</p>}
            <Button type="submit" variant="secondary" className="justify-self-start" isLoading={add.isPending}>Add expense</Button>
          </form>
        </>
      )}
    </section>
  );
}
