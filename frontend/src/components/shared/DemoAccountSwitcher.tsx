'use client';

import React from 'react';
import { UserRole } from '@safarai/types';
import { useAuth, DEMO_CREDENTIALS } from '@/providers/AuthProvider';
import { ShieldCheck, User, Users, Zap, LifeBuoy } from 'lucide-react';

export function DemoAccountSwitcher() {
  const { user, switchDemoRole, isLoading } = useAuth();

  const roles: Array<{ role: UserRole; icon: React.ReactNode; color: string }> = [
    { role: 'DRIVER', icon: <User className="w-4 h-4" />, color: 'emerald' },
    { role: 'FLEET_MANAGER', icon: <Users className="w-4 h-4" />, color: 'cyan' },
    { role: 'STATION_ADMIN', icon: <Zap className="w-4 h-4" />, color: 'amber' },
    { role: 'SUPPORT_STAFF', icon: <LifeBuoy className="w-4 h-4" />, color: 'rose' },
  ];

  return (
    <div className="glass-panel p-4 rounded-xl border border-emerald-500/20 mb-6">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Quick Demo Role Switcher
          </h4>
        </div>
        <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
          1-Click Switch
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {roles.map(({ role, icon }) => {
          const cred = DEMO_CREDENTIALS[role];
          const isActive = user?.role === role;

          return (
            <button
              key={role}
              type="button"
              disabled={isLoading}
              onClick={() => switchDemoRole(role)}
              className={`flex items-start space-x-2 p-2.5 rounded-lg border text-left transition-all ${
                isActive
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500/50'
                  : 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
              }`}
            >
              <div className={`mt-0.5 ${isActive ? 'text-emerald-400' : 'text-slate-400'}`}>
                {icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium truncate">{cred.name.split(' ')[0]}</div>
                <div className="text-[10px] text-slate-400 truncate">{cred.description}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
