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

  const navSections = [
    {
      title: 'Navigation & Corridors',
      items: [
        { href: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { href: '/routes/planner', label: 'Route & Range Planner', icon: <Navigation className="w-4 h-4" /> },
        { href: '/stations', label: 'Charging Stations', icon: <MapPin className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Diagnostics & Analytics',
      items: [
        { href: '/battery', label: 'Battery Health (SOH)', icon: <Activity className="w-4 h-4" /> },
        { href: '/trips', label: 'Trip & Carbon Analytics', icon: <BarChart3 className="w-4 h-4" /> },
        { href: '/community', label: 'Community Reviews', icon: <MessageSquare className="w-4 h-4" /> },
        { href: '/sos', label: 'Emergency SOS', icon: <AlertTriangle className="w-4 h-4 text-rose-500" /> },
      ],
    },
  ];

  // Role Specialized Portals
  const roleSection = {
    title:
      user?.role === 'FLEET_MANAGER'
        ? 'Fleet Manager Portal'
        : user?.role === 'STATION_ADMIN'
        ? 'Station Operator Portal'
        : user?.role === 'SUPPORT_STAFF'
        ? 'Emergency Dispatch Portal'
        : null,
    items: [] as Array<{ href: string; label: string; icon: React.ReactNode }>,
  };

  if (user?.role === 'FLEET_MANAGER') {
    roleSection.items.push(
      { href: '/fleet', label: 'Fleet Overview', icon: <Building2 className="w-4 h-4 text-cyan-600" /> },
      { href: '/fleet/battery', label: 'Fleet Battery Matrix', icon: <Activity className="w-4 h-4 text-cyan-600" /> }
    );
  } else if (user?.role === 'STATION_ADMIN') {
    roleSection.items.push(
      { href: '/admin/stations', label: 'Manage Stations', icon: <Settings className="w-4 h-4 text-amber-600" /> },
      { href: '/admin/stations/new', label: 'Add New Hub', icon: <MapPin className="w-4 h-4 text-amber-600" /> }
    );
  } else if (user?.role === 'SUPPORT_STAFF') {
    roleSection.items.push(
      { href: '/support/sos-queue', label: 'Live SOS Queue', icon: <LifeBuoy className="w-4 h-4 text-rose-600" /> }
    );
  }

  return (
    <aside className="w-64 border-r border-slate-200/80 bg-white p-4 flex flex-col justify-between hidden md:flex min-h-[calc(100vh-4rem)] shadow-xs">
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

        {roleSection.title && roleSection.items.length > 0 && (
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-azure-600 mb-2 px-3">
              {roleSection.title}
            </div>
            <nav className="space-y-1">
              {roleSection.items.map((item) => {
                const isActive = pathname === item.href;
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
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-center space-y-1">
        <div className="text-xs font-extrabold text-slate-800">SafarAI Core</div>
        <div className="text-[10px] text-slate-400 font-medium">v1.0.0 • Connected</div>
      </div>
    </aside>
  );
}
