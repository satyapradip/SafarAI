'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Navigation,
  MapPin,
  Activity,
  AlertTriangle,
  Radio,
  Award,
  Compass,
} from 'lucide-react';

export function Sidebar() {
  const pathname = usePathname();

  const [activeTrip, setActiveTrip] = useState<{
    originName: string;
    destinationName: string;
    originCoords: [number, number];
    destCoords: [number, number];
    tripId?: string;
    totalDistanceKm?: number;
  } | null>(null);

  useEffect(() => {
    const syncTrip = () => {
      if (typeof window === 'undefined') return;
      try {
        const stored = localStorage.getItem('safarai_last_active_trip');
        if (stored) {
          const parsed = JSON.parse(stored);
          const origCoords: [number, number] = parsed.originCoords || (parsed.originLat ? [parsed.originLat, parsed.originLng] : [19.0657, 72.8688]);
          const dstCoords: [number, number] = parsed.destCoords || (parsed.destLat ? [parsed.destLat, parsed.destLng] : [15.4909, 73.8278]);
          setActiveTrip({
            originName: parsed.originName || 'Origin Hub',
            destinationName: parsed.destinationName || parsed.destName || 'Destination Hub',
            originCoords: origCoords,
            destCoords: dstCoords,
            tripId: parsed.tripId || parsed.id,
            totalDistanceKm: parsed.totalDistanceKm || parsed.distanceKm,
          });
        }
      } catch {
        // Storage unavailable (e.g. blocked site data) or a malformed stored trip: keep the current
        // trip context.
      }
    };
    syncTrip();
    window.addEventListener('safarai_active_trip_updated', syncTrip);
    return () => window.removeEventListener('safarai_active_trip_updated', syncTrip);
  }, []);

  const liveHudHref = activeTrip?.originCoords
    ? `/trips/${activeTrip.tripId || 'demo'}/live?originLat=${activeTrip.originCoords[0]}&originLng=${activeTrip.originCoords[1]}&destLat=${activeTrip.destCoords[0]}&destLng=${activeTrip.destCoords[1]}&originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}`
    : '/trips/demo/live';

  const summaryHref = activeTrip
    ? `/trips/${activeTrip.tripId || 'demo'}/summary?originName=${encodeURIComponent(activeTrip.originName)}&destName=${encodeURIComponent(activeTrip.destinationName)}&distanceKm=${activeTrip.totalDistanceKm || 164}`
    : '/trips/demo/summary';

  const navSections = [
    {
      title: 'Journey & Planning',
      items: [
        { href: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { href: liveHudHref, label: 'Live Co-Pilot HUD', icon: <Radio className="w-4 h-4 text-cyan-500 animate-pulse" /> },
        { href: summaryHref, label: 'ESG Carbon Pass', icon: <Award className="w-4 h-4 text-emerald-500" /> },
        { href: '/trips/plan', label: 'Trip Setup Wizard', icon: <Navigation className="w-4 h-4 text-emerald-600" /> },
        { href: '/routes/planner', label: 'Route & Range Planner', icon: <Navigation className="w-4 h-4 text-azure-600" /> },
        { href: '/stations', label: 'Charging Stations', icon: <MapPin className="w-4 h-4 text-amber-500" /> },
      ],
    },
    {
      title: 'Diagnostics & Safety',
      items: [
        { href: '/battery', label: 'Battery Health (SOH)', icon: <Activity className="w-4 h-4 text-emerald-500" /> },
        { href: '/sos', label: 'Emergency SOS', icon: <AlertTriangle className="w-4 h-4 text-rose-500" /> },
        { href: '/404', label: 'Horizon 404 Preview', icon: <Compass className="w-4 h-4 text-sky-400" /> },
      ],
    },
  ];

  return (
    <aside className="w-64 border-r border-slate-200/80 bg-white p-4 hidden md:flex flex-col justify-between min-h-[calc(100vh-4rem)] shadow-xs">
      <div className="space-y-6">
        {navSections.map((section, idx) => (
          <div key={idx}>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2 px-3">
              {section.title}
            </div>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center space-x-3 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-azure-50 text-azure-700 border border-azure-200/60 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className={isActive ? 'text-azure-600' : 'text-slate-400'}>{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-center space-y-1">
        <div className="text-xs font-extrabold text-slate-800">SafarAI Core</div>
        <div className="text-[10px] text-slate-400 font-medium">v1.0.0 • Connected</div>
      </div>
    </aside>
  );
}
