'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient, setAccessToken } from '@/lib/api-client';
import { UserDto, UserRole } from '@safarai/types';
import { Zap, Lock, Mail, User, ArrowRight, AlertCircle, Shield, ArrowLeft, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * SafarAI Account Registration & EV Garage Setup Portal
 * 
 * Features:
 * - Neo-Brutalist & Glassmorphic Split-Screen layout with warm beige canvas
 * - Universal "← Back to SafarAI" navigation header
 * - Role profile selector tabs (EV Driver, Fleet Manager, Station Operator, Support Staff)
 * - Secure registration with immediate JWT storage and dashboard transition
 */
export default function RegisterPage() {
  const router = useRouter();

  // Registration Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('DRIVER');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Submission Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const data = await apiClient<{ user: UserDto; accessToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, role }),
      });
      setAccessToken(data.accessToken);
      router.push('/dashboard');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to create account. Please verify your input details.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const roleOptions: { role: UserRole; title: string; desc: string; icon: string }[] = [
    { role: 'DRIVER', title: 'EV Driver', desc: 'Personal vehicle telemetry & route planner', icon: '🚗' },
    { role: 'FLEET_MANAGER', title: 'Fleet Manager', desc: 'Multi-vehicle telemetry & ESG reports', icon: '🏢' },
    { role: 'STATION_ADMIN', title: 'Station Admin', desc: 'Manage CPO charging bays & tariffs', icon: '⚡' },
    { role: 'SUPPORT_STAFF', title: 'Support Staff', desc: 'Emergency SOS recovery dispatch', icon: '🚨' },
  ];

  return (
    <div className="min-h-screen bg-[#faf8f5] flex flex-col justify-between p-4 sm:p-6 lg:p-10 relative overflow-hidden">
      {/* Background Decorative Ambient Blobs */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-emerald-200/25 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-azure-200/25 rounded-full blur-3xl pointer-events-none -z-10" />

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
        {/* Left Column: Benefits & Real-time Platform Highlights */}
        <div className="hidden lg:block lg:col-span-5 space-y-6">
          <div className="rounded-3xl bg-white p-6 border-2 border-slate-900 shadow-neo-lg space-y-5">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
              <span>🚀 Zero Friction Onboarding</span>
            </div>

            <h2 className="text-2xl font-black text-slate-900 font-display leading-snug">
              Join India's Fastest Growing EV Intelligence Platform
            </h2>

            <div className="space-y-4 pt-2">
              <div className="flex items-start space-x-3">
                <div className="p-1 rounded-full bg-emerald-100 text-emerald-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">Deterministic Topographic Routing</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Live elevation, thermal drag, and kinetic regen math calibrated for Indian EV models.
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-1 rounded-full bg-azure-100 text-azure-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">Guaranteed 30-Minute Slot Locks</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Never wait in long charging queues at highway toll food courts again.
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-1 rounded-full bg-amber-100 text-amber-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">8-Year Battery Warranty SOH Analytics</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Electrochemical preservation advice preventing premature pack degradation.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Registration Form */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl bg-white/95 backdrop-blur-xl p-6 sm:p-8 border-2 border-slate-900 shadow-neo-lg space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Create Your Account
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                Select your primary role to configure your personalized workspace.
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center space-x-2.5 text-xs font-bold text-rose-700 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Role Profile Selection Grid */}
            <div>
              <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2">
                Choose Your Workspace Persona
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {roleOptions.map((opt) => (
                  <button
                    key={opt.role}
                    type="button"
                    onClick={() => setRole(opt.role)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all ${
                      role === opt.role
                        ? 'border-slate-900 bg-slate-900 text-white shadow-neo-sm -translate-y-0.5'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-beige-50'
                    }`}
                  >
                    <div className="text-base mb-1">{opt.icon}</div>
                    <div className="text-xs font-black leading-snug">{opt.title}</div>
                    <div className={`text-[10px] mt-0.5 line-clamp-1 ${role === opt.role ? 'text-slate-300' : 'text-slate-500'}`}>
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Registration Input Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rohan Sharma"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all"
                  />
                </div>
              </div>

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
                    placeholder="rohan@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                  Create Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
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
                variant="neo-emerald"
                disabled={isSubmitting}
                className="w-full py-6 text-sm font-black flex items-center justify-center space-x-2"
              >
                <span>{isSubmitting ? 'Creating Account...' : 'Complete Registration'}</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </Button>
            </form>

            <div className="pt-2 text-center text-xs font-bold text-slate-600">
              Already have an account?{' '}
              <Link href="/login" className="text-azure-600 hover:text-azure-800 font-black underline underline-offset-2">
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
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
