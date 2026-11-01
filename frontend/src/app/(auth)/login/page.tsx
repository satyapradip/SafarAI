'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { Zap, Lock, Mail, ArrowRight, AlertCircle, ArrowLeft, Eye, EyeOff, Sparkles, Compass, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEMO_SIGN_IN_ENABLED } from '@/lib/demo-access';

/**
 * SafarAI Consumer Traveler Login Portal
 * 
 * Features:
 * - Neo-Brutalist & Glassmorphic Split-Screen layout with warm beige canvas
 * - Multi-device responsive design (Mobile 360-430px, Tablet 768px, Desktop 1280px+)
 * - Development-only demo sign-in (never in production builds; DOCS/PAGES.md §8)
 * - Secure credential authentication with real-time feedback
 */
export default function LoginPage() {
  const router = useRouter();
  const { login, loginAsDemoTraveler } = useAuth();
  
  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoSubmitting, setIsDemoSubmitting] = useState(false);

  // 1-Click Demo Traveler Login Handler
  const handleDemoExplorerLogin = async () => {
    setError(null);
    setIsDemoSubmitting(true);
    try {
      await loginAsDemoTraveler();
      router.push('/dashboard');
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to log in with demo account. Please try again.');
      }
    } finally {
      setIsDemoSubmitting(false);
    }
  };

  // Standard Credential Submission Handler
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
        setError('Invalid email or password. Please verify your credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    // The page is the main landmark (auth pages render without the app shell).
    <main id="main-content" className="min-h-screen bg-[#faf8f5] flex flex-col justify-between p-4 sm:p-6 lg:p-10 relative overflow-x-hidden">
      {/* Background Decorative Ambient Blobs */}
      <div className="absolute top-0 right-0 w-72 sm:w-[500px] h-72 sm:h-[500px] bg-sky-200/30 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 left-0 w-72 sm:w-[500px] h-72 sm:h-[500px] bg-amber-200/20 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Header: Back to SafarAI Button + Brand */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between z-10 mb-4">
        <Link
          href="/"
          className="btn-neo-press inline-flex items-center space-x-2 px-3.5 sm:px-4 py-2 rounded-2xl bg-white text-slate-900 border-2 border-slate-900 text-xs font-black shadow-neo-sm hover:bg-beige-50 transition min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>

        <Link href="/" className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center text-white border-2 border-slate-900 shadow-neo-sm">
            <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
          </div>
          <span className="text-lg font-black tracking-tight text-slate-900 font-display">
            Safar<span className="text-azure-600">AI</span>
          </span>
        </Link>
      </div>

      {/* Main Content Grid: Responsive Split on Desktop, Single Column on Mobile */}
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center my-auto py-2 sm:py-6 z-10">
        {/* Left Column: Visual Brand Showcase (Hidden on Mobile, Visible on Desktop/Tablet LG) */}
        <div className="hidden lg:block lg:col-span-5 space-y-6">
          <div className="relative rounded-3xl bg-white p-3 border-2 border-slate-900 shadow-neo-lg overflow-hidden">
            <div className="relative h-80 w-full rounded-2xl overflow-hidden bg-slate-900">
              <img
                src="https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=800&q=80"
                alt="Intelligent Travel Highway Corridor"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
              
              <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-900/10 text-slate-950 text-[10px] font-black shadow-xs flex items-center space-x-1.5">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>AI TRAVEL CO-PILOT</span>
              </div>

              <div className="absolute bottom-4 inset-x-4 text-white">
                <div className="text-base font-black font-display leading-tight">
                  Next-Gen Road Trip Intelligence
                </div>
                <p className="text-xs text-slate-300 mt-1 font-medium">
                  Physics range estimation, curated highway food, weather-adaptive multi-day itineraries, and safety radars.
                </p>
              </div>
            </div>

            {/* Metrics Strip */}
            <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-slate-100 text-center">
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">Dual Mode</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">EV + Scenic</div>
              </div>
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">Weather</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">When Available</div>
              </div>
              <div className="p-2 rounded-xl bg-beige-50 border border-beige-200">
                <div className="text-xs font-black text-slate-900">Chargers</div>
                <div className="text-[9px] text-slate-500 font-bold uppercase">Source-Labelled</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Consumer Traveler Authentication Card */}
        <div className="w-full lg:col-span-7 space-y-6">
          <div className="rounded-3xl bg-white/95 backdrop-blur-xl p-5 sm:p-8 border-2 border-slate-900 shadow-neo-lg space-y-5">
            {/* Header Title */}
            <div>
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[10px] font-black uppercase tracking-wider mb-2 border border-azure-200">
                <Compass className="w-3.5 h-3.5 text-azure-600" />
                <span>Traveler Portal & Co-Pilot</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Welcome Back, Explorer
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                Access your planned road-trips, custom itineraries, and active travel co-pilot.
              </p>
            </div>

            {/* Demo sign-in: development builds only, labelled as such (DOCS/PAGES.md §8) */}
            {DEMO_SIGN_IN_ENABLED && (
            <>
            <div data-testid="demo-sign-in" className="p-4 sm:p-5 rounded-2xl bg-slate-900 text-white border-2 border-slate-900 shadow-neo-sm relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 w-32 h-32 bg-azure-500/20 rounded-full blur-2xl pointer-events-none" />
              <div className="flex items-center justify-between mb-3 relative z-10">
                <span className="text-[10px] uppercase font-black tracking-wider text-slate-400 flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Demo Account • Development Only</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2 py-0.5 rounded-full">
                  Not in production
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
                <div className="space-y-0.5">
                  <div className="text-sm font-black text-slate-100 flex items-center space-x-2">
                    <span>Aarav Mehta (Demo Account)</span>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <p className="text-xs text-slate-400">
                    Signs in to the seeded development account. Its data is demo seed data, not real trips.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isDemoSubmitting || isSubmitting}
                  onClick={handleDemoExplorerLogin}
                  className="btn-neo-press shrink-0 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black border-2 border-emerald-400 hover:bg-emerald-400 flex items-center justify-center space-x-1.5 transition min-h-[44px]"
                >
                  <span>{isDemoSubmitting ? 'Entering SafarAI...' : '⚡ Explore as Demo Traveler'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center my-2">
              <div className="border-t-2 border-slate-200 w-full" />
              <span className="bg-white px-3 text-[10px] font-black uppercase tracking-wider text-slate-400 absolute">
                Or Sign In with Credentials
              </span>
            </div>
            </>
            )}

            {/* Standard Email & Password Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center space-x-2.5 text-xs font-bold text-rose-700">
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
                    placeholder="traveler@safarai.io"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                    Password
                  </label>
                  {/* No password-reset endpoint exists yet, so nothing is offered as a link. */}
                  <span className="text-[11px] font-semibold text-slate-500">Password reset not available yet</span>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-11 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700 p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitting || isDemoSubmitting}
                isLoading={isSubmitting}
                className="w-full"
              >
                <span>{isSubmitting ? 'Authenticating...' : 'Sign In to SafarAI'}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            {/* Footer Navigation */}
            <div className="pt-2 text-center text-xs font-bold text-slate-500">
              <span>New to SafarAI? </span>
              <Link href="/register" className="text-azure-600 hover:underline font-black">
                Create a Traveler Account
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Footer Note */}
      <div className="max-w-6xl w-full mx-auto text-center text-[11px] font-bold text-slate-400 z-10 mt-4">
        <span>© 2026 SafarAI Technologies. Intelligent Journey & Co-Pilot Platform.</span>
      </div>
    </main>
  );
}
