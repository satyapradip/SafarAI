'use client';

import React from 'react';
import {
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CircleHelp,
  RotateCcw,
  Compass,
  Zap,
  Ticket,
  ChevronRight,
} from 'lucide-react';
import { TurnByTurnManeuverDto } from '@safarai/types';

interface CoPilotTurnByTurnProps {
  currentManeuver?: TurnByTurnManeuverDto | null;
  nextManeuver?: TurnByTurnManeuverDto | null;
  highContrastMode?: boolean;
  /** Why no current maneuver is shown, when the reason is not "the provider supplied none". */
  unavailableMessage?: string;
}

export function CoPilotTurnByTurn({
  currentManeuver,
  nextManeuver,
  highContrastMode = true,
  unavailableMessage = 'Turn-by-turn guidance unavailable • The routing provider supplied no maneuvers',
}: CoPilotTurnByTurnProps) {
  if (!currentManeuver) {
    return (
      <div
        className={`rounded-2xl border p-4 text-center ${
          highContrastMode
            ? 'bg-black/90 border-slate-800 text-slate-400'
            : 'bg-obsidian/80 border-slate-800 text-slate-400'
        }`}
      >
        <p className="text-sm font-mono" data-testid="turn-by-turn-unavailable">
          {unavailableMessage}
        </p>
      </div>
    );
  }

  const formatDistance = (meters: number) => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
  };

  const getManeuverIcon = (type: TurnByTurnManeuverDto['maneuverType'], size = 'h-8 w-8') => {
    switch (type) {
      case 'TURN_LEFT':
        return <ArrowUpLeft className={`${size} text-cyan-400`} />;
      case 'TURN_RIGHT':
        return <ArrowUpRight className={`${size} text-cyan-400`} />;
      case 'EXIT_RAMP':
        return <ArrowUpRight className={`${size} text-amber-400`} />;
      case 'U_TURN':
        return <RotateCcw className={`${size} text-amber-400`} />;
      case 'ROUNDABOUT':
        return <Compass className={`${size} text-emerald-400`} />;
      case 'CHARGING_AHEAD':
        return <Zap className={`${size} text-emerald-400 animate-pulse`} />;
      case 'TOLL_AHEAD':
        return <Ticket className={`${size} text-amber-400`} />;
      case 'STRAIGHT':
        return <ArrowUp className={`${size} text-cyan-400`} />;
      case 'UNKNOWN':
      default:
        // No direction is implied for a maneuver the provider did not specify.
        return <CircleHelp className={`${size} text-slate-400`} aria-label="Maneuver not specified" />;
    }
  };

  const hudBg = highContrastMode
    ? 'bg-black/95 border-cyan-500/30 shadow-[0_0_25px_rgba(6,182,212,0.15)]'
    : 'bg-obsidian/90 border-slate-700/60 backdrop-blur-xl';

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 transition-all ${hudBg}`} data-testid="turn-by-turn">
      <div className="flex items-start justify-between gap-4">
        {/* Maneuver Icon in prominent circle */}
        <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-cyan-950/60 border border-cyan-500/40">
          {getManeuverIcon(currentManeuver.maneuverType, 'h-8 w-8 sm:h-10 sm:w-10')}
        </div>

        {/* Instruction and Road Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black font-mono text-cyan-300 tracking-tight">
              In {formatDistance(currentManeuver.distanceMeters)}
            </span>
            {currentManeuver.speedLimitKmh && (
              <span className="px-1.5 py-0.5 rounded border border-slate-600 bg-obsidian-panel text-[10px] font-bold text-slate-300 font-mono">
                MAX {currentManeuver.speedLimitKmh}
              </span>
            )}
          </div>

          <h2 className="text-base sm:text-lg font-bold text-slate-100 truncate mt-0.5">
            {currentManeuver.instruction ?? (
              <span className="text-slate-400 font-medium italic">No instruction from the routing provider</span>
            )}
          </h2>

          {currentManeuver.roadName && (
            <p className="text-xs sm:text-sm text-slate-400 font-medium truncate mt-0.5">
              {currentManeuver.roadName}
            </p>
          )}
        </div>
      </div>

      {/* Next Maneuver Preview Banner */}
      {nextManeuver && (
        <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 font-mono">
          <div className="flex items-center gap-1.5 truncate">
            <span className="text-slate-500">THEN:</span>
            {getManeuverIcon(nextManeuver.maneuverType, 'h-3.5 w-3.5')}
            <span className="truncate text-slate-300">{nextManeuver.instruction ?? '—'}</span>
          </div>
          <span className="flex-shrink-0 text-slate-500 flex items-center gap-1">
            {formatDistance(nextManeuver.distanceMeters)}
            <ChevronRight className="h-3 w-3" />
          </span>
        </div>
      )}
    </div>
  );
}
