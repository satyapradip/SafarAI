'use client';

import { useState } from 'react';
import { Field, Input } from '@/components/ui/field';
import { estimateRouteCost } from '@/lib/route-cost';

export function RouteCostEstimate({ mode, km }: { mode: 'EV' | 'PETROL'; km: number }) {
  const [efficiency, setEfficiency] = useState('');
  const [price, setPrice] = useState('');
  if (!Number.isFinite(km) || km <= 0) return null;
  const ev = mode === 'EV';
  const result = estimateRouteCost(mode, km, efficiency, price);
  const format = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return <details className="rounded-card border border-slate-200 p-4">
    <summary className="cursor-pointer font-semibold">Estimate {ev ? 'charging' : 'fuel'} cost</summary>
    <p className="mt-2 text-sm">Uses the planned {format(km)} km and the figures you enter. Excludes tolls and fees.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <Field label={ev ? 'Consumption (kWh/100 km)' : 'Fuel economy (km/L)'}>
        {(control) => <Input {...control} type="number" inputMode="decimal" min="0" step="any" value={efficiency}
          onChange={(event) => setEfficiency(event.target.value)} />}
      </Field>
      <Field label={ev ? 'Electricity price (₹/kWh)' : 'Fuel price (₹/L)'}>
        {(control) => <Input {...control} type="number" inputMode="decimal" min="0" step="any" value={price}
          onChange={(event) => setPrice(event.target.value)} />}
      </Field>
    </div>
    <output className="mt-3 block" aria-live="polite">
      {result ? `Estimated ${format(result.quantity)} ${ev ? 'kWh' : 'L'} · ${result.costInr === null ? 'Cost unknown' : '₹' + format(result.costInr)}`
        : 'Enter a positive consumption or fuel economy to calculate usage.'}
    </output>
  </details>;
}
