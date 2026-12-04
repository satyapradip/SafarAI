'use client';

import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { createVehicleSchema, updateProfileSchema, type UserDto, type VehicleDto } from '@safarai/types';
import { apiClient, ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';

const failed = (error: unknown) => error instanceof ApiError ? error.message : 'The change could not be saved. Please try again.';

export function ProfileNameForm({ profile, onSaved }: { profile: UserDto; onSaved: (profile: UserDto) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (name: string) => apiClient<UserDto>('/auth/me', { method: 'PATCH', body: JSON.stringify({ name }) }),
    onSuccess: (saved) => { onSaved(saved); setMessage('Name saved.'); },
    onError: (error) => setMessage(failed(error)),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = updateProfileSchema.safeParse({ name: new FormData(event.currentTarget).get('name') });
    if (!result.success) { setMessage('Enter a name of 1 to 100 characters.'); return; }
    setMessage(null);
    save.mutate(result.data.name);
  }
  return (
    <form onSubmit={submit} className="mt-6 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-5">
      <Field label="Display name" required className="w-full sm:max-w-xs">
        {(control) => <Input {...control} name="name" autoComplete="name" defaultValue={profile.name} maxLength={100} />}
      </Field>
      <Button type="submit" variant="secondary" isLoading={save.isPending}>Save name</Button>
      {message && <p role={save.isError ? 'alert' : 'status'} className="w-full text-sm text-slate-700">{message}</p>}
    </form>
  );
}

export function GarageVehicleForm({ vehicle, onSaved, onCancel }: {
  vehicle?: VehicleDto; onSaved: () => void; onCancel: () => void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: object) => apiClient(vehicle ? `/vehicles/${encodeURIComponent(vehicle.id)}` : '/vehicles', {
      method: vehicle ? 'PATCH' : 'POST', body: JSON.stringify(body),
    }),
    onSuccess: onSaved,
    onError: (error) => setMessage(failed(error)),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = createVehicleSchema.safeParse({
      make: form.get('make'), model: form.get('model'), year: Number(form.get('year')),
      batteryCapacityKwh: Number(form.get('batteryCapacityKwh')),
    });
    if (!result.success) { setMessage('Enter the make, model, year and actual rated battery capacity.'); return; }
    setMessage(null);
    save.mutate(result.data);
  }
  return (
    <form onSubmit={submit} aria-label={vehicle ? 'Edit vehicle' : 'Add vehicle'} className="space-y-4 rounded-card border border-slate-200 bg-surface p-5">
      <h3 className="font-display text-lg font-semibold">{vehicle ? 'Edit vehicle' : 'Add a vehicle'}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Make" required>{(control) => <Input {...control} name="make" defaultValue={vehicle?.make} maxLength={50} />}</Field>
        <Field label="Model" required>{(control) => <Input {...control} name="model" defaultValue={vehicle?.model} maxLength={50} />}</Field>
        <Field label="Model year" required>{(control) => <Input {...control} type="number" name="year" defaultValue={vehicle?.year} min={1990} max={2100} />}</Field>
        <Field label="Rated battery capacity (kWh)" hint="Use the capacity listed for your vehicle." required>
          {(control) => <Input {...control} type="number" name="batteryCapacityKwh" defaultValue={vehicle?.batteryCapacityKwh} min="0.01" max="9999.99" step="0.01" />}
        </Field>
      </div>
      {message && <p className="text-sm text-crimson-700" role="alert">{message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" isLoading={save.isPending}>Save vehicle</Button>
        <Button type="button" variant="secondary" disabled={save.isPending} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function RemoveVehicleForm({ vehicle, onRemoved, onCancel }: { vehicle: VehicleDto; onRemoved: () => void; onCancel: () => void }) {
  const remove = useMutation({ mutationFn: () => apiClient(`/vehicles/${encodeURIComponent(vehicle.id)}`, { method: 'DELETE' }), onSuccess: onRemoved });
  return (
    <section aria-label="Confirm vehicle removal" className="space-y-3 rounded-card border border-slate-200 bg-surface p-5">
      <p>Remove {vehicle.make} {vehicle.model} from your garage?</p>
      {remove.isError && <p role="alert" className="text-sm text-crimson-700">{failed(remove.error)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="danger" isLoading={remove.isPending} onClick={() => remove.mutate()}>Remove vehicle</Button>
        <Button type="button" variant="secondary" disabled={remove.isPending} onClick={onCancel}>Cancel</Button>
      </div>
    </section>
  );
}
