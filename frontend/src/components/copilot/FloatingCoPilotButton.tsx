'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ClaudeInspiredIcon } from './ClaudeInspiredIcon';
import { AIAssistantDrawer } from './AIAssistantDrawer';

export function FloatingCoPilotButton() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number }>({
    latitude: 19.0657,
    longitude: 72.8688,
  });

  // Try retrieving user's active coordinates if Geolocation is permitted
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCurrentLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        },
        () => {
          // Keep default Mumbai-Pune corridor coordinate fallback
        },
        { timeout: 5000, maximumAge: 60000 }
      );
    }
  }, []);

  // Suppress floating FAB on the dedicated full-screen live HUD (it has its own built-in cockpit action bar)
  if (pathname && pathname.includes('/live')) {
    return null;
  }

  return (
    <>
      {/* Classy Weightless Floating CoPilot Button (Claude-inspired terracotta aesthetic, enlarged for PC) */}
      <div className="fixed bottom-20 md:bottom-7 right-4 sm:right-7 z-40 group select-none animate-classy-float">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="relative flex items-center justify-center w-14 h-14 sm:w-15 sm:h-15 md:w-16 md:h-16 lg:w-17 lg:h-17 rounded-full bg-gradient-to-b from-[#2a2420] via-[#1c1815] to-[#12100e] text-[#D97757] border border-[#D97757]/45 shadow-[0_12px_36px_rgba(217,119,87,0.30)] hover:shadow-[0_20px_50px_rgba(217,119,87,0.48)] hover:scale-105 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
          title="Open SafarAI CoPilot In-Cabin Intelligence"
          aria-label="Ask SafarAI CoPilot"
        >
          {/* Subtle Ambient Aura */}
          <span className="absolute -inset-1 rounded-full bg-[#D97757]/15 blur-md pointer-events-none group-hover:bg-[#D97757]/25 transition-all" />

          {/* Claude-Inspired Terracotta Starburst Emblem */}
          <div className="relative flex items-center justify-center group-hover:rotate-45 transition-transform duration-500 ease-out">
            <ClaudeInspiredIcon className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 text-[#D97757]" />
          </div>

          {/* Refined Desktop Hover Badge */}
          <div className="hidden sm:group-hover:flex absolute right-20 top-1/2 -translate-y-1/2 items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#1c1a18]/95 border border-stone-700/80 shadow-2xl pointer-events-none whitespace-nowrap animate-in fade-in slide-in-from-right-2 duration-200">
            <ClaudeInspiredIcon className="w-4 h-4 text-[#D97757]" />
            <div className="text-left">
              <div className="text-xs font-black text-stone-100 font-display">Ask SafarAI CoPilot</div>
              <div className="text-[10px] text-stone-400 font-medium">Gemini 3.5 • Full Journey Intelligence</div>
            </div>
          </div>
        </button>
      </div>

      {/* Global AI Assistant Drawer */}
      <AIAssistantDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        currentLocation={currentLocation}
        vehicleMode="EV"
        currentSocPercent={80}
        originName="Mumbai BKC"
        destinationName="Pune Hinjewadi"
        corridorName="Mumbai-Pune Expressway (NH 48) & Western Ghats"
      />
    </>
  );
}
