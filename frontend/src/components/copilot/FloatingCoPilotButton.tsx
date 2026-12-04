'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageSquareText } from 'lucide-react';
import { AIAssistantDrawer } from './AIAssistantDrawer';
import { hasTripContext } from '@/lib/copilot-context';
import { deviceLocationMessage, requestDeviceLocation } from '@/lib/device-location';
import { usesAppShell } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * The Copilot launcher (DESIGN.md §9, §23; Phase 1 decision D3). One drawer, opened from:
 * - the app header action at ≥ md (`Navbar`),
 * - the "Ask SafarAI" item of the mobile menu sheet,
 * - the floating button below md inside the app shell (above the bottom bar), and at every width on pages
 *   without the app shell (landing, sign-in). It hides while it would cover a map (`data-avoid-floating`).
 */
interface CopilotLauncher {
  open: () => void;
  /** Whether the app shell (with its header action) is on screen. */
  shellMounted: boolean;
  setShellMounted: (mounted: boolean) => void;
  /** "Origin → Destination" of the trip planned in this browser, when both names are known. */
  tripLabel: string | null;
}

const CopilotContext = createContext<CopilotLauncher | null>(null);

export function useCopilot(): CopilotLauncher {
  const launcher = useContext(CopilotContext);
  if (!launcher) throw new Error('useCopilot must be used inside <CopilotProvider>');
  return launcher;
}

export function CopilotProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [shellMounted, setShellMounted] = useState(false);
  // Names of a trip planned in this browser. A missing field stays missing; nothing is substituted.
  const [activeTrip, setActiveTrip] = useState<{
    originName?: string;
    destinationName?: string;
    tripId?: string;
    mode?: 'EV' | 'PETROL';
  } | null>(null);

  // A real device fix only; null (unavailable) until the browser provides one.
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  // Load active trip from localStorage and listen to updates
  useEffect(() => {
    const syncActiveTrip = () => {
      if (typeof window === 'undefined') return;
      try {
        const stored = localStorage.getItem('safarai_last_active_trip');
        if (stored) {
          const parsed = JSON.parse(stored);
          setActiveTrip({
            originName: parsed.originName || undefined,
            destinationName: parsed.destinationName || parsed.destName || undefined,
            tripId: parsed.tripId || parsed.id || undefined,
            mode: parsed.mode === 'PETROL' || parsed.mode === 'EV' ? parsed.mode : undefined,
          });
        } else {
          setActiveTrip(null);
        }
      } catch {
        // Storage unavailable (e.g. blocked site data) or a malformed stored trip: no trip context.
        setActiveTrip(null);
      }
    };

    syncActiveTrip();
    window.addEventListener('safarai_active_trip_updated', syncActiveTrip);
    window.addEventListener('storage', syncActiveTrip);
    return () => {
      window.removeEventListener('safarai_active_trip_updated', syncActiveTrip);
      window.removeEventListener('storage', syncActiveTrip);
    };
  }, []);

  // Location is requested only when the traveler taps "Share my location" in the drawer, never on page load.
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const handleRequestLocation = async () => {
    setIsLocating(true);
    setLocationMessage(null);
    const result = await requestDeviceLocation(typeof navigator !== 'undefined' ? navigator.geolocation : undefined);
    if (result.ok) {
      setCurrentLocation(result.location);
    } else {
      setLocationMessage(deviceLocationMessage(result.reason));
    }
    setIsLocating(false);
  };

  const tripKnown = activeTrip ? hasTripContext(activeTrip) : false;
  const originName = tripKnown ? activeTrip?.originName : undefined;
  const destinationName = tripKnown ? activeTrip?.destinationName : undefined;
  const tripLabel = tripKnown ? `${originName} → ${destinationName}` : null;

  const launcher = useMemo<CopilotLauncher>(
    () => ({ open: () => setIsOpen(true), shellMounted, setShellMounted, tripLabel }),
    [shellMounted, tripLabel]
  );

  return (
    <CopilotContext.Provider value={launcher}>
      {children}
      {/* Global AI Assistant Drawer. No battery level is passed: no authoritative SOC source is connected. */}
      <AIAssistantDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        currentLocation={currentLocation}
        onRequestLocation={handleRequestLocation}
        isRequestingLocation={isLocating}
        locationMessage={locationMessage}
        vehicleMode={activeTrip?.mode || 'EV'}
        tripId={activeTrip?.tripId}
        originName={originName}
        destinationName={destinationName}
      />
    </CopilotContext.Provider>
  );
}

/** Marks an element the floating button must never cover (maps). */
export const AVOID_FLOATING_ATTRIBUTE = 'data-avoid-floating';

/** True while `ref`'s box intersects any element marked with `data-avoid-floating`. */
function useCoversProtectedRegion(ref: React.RefObject<HTMLElement | null>, active: boolean): boolean {
  const [covers, setCovers] = useState(false);

  useEffect(() => {
    if (!active) {
      setCovers(false);
      return;
    }
    let frame = 0;
    const check = () => {
      frame = 0;
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const hit = Array.from(document.querySelectorAll(`[${AVOID_FLOATING_ATTRIBUTE}]`)).some((region) => {
        const r = region.getBoundingClientRect();
        return r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      });
      setCovers(hit);
    };
    // At most one layout read per frame, however many scroll or DOM events arrive.
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      observer.disconnect();
    };
  }, [ref, active]);

  return covers;
}

export function FloatingCoPilotButton() {
  const pathname = usePathname();
  const { open, shellMounted, tripLabel } = useCopilot();
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The live trip has its own driving controls and no floating button. Same rule as the app shell.
  const onLiveTrip = !usesAppShell(pathname);
  const hidden = useCoversProtectedRegion(wrapperRef, !onLiveTrip);

  if (onLiveTrip) return null;

  return (
    // Fixed in place: no idle float animation (DESIGN.md §30), so the target never moves under the pointer.
    // Below md it sits above the bottom bar (and the device safe area). Inside the app shell the header
    // action replaces it from md up.
    <div
      ref={wrapperRef}
      className={cn(
        'fixed right-4 z-40 select-none sm:right-7 bottom-[calc(5rem+env(safe-area-inset-bottom))]',
        shellMounted ? 'md:hidden' : 'md:bottom-7',
        hidden && 'pointer-events-none invisible opacity-0'
      )}
      aria-hidden={hidden || undefined}
    >
      {/* SafarAI-branded entry (DESIGN.md §6, §23): azure, a neutral chat icon, no glow or decorative motion. */}
      <button
        type="button"
        onClick={open}
        tabIndex={hidden ? -1 : undefined}
        title={tripLabel ? `Ask SafarAI about ${tripLabel}` : 'Ask SafarAI'}
        aria-label="Ask SafarAI CoPilot"
        className="flex h-14 min-w-14 items-center justify-center gap-2 rounded-pill bg-action px-4 text-white shadow-overlay transition-colors duration-micro ease-standard hover:bg-action-pressed focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
      >
        <MessageSquareText className="h-6 w-6" aria-hidden="true" />
        <span className="hidden text-sm font-semibold md:inline">Ask SafarAI</span>
      </button>
    </div>
  );
}
