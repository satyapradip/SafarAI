'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { useSocket } from '@/providers/SocketProvider';
import { RoleBadge } from './RoleBadge';
import { Zap, LogOut, Radio } from 'lucide-react';

export function Navbar() {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800 bg-slate-950/80 backdrop-blur-xl px-6">
      <div className="flex items-center space-x-3">
        <Link href="/dashboard" className="flex items-center space-x-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 font-bold shadow-lg shadow-emerald-500/20">
            <Zap className="h-5 w-5 fill-slate-950" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            Safar<span className="gradient-text">AI</span>
          </span>
        </Link>
      </div>

      <div className="flex items-center space-x-4">
        {/* Real-time WebSocket connection status badge */}
        <div
          className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs border ${
            isConnected
              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-400'
              : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}
          title={isConnected ? 'Live WebSocket Connected' : 'Connecting WebSocket...'}
        >
          <Radio className={`w-3 h-3 ${isConnected ? 'animate-pulse text-emerald-400' : 'text-slate-500'}`} />
          <span className="text-[11px] font-medium">{isConnected ? 'LIVE' : 'CONNECTING'}</span>
        </div>

        {user ? (
          <div className="flex items-center space-x-3 pl-2 border-l border-slate-800">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-slate-200">{user.name}</div>
              <div className="text-[10px] text-slate-400">{user.email}</div>
            </div>
            <RoleBadge role={user.role} />
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            Sign In
          </Link>
        )}
      </div>
    </header>
  );
}
