import React from 'react';
import Link from 'next/link';
import { MapPin, Zap } from 'lucide-react';

/**
 * Trip planner artwork (DESIGN.md PAGE 01, DEC-070): an abstract drawing of a planned drive — a start, a destination, two
 * charging candidates (hollow: candidates, not confirmed stops) and contour lines. It is labelled as an
 * illustration and carries no numbers, places, availability or live state, so it can never be read as a real trip
 * (CLAUDE.md non-negotiable 1). The route draws once on load, only when the visitor allows motion.
 */

const ROUTE = 'M64 300 C 128 268, 150 214, 214 204 S 318 196, 350 150 S 402 82, 432 62';

export function RouteIllustration() {
  return (
    <figure className="mt-8">
      <Link href="/trips/plan" aria-label="Open the trip planner" className="route-model block">
        <div className="route-plane">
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
                <text x="295" y="43">Destination</text>
              </g>
              <g className="route-car" aria-hidden="true" style={{ offsetPath: 'path("' + ROUTE + '")' }}>
                <rect x="-21" y="-10.5" width="42" height="23" rx="8" fill="#041019" opacity=".75" />
                <rect x="-20" y="-10" width="40" height="20" rx="7" fill="#fff9e9" />
                <path d="M-13 -7 Q-2 -10 10 -7 L13 0 10 7 Q-2 10 -13 7 L-15 0Z" fill="#142b3c" />
                <rect x="-9" y="-6" width="14" height="12" rx="3" fill="#577487" />
                <path d="M-18 -6 V6" stroke="#e34937" strokeWidth="2" />
                <path d="M17 -6 V-3 M17 3 V6" stroke="#ffcf61" strokeWidth="2" />
              </g>
            </svg>
          </div>
          <MapPin className="route-destination" size={38} aria-hidden="true" />
          <Zap className="route-charge" size={27} aria-hidden="true" />
        </div>
      </Link>
      <figcaption className="mt-8 text-xs text-slate-500">Illustration. Your plan shows your own route, candidates and data sources.</figcaption>
    </figure>
  );
}
