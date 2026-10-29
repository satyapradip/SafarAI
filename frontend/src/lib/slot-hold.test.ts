import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LOCAL_HOLD_BODY,
  UNKNOWN_HOLD_BODY,
  describeSlotHold,
  isSlotSelectable,
  slotCellLabel,
  type SlotCell,
} from './slot-hold';

// R1-G3 (D4): a slot hold is never presented as a charger reservation, unknown provenance is described as
// unknown, and slot counts are SafarAI holds, never live availability.

const cell = (o: Partial<SlotCell> = {}): SlotCell => ({
  startTime: '2026-10-28T10:00:00.000Z',
  endTime: '2026-10-28T10:30:00.000Z',
  bookedCount: 1,
  availableCount: 3,
  isAvailable: true,
  ...o,
});

describe('describeSlotHold', () => {
  it('a hold this request recorded is a local hold, not a reservation', () => {
    expect(describeSlotHold({ holdKind: 'LOCAL_HOLD', operatorConfirmed: false })).toEqual({ title: 'Slot Hold Recorded', body: LOCAL_HOLD_BODY });
    expect(LOCAL_HOLD_BODY).toMatch(/not a reservation with the charging operator/);
  });

  it.each([
    [{ holdKind: 'UNKNOWN' as const, operatorConfirmed: null }],
    [{ holdKind: 'LOCAL_HOLD' as const, operatorConfirmed: null }],
    [{ holdKind: 'UNKNOWN' as const, operatorConfirmed: false as const }],
  ])('anything else (%j) is described as unknown origin, never as a hold or a reservation', (session) => {
    const d = describeSlotHold(session);
    expect(d.body).toBe(UNKNOWN_HOLD_BODY);
    expect(d.title).not.toMatch(/hold recorded|confirmed|reserv/i);
  });
});

describe('slot grid labels', () => {
  it('unknown capacity is "Capacity unknown", never "Full", and cannot be chosen', () => {
    const unknown = cell({ availableCount: null, isAvailable: null });
    expect(slotCellLabel(unknown)).toBe('Capacity unknown');
    expect(isSlotSelectable(unknown)).toBe(false);
  });

  it('counts are SafarAI holds, never "free" bays', () => {
    expect(slotCellLabel(cell())).toBe('3 without a hold');
    expect(slotCellLabel(cell({ availableCount: 0, isAvailable: false }))).toBe('No hold possible');
    expect(isSlotSelectable(cell())).toBe(true);
    expect(isSlotSelectable(cell({ isAvailable: false }))).toBe(false);
  });
});

describe('source guards (R1-G3)', () => {
  const srcDir = fileURLToPath(new URL('..', import.meta.url));
  const read = (rel: string) => readFileSync(join(srcDir, rel), 'utf8');

  it('the booking page has no fabricated vehicle, billing, "free"/"Full" or booking-id wording', () => {
    const page = read('app/(dashboard)/stations/[id]/book/page.tsx');
    expect(page).not.toMatch(/40\.5 kWh Demo|Tata Nexon EV Max|Billed upon completion|Booking ID|free` : 'Full'|vehicles\[0\]\?\.id/);
    expect(page).toMatch(/vehicleId: selectedVehicleId,/);
    expect(page).toMatch(/describeSlotHold\(bookingSuccess\)/);
    expect(page).toMatch(/NO_VEHICLE_FOR_HOLD/);
    expect(page).toMatch(/SLOT_GRID_NOTE/);
  });

  it('no frontend source claims a confirmed reservation or booking', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
      }
    };
    walk(srcDir);
    const offenders = files.filter((f) =>
      /reservation (is )?confirmed|confirmed reservation|booking confirmed|reservation has been|guaranteed reservation/i.test(readFileSync(f, 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});
