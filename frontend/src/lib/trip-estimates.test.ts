import {describe,it,expect} from 'vitest';
import {ROUGH_ROAD_FACTOR} from '@safarai/types';
import {DRIVE_TIME_UNKNOWN,ROUGH_DISTANCE_EXPLANATION,ROUGH_DISTANCE_LABEL} from './trip-estimates';
describe('estimate copy', () => {
  it('labels the distance as a rough straight-line estimate, not a route', () => {
    expect(ROUGH_DISTANCE_LABEL).toMatch(/rough estimate/i);
    expect(ROUGH_DISTANCE_EXPLANATION).toMatch(/straight-line/i);
    expect(ROUGH_DISTANCE_EXPLANATION).toMatch(/not a planned route/i);
  });

  it('states the same factor the calculation uses', () => {
    expect(ROUGH_DISTANCE_EXPLANATION).toBe(`Straight-line distance × ${ROUGH_ROAD_FACTOR}, not a planned route`);
  });

  it('states drive time as unknown until the route is planned', () => {
    expect(DRIVE_TIME_UNKNOWN).toMatch(/calculated when the route is planned/);
    expect(DRIVE_TIME_UNKNOWN).not.toMatch(/\d/);
  });
});
