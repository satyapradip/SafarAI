import { describe, it, expect } from 'vitest';
import { ApiError } from './api-client';
import {
  LIVE_TELEMETRY_NOT_CONNECTED,
  activeTripIdFrom,
  fixSendDecision,
  formatAge,
  formatPlannedDuration,
  liveTripActions,
  liveTripErrorMessage,
  preferNewerLiveTrip,
  speedFromDevice,
} from './live-trip';
import { isNewerTripLocation, isNewerTripState, type LiveTripDto } from '@safarai/types';

describe('live trip values (R0: no fabricated telemetry)', () => {
  it('states that vehicle telemetry is not connected', () => {
    expect(LIVE_TELEMETRY_NOT_CONNECTED).toBe('Live vehicle telemetry is not connected.');
  });

  it('reports speed only when the device provides it', () => {
    expect(speedFromDevice(25)).toBe(90);
    expect(speedFromDevice(0)).toBe(0);
    for (const v of [null, undefined, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(speedFromDevice(v)).toBeNull();
    }
  });

  it('formats only a real planned duration and shows a dash otherwise', () => {
    expect(formatPlannedDuration(140)).toBe('2h 20m');
    expect(formatPlannedDuration(45)).toBe('45 mins');
    for (const v of [null, undefined, 0, -5, Number.NaN]) {
      expect(formatPlannedDuration(v)).toBe('—');
    }
  });
});


describe('live trip lifecycle view model (DEC-068)', () => {
  it('offers only the transitions the server allows, with confirmation for end and cancel', () => {
    expect(liveTripActions({ status: 'PLANNED', allowedTransitions: ['ACTIVE', 'CANCELLED'] }).map((a) => [a.label, Boolean(a.confirm)])).toEqual([
      ['Start trip', false],
      ['Cancel trip', true],
    ]);
    expect(liveTripActions({ status: 'ACTIVE', allowedTransitions: ['PAUSED', 'COMPLETED'] }).map((a) => [a.label, Boolean(a.confirm)])).toEqual([
      ['Pause trip', false],
      ['End trip', true],
    ]);
    expect(liveTripActions({ status: 'PAUSED', allowedTransitions: ['ACTIVE', 'CANCELLED'] }).map((a) => a.label)).toEqual(['Resume trip', 'Cancel trip']);
    expect(liveTripActions({ status: 'COMPLETED', allowedTransitions: [] })).toEqual([]);
  });

  it('sends only valid, precise, newer fixes, at most every 5 s', () => {
    const fix = { latitude: 18.5, longitude: 73.8, accuracyM: 15, timestamp: 10_000 };
    expect(fixSendDecision(fix, null, 10_000)).toEqual({ send: true });
    expect(fixSendDecision({ ...fix, accuracyM: null }, null, 10_000)).toEqual({ send: false, reason: 'IMPRECISE' });
    expect(fixSendDecision({ ...fix, accuracyM: 1500 }, null, 10_000)).toEqual({ send: false, reason: 'IMPRECISE' });
    expect(fixSendDecision({ ...fix, latitude: Number.NaN }, null, 10_000)).toEqual({ send: false, reason: 'INVALID' });
    expect(fixSendDecision({ ...fix, timestamp: null }, null, 10_000)).toEqual({ send: false, reason: 'INVALID' });
    expect(fixSendDecision(fix, { sentAtMs: 9_000, fixTimestamp: 10_000 }, 20_000)).toEqual({ send: false, reason: 'NOT_NEWER' });
    expect(fixSendDecision({ ...fix, timestamp: 12_000 }, { sentAtMs: 9_000, fixTimestamp: 10_000 }, 12_000)).toEqual({ send: false, reason: 'TOO_SOON' });
    expect(fixSendDecision({ ...fix, timestamp: 14_000 }, { sentAtMs: 9_000, fixTimestamp: 10_000 }, 14_000)).toEqual({ send: true });
  });

  it('maps backend codes to plain language and extracts only the own active trip id', () => {
    const conflict = new ApiError('ACTIVE_TRIP_EXISTS', 409, 'x', { activeTripId: 't-1' });
    expect(liveTripErrorMessage(conflict)).toMatch(/already have a trip in progress/);
    expect(activeTripIdFrom(conflict)).toBe('t-1');
    expect(activeTripIdFrom(new ApiError('STALE_STATE_VERSION', 409, 'x', { activeTripId: 't-1' }))).toBeNull();
    expect(liveTripErrorMessage(new ApiError('STALE_STATE_VERSION', 409, 'x'))).toMatch(/changed elsewhere/);
    expect(liveTripErrorMessage(new Error('boom'))).toBe('Something went wrong. Try again.');
  });

  it('formats ages without inventing a time', () => {
    const now = Date.parse('2026-11-02T10:10:00Z');
    expect(formatAge('2026-11-02T10:09:58Z', now)).toBe('just now');
    expect(formatAge('2026-11-02T10:09:15Z', now)).toBe('45 s ago');
    expect(formatAge('2026-11-02T10:00:00Z', now)).toBe('10 min ago');
    expect(formatAge('nonsense', now)).toBe('');
  });
});

describe('authoritative state after reconnect, and late events (DEC-068)', () => {
  const trip = (stateVersion: number, status: LiveTripDto['status'], id = 't1') => ({ id, stateVersion, status }) as LiveTripDto;

  it('a GET that started before a newer transition cannot overwrite it; same or newer server state wins', () => {
    expect(preferNewerLiveTrip(trip(3, 'PAUSED'), trip(2, 'ACTIVE')).status).toBe('PAUSED');
    expect(preferNewerLiveTrip(trip(3, 'PAUSED'), trip(3, 'PAUSED'))).toEqual(trip(3, 'PAUSED'));
    expect(preferNewerLiveTrip(trip(3, 'PAUSED'), trip(4, 'COMPLETED')).status).toBe('COMPLETED');
    expect(preferNewerLiveTrip(undefined, trip(1, 'ACTIVE')).status).toBe('ACTIVE');
    expect(preferNewerLiveTrip(trip(9, 'ACTIVE', 'other'), trip(1, 'ACTIVE')).stateVersion).toBe(1);
  });

  it('old socket events arriving after a newer state are dropped', () => {
    const held = { stateVersion: 4 };
    expect(isNewerTripState(held, { stateVersion: 3 })).toBe(false);
    expect(isNewerTripState(held, { stateVersion: 4 })).toBe(false);
    expect(isNewerTripLocation({ recordedAt: '2026-11-02T10:00:10Z' }, { recordedAt: '2026-11-02T10:00:09Z' })).toBe(false);
  });
});
