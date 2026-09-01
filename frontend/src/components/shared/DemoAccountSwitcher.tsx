'use client';

import React from 'react';
import { UserRole } from '@safarai/types';
import { useAuth, DEMO_CREDENTIALS } from '@/providers/AuthProvider';
import { ShieldCheck, User, Users, Zap, LifeBuoy, CheckCircle2 } from 'lucide-react';

export function DemoAccountSwitcher() {
  const { user, switchDemoRole, isLoading } = useAuth();

  const roles: Array<{
    role: UserRole;
    icon: React.ReactNode;
    color: string;
    bgActive: string;
    borderActive: string;
    textActive: string;
    badgeColor: string;
  }> = [
    {
      role: 'DRIVER',
      icon: <User className="w-4 h-4" />,
      color: 'emerald',
      bgActive: 'bg-emerald-500/20',
      borderActive: 'border-emerald-400 ring-2 ring-emerald-500/40',
      textActive: 'text-emerald-300',
      badgeColor: 'bg-emerald-500/30 text-emerald-300',
    },
    {
      role: 'FLEET_MANAGER',
      icon: <Users className="w-4 h-4" />,
      color: 'cyan',
      bgActive: 'bg-cyan-500/20',
      borderActive: 'border-cyan-400 ring-2 ring-cyan-500/40',
      textActive: 'text-cyan-300',
      badgeColor: 'bg-cyan-500/30 text-cyan-300',
    },
    {
      role: 'STATION_ADMIN',
      icon: <Zap className="w-4 h-4" />,
      color: 'amber',
      bgActive: 'bg-amber-500/20',
      borderActive: 'border-amber-400 ring-2 ring-amber-500/40',
      textActive: 'text-amber-300',
      badgeColor: 'bg-amber-500/30 text-amber-300',
    },
    {
      role: 'SUPPORT_STAFF',
      icon: <LifeBuoy className="w-4 h-4" />,
      color: 'rose',
      bgActive: 'bg-rose-500/20',
      borderActive: 'border-rose-400 ring-2 ring-rose-500/40',
      textActive: 'text-rose-300',
      badgeColor: 'bg-rose-500/30 text-rose-300',
    },
  ];

  return (
    <div className="relative overflow-hidden rounded-3xl bg-slate-900 border border-slate-700/80 p-5 shadow-2xl mb-8 backdrop-blur-2xl">
      {/* Subtle Background Glow Accent */}
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-azure-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="flex items-center justify-between mb-3.5 relative z-10">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-xs">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-100 font-display">
              Quick Demo Role Switcher
            </h4>
            <p className="text-[11px] text-slate-400">Switch persona to test role-tailored dashboards and authorization gates</p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-azure-400 bg-azure-950/80 border border-azure-800/80 px-2.5 py-1 rounded-full shadow-inner">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          1-Click Switch
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
        {roles.map(({ role, icon, bgActive, borderActive, textActive, badgeColor }) => {
          const cred = DEMO_CREDENTIALS[role];
          const isActive = user?.role === role;

          return (
            <button
              key={role}
              type="button"
              disabled={isLoading}
              onClick={() => switchDemoRole(role)}
              className={`group relative flex flex-col justify-between p-3.5 rounded-2xl border text-left transition-all duration-300 ${
                isActive
                  ? `${bgActive} ${borderActive} shadow-lg shadow-black/40 scale-[1.02]`
                  : 'bg-slate-800/90 border-slate-700/80 hover:bg-slate-800 hover:border-slate-500 hover:-translate-y-0.5 shadow-md'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div
                  className={`p-2 rounded-xl border transition-colors ${
                    isActive
                      ? `${badgeColor} border-white/20 shadow-xs`
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 group-hover:text-white'
                  }`}
                >
                  {icon}
                </div>
                {isActive ? (
                  <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 shadow-xs">
                    <CheckCircle2 className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-400 group-hover:text-slate-200">
                    Switch →
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className={`text-xs font-black tracking-tight ${isActive ? textActive : 'text-slate-100 group-hover:text-white'}`}>
                  {cred.name}
                </div>
                <div className="text-[11px] font-medium text-slate-300 mt-0.5 line-clamp-1">
                  {cred.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
