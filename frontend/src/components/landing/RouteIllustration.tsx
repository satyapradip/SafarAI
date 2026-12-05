import React from 'react';
import { CircleDashed, Gauge, Route as RouteIcon } from 'lucide-react';

/**
 * Hero artwork (DESIGN.md PAGE 01, DEC-070): an abstract drawing of a planned drive — a start, a destination, two
 * charging candidates (hollow: candidates, not confirmed stops) and contour lines. It is labelled as an
 * illustration and carries no numbers, places, availability or live state, so it can never be read as a real trip
 * (CLAUDE.md non-negotiable 1). The route draws once on load, only when the visitor allows motion.
 */
const CHECKS = [
  { icon: RouteIcon, title: 'Route', text: 'From a mapping provider, with its source' },
  { icon: Gauge, title: 'Energy', text: 'Calculated for the vehicle you describe' },
  { icon: CircleDashed, title: 'Unknowns', text: 'Shown as unknown, never filled in' },
];

const ROUTE = 'M64 300 C 128 268, 150 214, 214 204 S 318 196, 350 150 S 402 82, 432 62';

export function RouteIllustration() {
  return (
    <figure className="relative motion-safe:animate-riseIn">
      <div className="relative overflow-hidden rounded-panel bg-obsidian shadow-raised ring-1 ring-black/5">
        <svg viewBox="0 0 480 360" className="block h-auto w-full" role="img" aria-labelledby="route-illustration-title">
          <title id="route-illustration-title">Illustration of a planned drive with two charging candidates along the route</title>
          <defs>
            <linearGradient id="ri-route" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#2dd4bf" />
            </linearGradient>
            <radialGradient id="ri-glow" cx="70%" cy="20%" r="70%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="480" height="360" fill="url(#ri-glow)" />
          {/* Contour lines: terrain, not data. */}
          <g fill="none" stroke="white" strokeOpacity="0.08" strokeWidth="1.5">
            <path d="M-20 330 C 80 290, 160 330, 260 300 S 420 270, 500 300" />
            <path d="M-20 290 C 70 250, 170 290, 270 258 S 410 230, 500 252" />
            <path d="M-20 250 C 90 214, 180 246, 280 214 S 400 186, 500 204" />
            <path d="M-20 120 C 60 90, 140 130, 230 104 S 380 60, 500 84" />
            <path d="M-20 80 C 80 50, 150 86, 250 62 S 390 22, 500 40" />
          </g>
          {/* Route: soft casing, then the line that draws in. pathLength=1 lets the animation use 0→1. */}
          <path d={ROUTE} fill="none" stroke="white" strokeOpacity="0.12" strokeWidth="16" strokeLinecap="round" />
          <path
            d={ROUTE}
            fill="none"
            stroke="url(#ri-route)"
            strokeWidth="5"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1"
            className="motion-safe:animate-routeDraw"
          />
          {/* Start */}
          <circle cx="64" cy="300" r="11" fill="#0b1220" stroke="white" strokeWidth="3" />
          {/* Charging candidates: hollow rings — candidates, not confirmed stops. */}
          <circle cx="214" cy="204" r="12" fill="#0b1220" stroke="#2dd4bf" strokeWidth="3" strokeDasharray="4 3" />
          <circle cx="350" cy="150" r="12" fill="#0b1220" stroke="#2dd4bf" strokeWidth="3" strokeDasharray="4 3" />
          {/* Destination */}
          <circle cx="432" cy="62" r="14" fill="white" />
          <circle cx="432" cy="62" r="5" fill="#0b1220" />
          {/* Legend */}
          <g fontFamily="inherit" fontSize="17" fill="white" fillOpacity="0.8">
            <text x="84" y="324">Start</text>
            <text x="200" y="240">Charging candidate</text>
            <text x="338" y="38">Destination</text>
          </g>
        </svg>

        <ul className="grid grid-cols-1 divide-y divide-white/10 border-t border-white/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {CHECKS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3 p-4">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-white">{title}</p>
                <p className="text-xs text-slate-300">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="mt-3 text-xs text-slate-500">Illustration. Your plan shows your own route, candidates and data sources.</figcaption>
    </figure>
  );
}
