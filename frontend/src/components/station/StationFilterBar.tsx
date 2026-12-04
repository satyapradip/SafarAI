'use client';

import React from 'react';
import { Search } from 'lucide-react';
import { ConnectorTypeEnum, MAX_STATION_SEARCH_LENGTH, type ConnectorType } from '@safarai/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Chip, FieldGroup } from '@/components/planner/PlannerParts';
import { CONNECTOR_LABELS, type StationSort } from '@/lib/station-display';

interface StationFilterBarProps {
  /** Text in the name box (sent to the API on submit). */
  searchText: string;
  onSearchTextChange: (value: string) => void;
  onSearchSubmit: () => void;
  searchError: string | null;
  selectedConnectors: ConnectorType[];
  onToggleConnector: (connector: ConnectorType) => void;
  minPowerKw: number | undefined;
  onMinPowerChange: (power: number | undefined) => void;
  availableOnly: boolean;
  onToggleAvailableOnly: () => void;
  sortBy: StationSort;
  onSortChange: (sort: StationSort) => void;
  /** Distance sorting needs a search location. */
  canSortByDistance: boolean;
  onReset: () => void;
}

const POWER_OPTIONS: { label: string; value: number | undefined }[] = [
  { label: 'Any power', value: undefined },
  { label: '50 kW or more', value: 50 },
  { label: '120 kW or more', value: 120 },
];

/**
 * Station filters. Every filter is sent to the API (`GET /stations`); nothing is filtered in the browser.
 * The name search works with or without a location.
 */
export function StationFilterBar({
  searchText,
  onSearchTextChange,
  onSearchSubmit,
  searchError,
  selectedConnectors,
  onToggleConnector,
  minPowerKw,
  onMinPowerChange,
  availableOnly,
  onToggleAvailableOnly,
  sortBy,
  onSortChange,
  canSortByDistance,
  onReset,
}: StationFilterBarProps) {
  return (
    <Card className="space-y-4 p-4 sm:p-5" data-testid="station-filters">
      <form
        role="search"
        aria-label="Search charging stations by name"
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit();
        }}
      >
        <Field
          label="Station name, network or address"
          hint="Works with or without a location."
          error={searchError}
          className="flex-1"
        >
          {(control) => (
            <Input
              {...control}
              type="search"
              value={searchText}
              maxLength={MAX_STATION_SEARCH_LENGTH}
              onChange={(e) => onSearchTextChange(e.target.value)}
              placeholder="e.g. a station or network name"
              autoComplete="off"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="md" className="sm:mb-[22px]">
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </Button>
      </form>

      <div className="grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-start">
        <FieldGroup legend="Connector">
          <div className="flex flex-wrap gap-2">
            {Object.values(ConnectorTypeEnum).map((c) => (
              <Chip
                key={c}
                name="station-connector"
                checked={selectedConnectors.includes(c)}
                onChange={() => onToggleConnector(c)}
              >
                {CONNECTOR_LABELS[c]}
              </Chip>
            ))}
          </div>
        </FieldGroup>

        <Field label="Minimum power">
          {(control) => (
            <Select
              {...control}
              value={minPowerKw === undefined ? '' : String(minPowerKw)}
              onChange={(e) => onMinPowerChange(e.target.value === '' ? undefined : Number(e.target.value))}
            >
              {POWER_OPTIONS.map((p) => (
                <option key={p.label} value={p.value === undefined ? '' : String(p.value)}>
                  {p.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Sort by">
          {(control) => (
            <Select {...control} value={sortBy} onChange={(e) => onSortChange(e.target.value as StationSort)}>
              {canSortByDistance && <option value="distance">Nearest (straight-line)</option>}
              <option value="name">Name</option>
              <option value="power">Highest power (unknown last)</option>
              <option value="tariff">Lowest tariff (unknown last)</option>
            </Select>
          )}
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Chip name="station-available-only" checked={availableOnly} onChange={onToggleAvailableOnly}>
          Only availability reported now by a source
        </Chip>
        <Button variant="ghost" size="md" onClick={onReset}>
          Clear filters
        </Button>
      </div>
    </Card>
  );
}
