import type { RouteManeuverModifier, RouteManeuverType } from '@safarai/types';

export interface CanonicalManeuver {
  type: RouteManeuverType;
  modifier: RouteManeuverModifier | null;
}

const UNKNOWN: CanonicalManeuver = { type: 'UNKNOWN', modifier: null };

const OSRM_TYPES: Record<string, RouteManeuverType> = {
  depart: 'DEPART',
  arrive: 'ARRIVE',
  turn: 'TURN',
  'end of road': 'TURN',
  continue: 'CONTINUE',
  'new name': 'CONTINUE',
  merge: 'MERGE',
  'on ramp': 'ON_RAMP',
  'off ramp': 'OFF_RAMP',
  fork: 'FORK',
  roundabout: 'ROUNDABOUT',
  rotary: 'ROUNDABOUT',
  'roundabout turn': 'ROUNDABOUT',
  'exit roundabout': 'ROUNDABOUT',
  'exit rotary': 'ROUNDABOUT',
};

const MODIFIERS: Record<string, RouteManeuverModifier> = {
  left: 'LEFT',
  right: 'RIGHT',
  'slight left': 'SLIGHT_LEFT',
  'slight right': 'SLIGHT_RIGHT',
  'sharp left': 'SHARP_LEFT',
  'sharp right': 'SHARP_RIGHT',
  straight: 'STRAIGHT',
  uturn: 'UTURN',
};

/** OSRM `maneuver.type` / `maneuver.modifier` (documented vocabulary). Anything else is UNKNOWN. */
export function osrmManeuver(type: string, modifier: string | undefined): CanonicalManeuver {
  const canonical = OSRM_TYPES[type];
  if (!canonical) return UNKNOWN;
  const mod = modifier === undefined ? null : MODIFIERS[modifier] ?? null;
  if (canonical === 'TURN' && mod === 'UTURN') return { type: 'UTURN', modifier: null };
  return { type: canonical, modifier: mod };
}

/**
 * Ola maneuver strings (e.g. `turn-left`, `slight-right`, `uturn`, `roundabout-right`). The
 * vocabulary is not documented in this repository, so only unambiguous tokens are mapped; anything
 * else is UNKNOWN rather than guessed.
 */
export function olaManeuver(raw: string | null): CanonicalManeuver {
  if (!raw) return UNKNOWN;
  const value = raw.toLowerCase().replace(/[_\s]+/g, '-').trim();
  const modifier = (): RouteManeuverModifier | null => {
    if (/(^|-)slight-left($|-)/.test(value)) return 'SLIGHT_LEFT';
    if (/(^|-)slight-right($|-)/.test(value)) return 'SLIGHT_RIGHT';
    if (/(^|-)sharp-left($|-)/.test(value)) return 'SHARP_LEFT';
    if (/(^|-)sharp-right($|-)/.test(value)) return 'SHARP_RIGHT';
    if (/(^|-)left($|-)/.test(value)) return 'LEFT';
    if (/(^|-)right($|-)/.test(value)) return 'RIGHT';
    if (/(^|-)straight($|-)/.test(value)) return 'STRAIGHT';
    return null;
  };
  if (/u-?turn/.test(value)) return { type: 'UTURN', modifier: null };
  if (/roundabout|rotary/.test(value)) return { type: 'ROUNDABOUT', modifier: modifier() };
  if (/^depart/.test(value)) return { type: 'DEPART', modifier: null };
  if (/^arrive/.test(value)) return { type: 'ARRIVE', modifier: null };
  if (/off-?ramp|exit-ramp/.test(value)) return { type: 'OFF_RAMP', modifier: modifier() };
  if (/on-?ramp/.test(value)) return { type: 'ON_RAMP', modifier: modifier() };
  if (/merge/.test(value)) return { type: 'MERGE', modifier: modifier() };
  if (/fork/.test(value)) return { type: 'FORK', modifier: modifier() };
  if (/^(straight|continue)/.test(value)) return { type: 'CONTINUE', modifier: 'STRAIGHT' };
  const mod = modifier();
  if (/^(turn-|slight-|sharp-)/.test(value) && mod) return { type: 'TURN', modifier: mod };
  return UNKNOWN;
}
