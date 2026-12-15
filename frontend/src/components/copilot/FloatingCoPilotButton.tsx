'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageSquareText } from 'lucide-react';
import { AIAssistantDrawer } from './AIAssistantDrawer';
import { useAuth } from '@/providers/AuthProvider';
import { getSessionEpoch } from '@/lib/api-client';
import { deviceLocationMessage, requestDeviceLocation } from '@/lib/device-location';
import { usesAppShell } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * The Copilot launcher (DESIGN.md §9, §23; Phase 1 decision D3). One drawer, opened from:
 * - the app header action at ≥ md (`Navbar`),
 * - the "Ask SafarAI" item of the mobile menu sheet,
 * - the floating button below md inside the app shell (above the bottom bar), and at every width on pages
 *   such as sign-in. The landing page has a header action and a dedicated section instead.
 */
interface CopilotLauncher {
  open: () => void;
  /** Whether the app shell (with its header action) is on screen. */
  shellMounted: boolean;
  setShellMounted: (mounted: boolean) => void;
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
  const { user } = useAuth();
  const path = usePathname();
  const viewedTrip = user ? path?.match(/^\/trips\/((?:intent_)?[\da-f-]{36})(?:\/|$)/i)?.[1] : undefined;
  const stationId = path?.match(/^\/stations\/([\da-f-]{36})(?:\/|$)/i)?.[1];
  const [selection, setSelection] = useState<{ owner: string; epoch: number; id: string }>();
  const epoch = getSessionEpoch();
  useEffect(() => {
    if (user && viewedTrip) setSelection({owner:user.id, epoch, id:viewedTrip});
    else if (!path?.startsWith('/stations')) setSelection(undefined);
  }, [user, viewedTrip, path, epoch]);
  const tripId = viewedTrip ?? (stationId && selection && selection.owner === user?.id && selection.epoch === epoch ? selection.id : undefined);
  const launcher = useMemo<CopilotLauncher>(
    () => ({ open: () => setIsOpen(true), shellMounted, setShellMounted }),
    [shellMounted]
  );
  return (
    <CopilotContext.Provider value={launcher}>
      {children}
      {isOpen && <TravelerDrawer key={[user?.id, getSessionEpoch(), tripId, stationId].join('/')}
        onClose={() => setIsOpen(false)} tripId={tripId} stationId={stationId} />}
    </CopilotContext.Provider>
  );
}

function TravelerDrawer({ onClose, tripId, stationId }: { onClose: () => void; tripId?: string; stationId?: string }) {
  const [currentLocation, setCurrentLocation] = useState<{latitude:number; longitude:number} | null>(null);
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

  return (
      <AIAssistantDrawer isOpen onClose={onClose} tripId={tripId} stationId={stationId}
        currentLocation={currentLocation}
        onRequestLocation={handleRequestLocation}
        isRequestingLocation={isLocating}
        locationMessage={locationMessage}
      />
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
  const { open, shellMounted } = useCopilot();
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The live trip has its own driving controls and no floating button. Same rule as the app shell.
  const onLiveTrip = !usesAppShell(pathname);
  const showLauncher = !onLiveTrip && pathname !== '/';
  const hidden = useCoversProtectedRegion(wrapperRef, showLauncher);

  if (!showLauncher) return null;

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
        title="Ask SafarAI"
        aria-label="Ask SafarAI CoPilot"
        className="flex h-14 min-w-14 items-center justify-center gap-2 rounded-pill bg-action px-4 text-white shadow-overlay transition-colors duration-micro ease-standard hover:bg-action-pressed focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
      >
        <MessageSquareText className="h-6 w-6" aria-hidden="true" />
        <span className="hidden text-sm font-semibold md:inline">Ask SafarAI</span>
      </button>
    </div>
  );
}
