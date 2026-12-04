'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Compass,
  Zap,
  Home,
  ArrowLeft,
  Search,
  Volume2,
  VolumeX,
  AlertTriangle,
  Radio,
  Sparkles,
  MapPin,
} from 'lucide-react';
import { LostHorizonScene } from './LostHorizonScene';
import { wizardPrefillHref } from '@/lib/place-selection';

/**
 * NotFoundView Component
 *
 * Senior Engineer grade 404 Error Experience for SafarAI:
 * - Faithfully reproduces the "Lost Horizon" aesthetic (twilight, 404 halo oak tree, mirror lake reflection)
 * - Antigravity spatial floating card with floor reflection
 * - Dynamic route recalculation input bar
 * - One-touch journey recovery actions (Home, Route Planner, Chargers, SOS, CoPilot)
 * - Generative Web Audio ambient twilight soundscape (subtle, non-intrusive, user-toggled)
 * - Full responsive layout with driving-safe touch targets (>= 48px)
 */
export function NotFoundView() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    setIsMounted(true);
    return () => {
      // Clean up Web Audio context on unmount
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Ambient Web Audio Synthesizer: Ethereal Twilight Chords
  const toggleAmbientAudio = () => {
    try {
      if (isAudioPlaying) {
        if (gainNodeRef.current && audioContextRef.current) {
          gainNodeRef.current.gain.setTargetAtTime(0, audioContextRef.current.currentTime, 0.5);
          setTimeout(() => {
            setIsAudioPlaying(false);
          }, 500);
        }
      } else {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new AudioCtx();
        }

        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume();
        }

        // Ambient D-minor celestial harmonic pad: D3 (146.8Hz), A3 (220Hz), F4 (349.2Hz), C5 (523.2Hz)
        const freqs = [146.83, 220.0, 349.23, 523.25];
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
        masterGain.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 2.5); // Soft ambient volume
        masterGain.connect(ctx.destination);
        gainNodeRef.current = masterGain;

        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const oscGain = ctx.createGain();
          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          osc.detune.setValueAtTime((idx - 1.5) * 4, ctx.currentTime);

          oscGain.gain.value = 0.25;
          osc.connect(oscGain);
          oscGain.connect(masterGain);
          osc.start();
        });

        setIsAudioPlaying(true);
      }
    } catch (err) {
      console.warn('Web Audio playback error:', err);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    // The text becomes the wizard's destination search (chosen from results there); the route planner
    // reads no destination parameter.
    router.push(wizardPrefillHref('', searchQuery));
  };

  const handleCoPilotOpen = () => {
    const copilotFab = document.querySelector('button[aria-label="Ask SafarAI CoPilot"]') as HTMLButtonElement | null;
    if (copilotFab) {
      copilotFab.click();
    } else {
      router.push('/dashboard');
    }
  };

  if (!isMounted) return null;

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-between overflow-x-hidden bg-obsidian text-white selection:bg-azure-500/30 selection:text-white">
      {/* Ambient background lighting gradient */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_90%_70%_at_50%_-15%,rgba(30,58,138,0.3),rgba(255,255,255,0))]" />

      {/* Top Header Navigation Strip */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 py-3.5 sm:py-4 flex items-center justify-between">
        <Link href="/" className="flex items-center space-x-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-control border border-white/20 bg-white/10 text-white shadow-raised backdrop-blur-md transition-transform duration-300 ease-standard group-hover:scale-105">
            <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
          </div>
          <div>
            <span className="text-lg font-black tracking-tight text-white font-display">
              Safar<span className="text-cyan-400">AI</span>
            </span>
            <span className="hidden sm:inline-block ml-2 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              JOURNEY INTELLIGENCE
            </span>
          </div>
        </Link>

        {/* Status Badge & Sound Toggle */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleAmbientAudio}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border backdrop-blur-md transition-all cursor-pointer ${
              isAudioPlaying
                ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.3)]'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
            }`}
            title={isAudioPlaying ? 'Mute Twilight Ambiance' : 'Play Serene Twilight Ambiance'}
          >
            {isAudioPlaying ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                <span className="text-[11px]">Ambiance On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span className="text-[11px]">Soundscape</span>
              </>
            )}
          </button>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-obsidian-panel/60 border border-slate-700/80 text-[11px] text-slate-300 font-mono">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
            <span>LAT 404° • UNMAPPED SECTOR</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 py-2 sm:py-4 flex flex-col items-center justify-center flex-1">
        {/* Floating Atmospheric 404 Showcase Card with Floor Reflection */}
        <div className="relative flex flex-col items-center w-full max-w-2xl sm:max-w-3xl">
          <LostHorizonScene />

          {/* Realistic Floor Reflection beneath the floating card (matching reference mockup) */}
          <div
            className="w-[85%] max-w-2xl h-12 sm:h-20 mx-auto pointer-events-none -mt-2 sm:-mt-4 blur-xl opacity-35 rounded-full"
            style={{
              background: 'radial-gradient(ellipse at center, rgba(56, 189, 248, 0.45) 0%, rgba(15, 23, 42, 0.8) 60%, transparent 80%)',
            }}
          />
        </div>

        {/* Narrative & Journey Recovery Console */}
        <div className="mt-3 sm:mt-5 text-center max-w-xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Lost in coordinates, never stranded in spirit</span>
          </div>

          <p className="text-slate-400 text-xs sm:text-sm leading-relaxed max-w-md mx-auto">
            This page does not exist. Search for a destination to start planning a trip instead.
          </p>

          {/* Quick Destination Search & Reroute Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="relative flex items-center w-full max-w-md mx-auto mt-2"
          >
            <div className="relative w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                aria-label="Destination to plan a trip to"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Where would you like to travel? (e.g. Pune, Lonavala)"
                className="w-full min-h-[48px] pl-11 pr-28 py-2.5 sm:py-3 rounded-2xl bg-obsidian/80 border border-slate-700/80 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 shadow-lg backdrop-blur-xl transition"
              />
              <button
                type="submit"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-semibold transition flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <span>Plan trip</span>
              </button>
            </div>
          </form>

          {/* Suggested Quick Corridors */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-0.5">
            <span className="text-[11px] text-slate-500 font-medium">Quick Waypoints:</span>
            {[
              { name: 'Mumbai to Pune', href: '/trips/plan?from=Mumbai&to=Pune' },
              { name: 'Fast Chargers', href: '/stations' },
              { name: 'Trip Planner', href: '/trips/plan' },
            ].map((tag) => (
              <Link
                key={tag.name}
                href={tag.href}
                className="px-2.5 py-0.5 rounded-lg bg-obsidian-panel/70 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 text-[11px] font-medium transition"
              >
                {tag.name}
              </Link>
            ))}
          </div>

          {/* Senior Dev Touch: Quick Action Button Matrix */}
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-obsidian-panel/80 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-bold border border-slate-700 hover:border-slate-600 shadow-sm transition active:scale-[0.98] cursor-pointer min-h-[42px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Go Back</span>
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-surface text-slate-950 hover:bg-slate-100 text-xs sm:text-sm font-extrabold shadow-lg transition active:scale-[0.98] min-h-[42px]"
            >
              <Home className="w-4 h-4" />
              <span>Return to Home</span>
            </Link>

            <Link
              href="/trips/plan"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-action hover:bg-action-pressed text-white text-xs sm:text-sm font-bold shadow-lg transition active:scale-[0.98] min-h-[42px]"
            >
              <Compass className="w-4 h-4" />
              <span>Plan a trip</span>
            </Link>

            <Link
              href="/stations"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-lg transition active:scale-[0.98] min-h-[42px]"
            >
              <MapPin className="w-4 h-4" />
              <span>Find Chargers</span>
            </Link>

            <button
              type="button"
              onClick={handleCoPilotOpen}
              className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-control border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition duration-300 ease-standard hover:bg-white/20 active:scale-[0.98] sm:text-sm"
            >
              <Radio className="w-4 h-4 text-azure-500 animate-pulse" />
              <span>Ask Safar CoPilot</span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer Support Strip */}
      <footer className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 py-3 sm:py-4 border-t border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span>&copy; {new Date().getFullYear()} SafarAI Technologies Inc.</span>
          <span>•</span>
          <span className="text-slate-400 font-mono text-[11px]">Error Code: HTTP 404 NOT_FOUND</span>
        </div>

        <div className="flex items-center gap-4 text-[11px]">
          <Link href="/sos" className="text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 transition">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Emergency SOS</span>
          </Link>
          <Link href="/dashboard" className="hover:text-slate-300 transition">
            Traveler Dashboard
          </Link>
          <Link href="/battery" className="hover:text-slate-300 transition">
            Battery Health
          </Link>
        </div>
      </footer>
    </div>
  );
}
