'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { DemoAccountSwitcher } from '@/components/shared/DemoAccountSwitcher';
import { Zap, Lock, Mail, ArrowRight, AlertCircle, ArrowLeft, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * SafarAI User Login & Demo Access Portal
 * 
 * Features:
 * - Neo-Brutalist & Glassmorphic Split-Screen layout with warm beige background
 * - Universal "← Back to SafarAI" navigation header
 * - 1-Click interactive Demo Persona switchboard for all 4 roles
 * - Secure dual-token credential submission with live password reveal toggle
 */
export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  
  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Authentication Submission Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
      router.push('/dashboard');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to sign in. Please verify your email and password credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] flex flex-col justify-between p-4 sm:p-6 lg:p-10 relative overflow-hidden">
      {/* Background Decorative Ambient Blobs */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-sky-200/30 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-amber-200/20 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Header: Back to SafarAI Button + Brand */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between z-10">
        <Link
          href="/"
          className="btn-neo-press inline-flex items-center space-x-2 px-4 py-2 rounded-2xl bg-white text-slate-900 border-2 border-slate-900 text-xs font-black shadow-neo-sm hover:bg-beige-50 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to SafarAI</span>
        </Link>

        <Link href="/" className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center text-white border-2 border-slate-900 shadow-neo-sm">
            <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
          </div>
          <span className="text-lg font-black tracking-tight text-slate-900 font-display hidden sm:inline">
            Safar<span className="text-azure-600">AI</span>
          </span>
        </Link>
      </div>

      {/* Main Dual-Column Content Grid */}
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center my-auto py-6 z-10">
        {/* Left Column: Visual Brand Travel Card (Hidden on Mobile, Visible on LG) */}
        <div className="hidden lg:block lg:col-span-5 space-y-6">
          <div className="relative rounded-3xl bg-white p-3 border-2 border-slate-900 shadow-neo-lg overflow-hidden">
            {/* Travel Photography Showcase */}
            <div className="relative h-80 w-full rounded-2xl overflow-hidden bg-slate-900">
              <img
                src="https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=800&q=80"
                alt="Electric Vehicle Mountain Corridor"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
              
              <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-900/10 text-slate-950 text-[10px] font-black shadow-xs">
                ⚡ UNIFIED TELEMETRY
              </div>

              <div className="absolute bottom-4 inset-x-4 text-white">
                <div className="text-base font-black font-display leading-tight">
                  Seamless National EV Network
                </div>
                <p className="text-xs text-slate-300 mt-1 font-medium">
                  Physics range prediction, 30-min guaranteed slot bookings, and battery life diagnostics.
                </p>
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-slate-100 text-center">
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">14,200+</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">Fast Bays</div>
              </div>
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">99.8%</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">Uptime</div>
              </div>
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">8-Year</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">SOH Model</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Authentication Card & 1-Click Role Switchboard */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl bg-white/95 backdrop-blur-xl p-6 sm:p-8 border-2 border-slate-900 shadow-neo-lg space-y-6">
            {/* Header Title */}
            <div>
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[10px] font-black uppercase tracking-wider mb-2 border border-azure-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Single Sign-On & Demo Access</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Sign In to Your Workspace
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                Access your driver telemetry, charging station controls, or fleet operations console.
              </p>
            </div>

            {/* 1-Click Quick Demo Account Switcher */}
            <div className="p-4 rounded-2xl bg-slate-900 text-white border-2 border-slate-900 shadow-neo-sm">
              <div className="text-[10px] uppercase font-black tracking-wider text-slate-400 mb-2.5 flex items-center justify-between">
                <span>⚡ Quick 1-Click Demo Personas</span>
                <span className="text-emerald-400 font-bold">Instant Login</span>
              </div>
              <DemoAccountSwitcher />
            </div>

            <div className="relative flex items-center justify-center">
              <div className="border-t-2 border-slate-200 w-full" />
              <span className="bg-white px-3 text-[10px] font-black uppercase tracking-wider text-slate-400 absolute">
                Or Sign In with Credentials
              </span>
            </div>

            {/* Standard Email & Password Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center space-x-2.5 text-xs font-bold text-rose-700 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="driver@safarai.io"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                    Password
                  </label>
                  <span className="text-[11px] font-bold text-azure-600 hover:underline cursor-pointer">
                    Forgot password?
                  </span>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-11 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="neo-azure"
                disabled={isSubmitting}
                className="w-full py-6 text-sm font-black flex items-center justify-center space-x-2"
              >
                <span>{isSubmitting ? 'Authenticating...' : 'Sign In to SafarAI'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            {/* Footer Registration Link */}
            <div className="pt-2 text-center text-xs font-bold text-slate-600">
              New to SafarAI?{' '}
              <Link href="/register" className="text-azure-600 hover:text-azure-800 font-black underline underline-offset-2">
                Create an Account & Garage
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Subtle Copyright Strip */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-[11px] font-bold text-slate-400 pt-4 border-t border-slate-200/80 z-10">
        <span>© {new Date().getFullYear()} SafarAI Technologies Inc. All rights reserved.</span>
        <div className="flex items-center space-x-4">
          <Link href="/" className="hover:text-slate-700">Terms of Service</Link>
          <Link href="/" className="hover:text-slate-700">Privacy Policy</Link>
        </div>
      </div>
    </div>
  );
}
