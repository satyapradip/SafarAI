'use client';

import { useState } from 'react';
import { Field, Input } from '@/components/ui/field';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

const decimal = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

function displayAmount(value: number, prefix = '') {
  return value > 0 && value < 0.005 ? `<${prefix}0.01` : prefix + decimal.format(value);
}

export function RouteCostEstimate({ mode, km }: { mode: 'EV' | 'PETROL'; km: number }) {
  const [efficiency, setEfficiency] = useState('');
  const [price, setPrice] = useState('');
  const request = { kind: 'cost', mode, km, efficiency, price };
  const estimate = useQuery({
    queryKey: ['trip-cost', request],
    enabled: km > 0 && Number.isFinite(km) && Number(efficiency) > 0,
    queryFn: async ({ signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      signal.throwIfAborted();
      return apiClient<{ quantity: number; costInr: number | null } | null>('/routes/estimate', {
        method: 'POST',
        body: JSON.stringify(request),
        signal,
      });
    },
    staleTime: 600000,
    retry: false,
  });
  if (!Number.isFinite(km) || km <= 0) return null;
  const ev = mode === 'EV';
  const result = estimate.data;
  const usagePrompt = ev
    ? 'Enter consumption in kWh per 100 km to estimate electricity use.'
    : 'Enter fuel economy in km/L to estimate fuel use.';
  return (
    <details className="rounded-card border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">
        Estimate {ev ? 'charging' : 'fuel'} cost
      </summary>
      <p className="mt-2 text-sm">
        Based on {displayAmount(km)} km of planned road distance and your own rates. Figures are
        rounded to two decimal places.{' '}
        {ev ? 'Charging losses, tolls and fees are excluded.' : 'Tolls and fees are excluded.'}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 motion-safe:animate-fadeIn">
        <Field
          label={ev ? 'Consumption (kWh/100 km)' : 'Fuel economy (km/L)'}
          error={
            efficiency !== '' && Number(efficiency) <= 0
              ? 'Enter a value greater than zero.'
              : undefined
          }
        >
          {(control) => (
            <Input
              {...control}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={efficiency}
              onChange={(event) => setEfficiency(event.target.value)}
            />
          )}
        </Field>
        <Field
          label={ev ? 'Electricity price (₹/kWh)' : 'Fuel price (₹/L)'}
          hint="Leave blank if the price is unknown. Enter 0 for free."
          error={price !== '' && Number(price) < 0 ? 'Enter zero or a positive price.' : undefined}
        >
          {(control) => (
            <Input
              {...control}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          )}
        </Field>
      </div>
      <output className="mt-3 block" aria-live="polite">
        {estimate.isFetching
          ? 'Estimating…'
          : estimate.isError
            ? 'Could not calculate cost. Check your connection.'
            : result
              ? `Estimated ${displayAmount(result.quantity)} ${ev ? 'kWh' : 'L'} · ${result.costInr === null ? 'Cost unknown' : displayAmount(result.costInr, '₹')}`
              : usagePrompt}
      </output>
    </details>
  );
}
