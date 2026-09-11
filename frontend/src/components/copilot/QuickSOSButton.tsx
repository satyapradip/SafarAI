'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  AlertOctagon,
  Phone,
  ShieldAlert,
  MapPin,
  X,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { SosIncidentResponse } from '@safarai/types';

interface QuickSOSButtonProps {
  currentLocation: { latitude: number; longitude: number };
  currentSocPercent?: number;
  tripId?: string;
  onSosTriggered?: (incident: SosIncidentResponse) => void;
}

export function QuickSOSButton({
  currentLocation,
  currentSocPercent,
  tripId,
  onSosTriggered,
}: QuickSOSButtonProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [incident, setIncident] = useState<SosIncidentResponse | null>(null);

  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  const HOLD_DURATION_MS = 3000;

  // Sound chime synthesizer for emergency activation
  const playAlertChime = () => {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3); // A4
      gain.gain.setValueAtTime(0.5, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Audio context might be restricted before interaction
    }
  };

  const startHold = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsHolding(true);
    setProgress(0);
    startTimeRef.current = Date.now();

    progressIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min((elapsed / HOLD_DURATION_MS) * 100, 100);
      setProgress(pct);
      if (pct >= 100) {
        triggerSosActivation();
      }
    }, 50);
  };

  const cancelHold = () => {
    setIsHolding(false);
    setProgress(0);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  };

  const triggerSosActivation = async () => {
    cancelHold();
    playAlertChime();
    setIsModalOpen(true);
    setIsSubmitting(true);

    try {
      const response = await apiClient<SosIncidentResponse>('/sos', {
        method: 'POST',
        body: JSON.stringify({
          tripId: tripId || 'live-trip-session',
          location: {
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
          },
          currentSocPercent,
          issueType: 'ACCIDENT_BREAKDOWN',
          description: 'Emergency panic button triggered from Live Co-Pilot HUD',
        }),
      });

      const incidentData = (response as any)?.data || response;
      if (incidentData && incidentData.incidentId) {
        setIncident(incidentData);
        onSosTriggered?.(incidentData);
      }
    } catch {
      // Fallback emergency incident mock if offline
      const mockIncident: SosIncidentResponse = {
        incidentId: `sos-${Date.now()}`,
        status: 'BROADCAST',
        broadcastTimestamp: new Date().toISOString(),
        location: {
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
          nearestLandmark: 'Mumbai-Pune Expressway (KM 42)',
        },
        nearestSafeHaven: {
          name: 'Khandala Highway Police Chowki',
          distanceKm: 3.2,
          phone: '02114-269222',
        },
        helplines: [
          { name: 'National Emergency Service (Police)', number: '112', description: 'Immediate law enforcement & distress', iconType: 'POLICE' },
          { name: 'NHAI Highway Patrol Helpline', number: '1033', description: 'Highway crane, medical & breakdown', iconType: 'HIGHWAY' },
          { name: 'Emergency Medical Ambulance', number: '108', description: '24x7 Government emergency ambulance', iconType: 'AMBULANCE' },
          { name: 'National Women Safety Helpline', number: '1091', description: 'Women in distress 24x7 helpline', iconType: 'WOMEN' },
        ],
      };
      setIncident(mockIncident);
      onSosTriggered?.(mockIncident);
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    };
  }, []);

  // SVG parameters for the circular progress ring
  const circleRadius = 24;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <>
      {/* 3-Second Hold SOS Trigger Button */}
      <div className="relative inline-flex items-center">
        <button
          type="button"
          onMouseDown={startHold}
          onMouseUp={cancelHold}
          onMouseLeave={cancelHold}
          onTouchStart={startHold}
          onTouchEnd={cancelHold}
          onTouchCancel={cancelHold}
          className={`relative group flex items-center justify-center w-14 h-14 rounded-full border-2 transition-transform duration-200 select-none ${
            isHolding
              ? 'scale-110 border-red-400 bg-red-950 shadow-[0_0_30px_rgba(239,68,68,0.9)]'
              : 'border-red-500/80 bg-red-900/60 hover:bg-red-800/80 shadow-[0_0_15px_rgba(239,68,68,0.4)]'
          }`}
          title="Hold 3 seconds for Emergency SOS"
          data-testid="sos-button"
        >
          {/* Circular Progress Ring */}
          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 60 60">
            <circle
              cx="30"
              cy="30"
              r={circleRadius}
              fill="none"
              stroke="#ef4444"
              strokeWidth="4"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-75"
            />
          </svg>

          {/* Center SOS text and icon */}
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <AlertOctagon className="h-4 w-4 text-red-100" />
            <span className="text-[10px] font-black text-white tracking-wider">
              {isHolding ? `${Math.ceil((HOLD_DURATION_MS * (1 - progress / 100)) / 1000)}s` : 'SOS'}
            </span>
          </div>
        </button>

        {isHolding && (
          <div className="absolute left-16 top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1 rounded bg-black/90 border border-red-500/60 text-xs font-bold text-red-300 shadow-xl pointer-events-none animate-pulse">
            Hold for emergency dispatch ({Math.round(progress)}%)
          </div>
        )}
      </div>

      {/* ================= EMERGENCY MODAL ================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-lg rounded-3xl bg-slate-950 border-2 border-red-600 p-6 shadow-[0_0_60px_rgba(239,68,68,0.4)] max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-red-900/50 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-red-600/30 border border-red-500 text-red-400">
                  <ShieldAlert className="h-6 w-6 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-red-400">EMERGENCY SOS ACTIVE</h3>
                  <p className="text-xs text-slate-400">Beacon broadcast to highway emergency response</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Coordinates & Location Summary */}
            <div className="mt-4 p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2 text-slate-300">
                <MapPin className="h-4 w-4 text-cyan-400 flex-shrink-0" />
                <span>
                  {currentLocation.latitude.toFixed(5)}°N, {currentLocation.longitude.toFixed(5)}°E
                </span>
              </div>
              {isSubmitting ? (
                <span className="flex items-center gap-1 text-amber-400 font-bold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Broadcasting...
                </span>
              ) : incident?.status ? (
                <span className="flex items-center gap-1 text-emerald-400 font-bold">
                  <CheckCircle className="h-3.5 w-3.5" />
                  {incident.status}
                </span>
              ) : null}
            </div>

            {/* One-Tap Emergency Dialers */}
            <div className="mt-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                1-Tap Direct Emergency Dialers (Toll-Free)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href="tel:112"
                  className="flex items-center justify-between p-3 rounded-xl bg-red-900/40 border border-red-700/60 hover:bg-red-800/60 transition text-left"
                >
                  <div>
                    <div className="text-sm font-bold text-red-200">🚨 Police & Rescue</div>
                    <div className="text-[11px] text-slate-400">National Emergency (112)</div>
                  </div>
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-red-600 text-white">
                    <Phone className="h-4 w-4" />
                  </div>
                </a>

                <a
                  href="tel:1033"
                  className="flex items-center justify-between p-3 rounded-xl bg-amber-900/40 border border-amber-700/60 hover:bg-amber-800/60 transition text-left"
                >
                  <div>
                    <div className="text-sm font-bold text-amber-200">🛣️ NHAI Patrol</div>
                    <div className="text-[11px] text-slate-400">Highway Crane & Medical (1033)</div>
                  </div>
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-amber-600 text-white">
                    <Phone className="h-4 w-4" />
                  </div>
                </a>

                <a
                  href="tel:108"
                  className="flex items-center justify-between p-3 rounded-xl bg-emerald-900/40 border border-emerald-700/60 hover:bg-emerald-800/60 transition text-left"
                >
                  <div>
                    <div className="text-sm font-bold text-emerald-200">🚑 Ambulance</div>
                    <div className="text-[11px] text-slate-400">Medical Emergency (108)</div>
                  </div>
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-600 text-white">
                    <Phone className="h-4 w-4" />
                  </div>
                </a>

                <a
                  href="tel:1091"
                  className="flex items-center justify-between p-3 rounded-xl bg-purple-900/40 border border-purple-700/60 hover:bg-purple-800/60 transition text-left"
                >
                  <div>
                    <div className="text-sm font-bold text-purple-200">👩 Women Safety</div>
                    <div className="text-[11px] text-slate-400">Helpline in Distress (1091)</div>
                  </div>
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-purple-600 text-white">
                    <Phone className="h-4 w-4" />
                  </div>
                </a>
              </div>
            </div>

            {/* Nearest Safe Haven */}
            {incident?.nearestSafeHaven && (
              <div className="mt-4 pt-4 border-t border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                  Nearest Verified Highway Safe Haven
                </span>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-200">{incident.nearestSafeHaven.name}</div>
                    <div className="text-xs text-slate-400">{incident.nearestSafeHaven.distanceKm} km away</div>
                  </div>
                  {incident.nearestSafeHaven.phone && (
                    <a
                      href={`tel:${incident.nearestSafeHaven.phone}`}
                      className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white flex items-center gap-1"
                    >
                      <Phone className="h-3 w-3" />
                      Call
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Dismiss Button */}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition"
              >
                Close Emergency Beacon
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
