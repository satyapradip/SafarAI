'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Sparkles, Bot } from 'lucide-react';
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
      {/* Floating Rounded CoPilot AI Button */}
      <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 group select-none">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="relative flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-gradient-to-tr from-cyan-600 to-emerald-500 text-white shadow-[0_10px_30px_rgba(6,182,212,0.4)] border-2 border-white/60 hover:scale-110 active:scale-95 transition-all duration-300"
          title="Open SafarAI CoPilot Assistant"
          aria-label="Ask CoPilot AI"
        >
          {/* Outer Pulsing Aura Ring */}
          <span className="absolute -inset-1 rounded-full bg-cyan-400/30 blur-sm animate-pulse pointer-events-none" />

          {/* Center Icon */}
          <div className="relative flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-white animate-spin-slow" />
          </div>

          {/* Tooltip Badge on Desktop Hover */}
          <div className="hidden sm:group-hover:flex absolute right-16 top-1/2 -translate-y-1/2 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-cyan-500/40 text-xs font-bold text-cyan-200 shadow-xl pointer-events-none whitespace-nowrap animate-fadeIn">
            <Bot className="w-3.5 h-3.5 text-cyan-400" />
            <span>Ask CoPilot AI</span>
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
      />
    </>
  );
}
