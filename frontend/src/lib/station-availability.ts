import { StationAvailabilityDto } from '@safarai/types';

/** Shown on the charging pages when no station data is available (R0 containment; DOCS/PAGES.md §7.7). */
export const NO_VERIFIED_CHARGING_DATA = 'No verified charging data available.';

export type AvailabilityTone = 'unknown' | 'available' | 'occupied' | 'problem';

/**
 * Describes a station's availability from the canonical `availability` section only; the legacy
 * `availableSlots` field is never read. UNKNOWN, missing or non-fresh observations are labelled as such:
 * nothing is shown as available unless a source reported it and the observation is fresh.
 */
export function describeStationAvailability(
  availability: StationAvailabilityDto | null | undefined
): { label: string; tone: AvailabilityTone; source: string | null } {
  if (!availability || availability.state === 'UNKNOWN') {
    return { label: 'Availability not reported', tone: 'unknown', source: null };
  }

  const source = availability.provenance?.sourceName ?? null;

  if (availability.freshness !== 'FRESH') {
    return { label: 'Availability not current', tone: 'unknown', source };
  }

  switch (availability.state) {
    case 'AVAILABLE': {
      const { availableCount, totalCount } = availability;
      const label =
        availableCount !== null && totalCount !== null
          ? `${availableCount} of ${totalCount} reported available`
          : availableCount !== null
          ? `${availableCount} reported available`
          : 'Reported available';
      return { label, tone: 'available', source };
    }
    case 'OCCUPIED':
      return { label: 'Reported occupied', tone: 'occupied', source };
    case 'FAULTED':
      return { label: 'Fault reported', tone: 'problem', source };
    case 'OFFLINE':
      return { label: 'Reported offline', tone: 'problem', source };
    default:
      return { label: 'Availability not reported', tone: 'unknown', source: null };
  }
}

/** True only for a fresh, source-reported AVAILABLE observation with at least one free point. */
export function isReportedAvailable(availability: StationAvailabilityDto | null | undefined): boolean {
  if (!availability || availability.state !== 'AVAILABLE' || availability.freshness !== 'FRESH') return false;
  return availability.availableCount === null || availability.availableCount > 0;
}
