'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import {
  LayoutDashboard,
  Navigation,
  MapPin,
  Activity,
  BarChart3,
  MessageSquare,
  AlertTriangle,
  Building2,
  Settings,
  LifeBuoy,
} from 'lucide-react';

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  const navItems = [
    {
      title: 'Navigation & Travel',
      items: [
        { href: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { href: '/routes/planner', label: 'Route & Range Planner', icon: <Navigation className="w-4 h-4" /> },
        { href: '/stations', label: 'Charging Stations', icon: <MapPin className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Diagnostics & Metrics',
      items: [
        { href: '/battery', label: 'Battery Health (SOH)', icon: <Activity className="w-4 h-4" /> },
        { href: '/trips', label: 'Trip & Carbon Analytics', icon: <BarChart3 className="w-4 h-4" /> },
        { href: '/community', label: 'Community Reviews', icon: <MessageSquare className="w-4 h-4" /> },
        { href: '/sos', label: 'Emergency SOS', icon: <AlertTriangle className="w-4 h-4 text-rose-400" /> },
      ],
    },
  ];

  // Role Specific Sections
  const roleItems: { role: string; items: Array<{ href: string; label: string; icon: React.ReactNode }> } = {
    role: user?.role || 'DRIVER',
    items: [],
  };

  if (user?.role === 'FLEET_MANAGER') {
    roleItems.items.push(
      { href: '/fleet', label: 'Fleet Operations', icon: <Building2 className="w-4 h-4 text-cyan-400" /> },
      { href: '/fleet/vehicles', label: 'Fleet Telemetry', icon: <Activity className="w-4 h-4 text-cyan-400" /> }
    );
  } else if (user?.role === 'STATION_ADMIN') {
    roleItems.items.push(
      { href: '/admin/stations', label: 'Station Management', icon: <Settings className="w-4 h-4 text-amber-400" /> }
    );
  } else if (user?.role === 'SUPPORT_STAFF') {
    roleItems.items.push(
      { href: '/support/sos-queue', label: 'Live SOS Queue', icon: <LifeBuoy className="w-4 h-4 text-rose-400" /> }
    );
  }

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-950/60 p-4 flex flex-col justify-between hidden md:flex min-h-[calc(100vh-4rem)]">
      <div className="space-y-6">
        {navItems.map((section, idx) => (
          <div key={idx}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2 px-3">
              {section.title}
            </div>
            <nav className="space-y-1">
              {section.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/80'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}

        {roleItems.items.length > 0 && (
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-500/80 mb-2 px-3">
              Role Specialized Portal
            </div>
            <nav className="space-y-1">
              {roleItems.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/80'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 text-center">
        <div className="text-[11px] font-semibold text-slate-300">SafarAI Platform</div>
        <div className="text-[10px] text-slate-500 mt-0.5">v1.0.0 Production Baseline</div>
      </div>
    </aside>
  );
}
