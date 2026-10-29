'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient, setAccessToken } from '@/lib/api-client';
import { UserDto } from '@safarai/types';
import { Zap, Lock, Mail, User, ArrowRight, AlertCircle, ArrowLeft, Eye, EyeOff, CheckCircle2, Compass, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * SafarAI Consumer Traveler Registration Portal
 * 
 * Features:
 * - Neo-Brutalist & Glassmorphic Split-Screen layout with warm beige canvas
 * - Mobile-first multi-device responsive layout (Mobile, Tablet, Desktop)
 * - Consumer Travel Style Preference (Electric Odyssey vs Scenic Explorer)
 * - Direct registration into unified TRAVELER persona
 */
export default function RegisterPage() {
  const router = useRouter();

  // Registration Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [travelMode, setTravelMode] = useState<'EV' | 'PETROL'>('EV');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Authentication Submission Handler
  // Enforces client-side pre-validation matching backend Zod schema constraints
  // (Min 8 chars, 1 uppercase letter, 1 numeric digit) so the backend's validation rules are checked before submit.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // 1. Client-Side Pre-Validation
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Name must be at least 2 characters long.');
      return;
    }

    if (!/[A-Z]/.test(password)) {
      setError('Password must contain at least one uppercase letter (A-Z).');
      return;
    }

    if (!/[0-9]/.test(password)) {
      setError('Password must contain at least one number (0-9).');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);

    try {
      // 2. Submit consumer registration to backend auth API
      const data = await apiClient<{ user: UserDto; accessToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmedName,
          email: email.trim().toLowerCase(),
          password,
          role: 'TRAVELER', // Fixed consumer role: no B2B operational role required
        }),
      });

      // 3. Store session access token and navigate to dashboard
      setAccessToken(data.accessToken);
      router.push('/dashboard');
    } catch (err: unknown) {
      // 4. Extract detailed validation breakdown if returned by server
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to create traveler account. Please verify your details.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const travelModeOptions = [
    {
      mode: 'EV' as const,
      title: '⚡ Electric Odyssey',
      desc: 'EV energy estimates, charger checks from labelled sources & battery health insights.',
      badge: 'EV Owner',
    },
    {
      mode: 'PETROL' as const,
      title: '🚗 Scenic Explorer',
      desc: 'Curated highway food, authentic stays, weather swaps & safety radar.',
      badge: 'Roadtripper',
    },
  ];

  return (
    <div className="min-h-screen bg-[#faf8f5] flex flex-col justify-between p-4 sm:p-6 lg:p-10 relative overflow-x-hidden">
      {/* Background Decorative Ambient Blobs */}
      <div className="absolute top-0 right-0 w-72 sm:w-[500px] h-72 sm:h-[500px] bg-emerald-200/25 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-0 left-0 w-72 sm:w-[500px] h-72 sm:h-[500px] bg-azure-200/25 rounded-full blur-3xl pointer-events-none -z-10" />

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

      {/* Main Dual-Column Content Grid */}
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center my-auto py-2 sm:py-6 z-10">
        {/* Left Column: Benefits Showcase (Hidden on Mobile, Visible on Desktop/Tablet LG) */}
        <div className="hidden lg:block lg:col-span-5 space-y-6">
          <div className="rounded-3xl bg-white p-6 border-2 border-slate-900 shadow-neo-lg space-y-5">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Smart Consumer Onboarding</span>
            </div>

            <h2 className="text-2xl font-black text-slate-900 font-display leading-snug">
              Plan Road Trips with Clear, Labelled Information
            </h2>

            <div className="space-y-4 pt-2">
              <div className="flex items-start space-x-3">
                <div className="p-1.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">Dual-Mode Journey Planner</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Whether you drive a high-tech EV or a classic petrol vehicle, enjoy custom-tailored routes.
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-1.5 rounded-full bg-azure-100 text-azure-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">Weather-Aware Itineraries</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    When a weather forecast is available, itineraries can suggest indoor alternatives for rainy days.
                  </div>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <div className="p-1.5 rounded-full bg-amber-100 text-amber-800 shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900">Safety Information</div>
                  <div className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Safety notes appear only from a configured source, and national emergency numbers are always shown.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Registration Form */}
        <div className="w-full lg:col-span-7 space-y-6">
          <div className="rounded-3xl bg-white/95 backdrop-blur-xl p-5 sm:p-8 border-2 border-slate-900 shadow-neo-lg space-y-5">
            <div>
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider mb-2 border border-emerald-200">
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>Traveler Registration</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
                Create Your Account
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                Start planning seamless EV and scenic road trips in seconds.
              </p>
            </div>

            {error && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center space-x-2.5 text-xs font-bold text-rose-700 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Travel Style Preference Selector */}
            <div>
              <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2">
                Select Your Primary Travel Style
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {travelModeOptions.map((opt) => (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setTravelMode(opt.mode)}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all min-h-[72px] ${
                      travelMode === opt.mode
                        ? 'border-slate-900 bg-slate-900 text-white shadow-neo-sm -translate-y-0.5'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-beige-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-xs font-black">{opt.title}</div>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                        travelMode === opt.mode ? 'bg-slate-800 text-emerald-400' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {opt.badge}
                      </span>
                    </div>
                    <div className={`text-[11px] leading-snug ${travelMode === opt.mode ? 'text-slate-300' : 'text-slate-500'}`}>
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
                    placeholder="Aarav Mehta"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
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
                    placeholder="aarav@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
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
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters with 1 number"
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
                variant="neo-emerald"
                disabled={isSubmitting}
                className="w-full py-6 text-sm font-black flex items-center justify-center space-x-2 min-h-[52px]"
              >
                <span>{isSubmitting ? 'Creating Traveler Profile...' : 'Complete Registration'}</span>
                <ArrowRight className="w-4 h-4 text-slate-950" />
              </Button>
            </form>

            <div className="pt-2 text-center text-xs font-bold text-slate-600">
              Already an Explorer?{' '}
              <Link href="/login" className="text-azure-600 hover:text-azure-800 font-black underline underline-offset-2">
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-[11px] font-bold text-slate-400 pt-4 border-t border-slate-200/80 z-10 mt-4">
        <span>© {new Date().getFullYear()} SafarAI Technologies Inc. All rights reserved.</span>
        <div className="flex items-center space-x-4">
          <Link href="/" className="hover:text-slate-700">Terms of Service</Link>
          <Link href="/" className="hover:text-slate-700">Privacy Policy</Link>
        </div>
      </div>
    </div>
  );
}
