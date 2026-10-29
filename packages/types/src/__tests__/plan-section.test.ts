import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { planSection, planSectionProgress } from '../index.js';
import { NOW } from './plan-fixtures.js';

const data = z.object({ answer: z.number() }).strict();
const section = planSection(data);
const progress = planSectionProgress(data);
const error = { code: 'ROUTE_PROVIDER_UNAVAILABLE', message: 'timeout', retryable: true };

describe('planSection (persisted: strict, terminal states only)', () => {
  it('READY requires data and completedAt', () => {
    expect(section.safeParse({ status: 'READY', data: { answer: 42 }, completedAt: NOW }).success).toBe(true);
    expect(section.safeParse({ status: 'READY', completedAt: NOW }).success).toBe(false);
    expect(section.safeParse({ status: 'READY', data: { answer: 42 } }).success).toBe(false);
  });

  it('STALE requires data and completedAt, and its data is validated', () => {
    expect(section.safeParse({ status: 'STALE', data: { answer: 42 }, completedAt: NOW }).success).toBe(true);
    expect(section.safeParse({ status: 'STALE', completedAt: NOW }).success).toBe(false);
    expect(section.safeParse({ status: 'STALE', data: { answer: 42 } }).success).toBe(false);
    expect(section.safeParse({ status: 'STALE', data: { answer: 'x' }, completedAt: NOW }).success).toBe(false);
    expect(section.safeParse({ status: 'STALE', data: { answer: 42 }, completedAt: NOW, error }).success).toBe(false);
  });

  it('FAILED requires an error and carries no data', () => {
    expect(section.safeParse({ status: 'FAILED', error }).success).toBe(true);
    expect(section.safeParse({ status: 'FAILED' }).success).toBe(false);
    expect(section.safeParse({ status: 'FAILED', error, data: { answer: 42 } }).success).toBe(false);
  });

  it('UNAVAILABLE requires a reason; dependsOn exactly for DEPENDENCY_UNAVAILABLE', () => {
    const unavailable = (reason: unknown) => section.safeParse({ status: 'UNAVAILABLE', reason }).success;
    expect(unavailable({ code: 'PROVIDER_NOT_CONFIGURED', message: null, dependsOn: null })).toBe(true);
    expect(unavailable({ code: 'DEPENDENCY_UNAVAILABLE', message: null, dependsOn: 'ROUTE' })).toBe(true);
    expect(unavailable({ code: 'DEPENDENCY_UNAVAILABLE', message: null, dependsOn: null })).toBe(false);
    expect(unavailable({ code: 'PROVIDER_NOT_CONFIGURED', message: null, dependsOn: 'ROUTE' })).toBe(false);
    expect(section.safeParse({ status: 'UNAVAILABLE' }).success).toBe(false);
  });

  it('rejects reason codes that contradict the state', () => {
    const failed = (code: string) => section.safeParse({ status: 'FAILED', error: { ...error, code } }).success;
    const unavailable = (code: string) =>
      section.safeParse({ status: 'UNAVAILABLE', reason: { code, message: null, dependsOn: null } }).success;
    // Nothing was attempted, so nothing failed.
    for (const code of ['DEPENDENCY_UNAVAILABLE', 'PROVIDER_NOT_CONFIGURED', 'VEHICLE_FACTS_MISSING']) {
      expect(failed(code), code).toBe(false);
    }
    // An attempt was made, so the section is not merely unavailable.
    for (const code of ['ENGINE_ERROR', 'AI_VALIDATION_FAILED', 'INVALID_PROVIDER_RESPONSE', 'NO_ROUTE_FOUND']) {
      expect(unavailable(code), code).toBe(false);
    }
    // Mode, staleness and compatibility are not failures or unavailability.
    for (const code of ['NON_EV_MODE', 'DATA_STALE', 'COMPATIBILITY_UNKNOWN']) {
      expect(failed(code), code).toBe(false);
      expect(unavailable(code), code).toBe(false);
    }
  });

  it('NOT_APPLICABLE only for non-EV mode and without data', () => {
    expect(section.safeParse({ status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } }).success).toBe(true);
    expect(section.safeParse({ status: 'NOT_APPLICABLE', reason: { code: 'AI_UNAVAILABLE' } }).success).toBe(false);
    expect(
      section.safeParse({ status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' }, data: { answer: 1 } }).success,
    ).toBe(false);
  });

  it('rejects orchestration states: a persisted section is a finished outcome', () => {
    expect(section.safeParse({ status: 'REQUESTED' }).success).toBe(false);
    expect(section.safeParse({ status: 'CALCULATING' }).success).toBe(false);
  });
});

describe('planSectionProgress (progressive results)', () => {
  it('accepts REQUESTED and CALCULATING, carrying nothing', () => {
    expect(progress.safeParse({ status: 'REQUESTED' }).success).toBe(true);
    expect(progress.safeParse({ status: 'CALCULATING' }).success).toBe(true);
    expect(progress.safeParse({ status: 'CALCULATING', data: { answer: 1 } }).success).toBe(false);
  });

  it('accepts the same terminal outcomes as the persisted section', () => {
    expect(progress.safeParse({ status: 'READY', data: { answer: 42 }, completedAt: NOW }).success).toBe(true);
    expect(progress.safeParse({ status: 'FAILED', error }).success).toBe(true);
    expect(progress.safeParse({ status: 'FAILED', error, data: { answer: 42 } }).success).toBe(false);
  });
});
