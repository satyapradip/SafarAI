'use client';

import React from 'react';

/**
 * Claude-inspired Starburst Icon
 * An elegant, warm terracotta 8-ray geometric starburst symbol
 * inspired by Anthropic Claude's understated, classy intelligence aesthetic.
 */
export function ClaudeInspiredIcon({
  className = 'w-6 h-6',
  color = '#D97757',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Center Core */}
      <circle cx="12" cy="12" r="3.2" fill={color} />

      {/* North & South Cardinal Rays */}
      <rect x="10.5" y="1.5" width="3" height="6.5" rx="1.5" fill={color} />
      <rect x="10.5" y="16" width="3" height="6.5" rx="1.5" fill={color} />

      {/* West & East Cardinal Rays */}
      <rect x="1.5" y="10.5" width="6.5" height="3" rx="1.5" fill={color} />
      <rect x="16" y="10.5" width="6.5" height="3" rx="1.5" fill={color} />

      {/* Diagonal Rays (45 deg) */}
      <rect
        x="4.8"
        y="3.8"
        width="2.8"
        height="5.8"
        rx="1.4"
        transform="rotate(-45 6.2 6.7)"
        fill={color}
      />
      <rect
        x="16.4"
        y="15.4"
        width="2.8"
        height="5.8"
        rx="1.4"
        transform="rotate(-45 17.8 18.3)"
        fill={color}
      />
      <rect
        x="16.4"
        y="3.8"
        width="2.8"
        height="5.8"
        rx="1.4"
        transform="rotate(45 17.8 6.7)"
        fill={color}
      />
      <rect
        x="4.8"
        y="15.4"
        width="2.8"
        height="5.8"
        rx="1.4"
        transform="rotate(45 6.2 18.3)"
        fill={color}
      />
    </svg>
  );
}
