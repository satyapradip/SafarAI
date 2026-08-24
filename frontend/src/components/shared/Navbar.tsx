'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/providers/AuthProvider';
import { useSocket } from '@/providers/SocketProvider';
import { RoleBadge } from './RoleBadge';
import { Zap, LogOut, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Navbar() {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 backdrop-blur-xl px-4 sm:px-6 shadow-xs">
      <div className="flex items-center space-x-3">
        <Link href="/" className="flex items-center space-x-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-tr from-azure-600 to-sky-500 text-white font-bold shadow-md shadow-azure-500/25 group-hover:scale-105 transition-transform">
            <Zap className="h-4 w-4 fill-white" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-slate-900 font-display">
            Safar<span className="text-azure-600">AI</span>
          </span>
        </Link>
      </div>

      <div className="flex items-center space-x-3 sm:space-x-4">
        {/* Real-time WebSocket connection status badge */}
        <div
          className={`flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
            isConnected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-slate-100 border-slate-200 text-slate-500'
          }`}
          title={isConnected ? 'Live Real-time WebSocket Connected' : 'Connecting to Real-time WebSocket...'}
        >
          <Radio className={`w-3 h-3 ${isConnected ? 'animate-pulse text-emerald-500' : 'text-slate-400'}`} />
          <span className="text-[10px] tracking-wider uppercase font-extrabold">
            {isConnected ? 'LIVE' : 'CONNECTING'}
          </span>
        </div>

        {user ? (
          <div className="flex items-center space-x-3 pl-3 border-l border-slate-200">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-extrabold text-slate-900 leading-none">{user.name}</div>
              <div className="text-[10px] text-slate-400 font-medium mt-0.5">{user.email}</div>
            </div>
            <RoleBadge role={user.role} />
            <button
              onClick={() => logout()}
              title="Sign Out"
              className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-all"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link href="/login">
            <Button size="sm" className="rounded-2xl text-xs font-extrabold bg-azure-600 hover:bg-azure-700 text-white shadow-sm">
              Sign In
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
