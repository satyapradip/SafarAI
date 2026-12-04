'use client';

import React, { useState } from 'react';
import { CONNECTOR_TYPES } from '@safarai/types';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Chip, FieldGroup } from '@/components/planner/PlannerParts';
import { CONDITION_LIMITS, CONNECTOR_LABELS, EMPTY_CONDITIONS_DRAFT, parseConditions, type ConditionField, type ConditionsDraft, type TripConditions } from '@/lib/trip-plan';

/**
 * Driving conditions for a plan opened without them (a shared link, another device): the energy and charging
 * check needs them and none is assumed. Submitting re-plans with exactly what was entered.
 */
export function ConditionsForm({ onSubmit }: { onSubmit: (conditions: TripConditions) => void }) {
  const [draft, setDraft] = useState<ConditionsDraft>(EMPTY_CONDITIONS_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<ConditionField, string>>>({});
  const set = (patch: Partial<ConditionsDraft>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = parseConditions(draft);
        if (!parsed.ok) {
          setErrors(parsed.errors);
          return;
        }
        setErrors({});
        onSubmit(parsed.conditions);
      }}
      className="space-y-4"
      data-testid="trip-conditions-form"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Outside temperature (°C)" required error={errors.ambientTemperatureC}>
          {(control) => (
            <Input {...control} type="number" inputMode="numeric" min={CONDITION_LIMITS.ambientTemperatureC.min} max={CONDITION_LIMITS.ambientTemperatureC.max} value={draft.ambientTemperatureC} onChange={(e) => set({ ambientTemperatureC: e.target.value })} />
          )}
        </Field>
        <Field label="Passengers and luggage (kg)" required error={errors.payloadKg}>
          {(control) => (
            <Input {...control} type="number" inputMode="numeric" min={CONDITION_LIMITS.payloadKg.min} max={CONDITION_LIMITS.payloadKg.max} value={draft.payloadKg} onChange={(e) => set({ payloadKg: e.target.value })} />
          )}
        </Field>
      </div>
      <FieldGroup legend="Air conditioning" error={errors.hvacActive}>
        <div className="flex flex-wrap gap-2">
          <Chip type="radio" name="results-hvac" checked={draft.hvacActive === true} onChange={() => set({ hvacActive: true })}>
            On
          </Chip>
          <Chip type="radio" name="results-hvac" checked={draft.hvacActive === false} onChange={() => set({ hvacActive: false, targetCabinTempC: '' })}>
            Off
          </Chip>
        </div>
      </FieldGroup>
      {draft.hvacActive === true && (
        <div className="sm:max-w-xs">
          <Field label="Cabin temperature (°C)" required error={errors.targetCabinTempC}>
            {(control) => (
              <Input {...control} type="number" inputMode="numeric" min={CONDITION_LIMITS.targetCabinTempC.min} max={CONDITION_LIMITS.targetCabinTempC.max} value={draft.targetCabinTempC} onChange={(e) => set({ targetCabinTempC: e.target.value })} />
            )}
          </Field>
        </div>
      )}
      <FieldGroup legend="Connectors your car accepts" hint="Optional; unticked = unknown.">
        <div className="flex flex-wrap gap-2">
          {CONNECTOR_TYPES.map((c) => (
            <Chip
              key={c}
              name="results-connectors"
              checked={draft.supportedConnectors.includes(c)}
              onChange={() =>
                set({
                  supportedConnectors: draft.supportedConnectors.includes(c)
                    ? draft.supportedConnectors.filter((x) => x !== c)
                    : [...draft.supportedConnectors, c],
                })
              }
            >
              {CONNECTOR_LABELS[c]}
            </Chip>
          ))}
        </div>
      </FieldGroup>
      <Button type="submit">Check battery and charging</Button>
    </form>
  );
}
