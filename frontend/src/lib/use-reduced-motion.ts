'use client';

import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** Whether the traveler asked for reduced motion; false where the media query is unavailable. */
export function prefersReducedMotion(win: Pick<Window, 'matchMedia'> | undefined): boolean {
  return typeof win?.matchMedia === 'function' && win.matchMedia(QUERY).matches;
}

/**
 * The reduced-motion preference, kept up to date. CSS animation is already reduced in globals.css; JavaScript
 * animation (canvas loops, scripted scrolling) must check this hook (DESIGN.md §30).
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(QUERY);
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}
