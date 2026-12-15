'use client';

import { useEffect, useRef, useState } from 'react';

const SCENE_KEY = 'safarai:drive-scene';
export const INTERVAL_MS = 10_000;

export function useDriveShow(count: number) {
  const container = useRef<HTMLElement>(null);
  const initialized = useRef(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [editing, setEditing] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const playing = visible && !paused && !editing && !reduced;

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    try {
      const last = Number(sessionStorage.getItem(SCENE_KEY) ?? -1);
      if (Number.isInteger(last) && last >= 0 && last < count) setIndex((last + 1) % count);
    } catch { /* Private browsing can disable storage. */ }
  }, [count]);

  useEffect(() => {
    try {
      sessionStorage.setItem(SCENE_KEY, String(index));
    } catch { /* Scene memory is optional. */ }
  }, [index]);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReduced(media.matches);
    let onScreen = true;
    const syncVisible = () => setVisible(onScreen && !document.hidden);
    syncMotion();
    syncVisible();
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      syncVisible();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', syncVisible);
    media.addEventListener('change', syncMotion);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisible);
      media.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex((index + 1) % count), INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [playing, index, count]);

  return { container, index, setIndex, playing, paused, setPaused, reduced, setEditing };
}
