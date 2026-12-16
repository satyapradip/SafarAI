import { ROUGH_ROAD_FACTOR } from '@safarai/types';

export const ROUGH_DISTANCE_LABEL = 'Rough estimate';
/** Derived from `ROUGH_ROAD_FACTOR` so the wording cannot drift from the calculation. */
export const ROUGH_DISTANCE_EXPLANATION = `Straight-line distance × ${ROUGH_ROAD_FACTOR}, not a planned route`;
export const DRIVE_TIME_UNKNOWN = 'Drive time: calculated when the route is planned';
