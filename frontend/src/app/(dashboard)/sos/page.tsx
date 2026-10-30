'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LifeBuoy,
  PhoneCall,
  MapPin,
  BatteryWarning,
  AlertTriangle,
  Zap,
  Wrench,
  ShieldCheck,
  Car,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SosIssueType, SosIncidentResponse, EmergencyHelplineEntry } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import {
  NATIONAL_HELPLINES_FALLBACK,
  SOS_CONTACTS_NOT_CONFIGURED,
  SOS_DISPATCH_NOT_CONNECTED,
  SOS_FIX_UPDATE_HINT,
  SOS_LOCATION_REQUIRED,
  SOS_LOCATION_SENT_NOTE,
  type DeviceLocationFix,
  describeLocationFix,
  describeRecordedIncident,
  describeRecordedLocation,
  describeSosRecordFailure,
  deviceFixFromPosition,
} from '@/lib/emergency';

/**
 * Emergency help and SOS alert recording (R0 containment).
 *
 * No emergency dispatch provider is integrated, so this page offers what is real: national helplines to
 * call directly, the device location when the traveler shares it, and recording an SOS alert whose
 * dispatch state is reported as NOT_CONNECTED. It never shows a dispatch, responder, rescue vehicle, ETA
 * or response guarantee (DOCS/PAGES.md §6.6).
 */
export default function SosPage() {
  // Selected Issue & Alert Form State
  const [selectedIssue, setSelectedIssue] = useState<SosIssueType>('BATTERY_DEPLETED');
  // A real device fix only; null until the device provides one. No default or trip-origin coordinates.
  // The fix keeps its accuracy and time so its age can be shown; only the coordinates are sent.
  const [locationFix, setLocationFix] = useState<DeviceLocationFix | null>(null);
  // Clock for the fix age, refreshed while the page is open.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [vehicleModel, setVehicleModel] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestDeviceLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Location is not available in this browser.');
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = deviceFixFromPosition(pos);
        if (fix) {
          setLocationFix(fix);
          setNowMs(Date.now());
        } else {
          setLocationError('The device reported an invalid location.');
        }
        setIsLocating(false);
      },
      (err) => {
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Allow it in your browser settings and try again, or call a helpline.'
            : 'The device could not determine its location. Try again, or call a helpline.'
        );
        setIsLocating(false);
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  const fixDescription = describeLocationFix(locationFix, nowMs);

  // No request on open: the browser prompt appears only after the traveler taps "Share my location"
  // (DEC-057 slice 1). Helplines stay callable without it.

  // Helplines from the backend; the same national numbers are shown if it is unreachable.
  const [helplines, setHelplines] = useState<EmergencyHelplineEntry[]>(NATIONAL_HELPLINES_FALLBACK);

  // The recorded incident exactly as the backend returned it, or the reason recording failed.
  const [recordedIncident, setRecordedIncident] = useState<SosIncidentResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNeedsSignIn, setSubmitNeedsSignIn] = useState(false);

  useEffect(() => {
    apiClient<EmergencyHelplineEntry[]>('/sos/helplines')
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) {
          setHelplines(res);
        }
      })
      .catch(() => {
        // Keep the national numbers already shown.
      });
  }, []);

  // Record the SOS alert. Nothing is dispatched; the response states the dispatch state.
  const handleRecordSos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitNeedsSignIn(false);
    if (!locationFix) {
      setSubmitError(SOS_LOCATION_REQUIRED);
      return;
    }
    setIsSubmitting(true);

    try {
      const incident = await apiClient<SosIncidentResponse>('/sos', {
        method: 'POST',
        body: JSON.stringify({
          latitude: locationFix.latitude,
          longitude: locationFix.longitude,
          vehicleMode: 'EV',
          notes: [vehicleModel, driverPhone, notes, `Issue: ${selectedIssue}`].filter(Boolean).join(' | ').slice(0, 500),
        }),
      });
      setRecordedIncident(incident);
    } catch (err) {
      // No incident ID or lifecycle is invented when recording fails. A guest is offered sign-in (R1-F).
      const failure = describeSosRecordFailure(err);
      setRecordedIncident(null);
      setSubmitError(failure.message);
      setSubmitNeedsSignIn(failure.needsSignIn);
    } finally {
      setIsSubmitting(false);
    }
  };

  const issueCards: {
    type: SosIssueType;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    color: string;
  }[] = [
    {
      type: 'BATTERY_DEPLETED',
      title: 'Battery Depleted',
      subtitle: 'The vehicle has stopped because the battery is empty.',
      icon: <BatteryWarning className="w-6 h-6 text-rose-600" />,
      color: 'border-rose-500 bg-rose-50/50',
    },
    {
      type: 'CHARGER_UNREACHABLE',
      title: 'Charger Blocked / Dead',
      subtitle: 'The charger is out of order or access to it is blocked.',
      icon: <Zap className="w-6 h-6 text-amber-600" />,
      color: 'border-amber-500 bg-amber-50/50',
    },
    {
      type: 'BREAKDOWN',
      title: 'Mechanical / Tire / Inverter',
      subtitle: 'Flat tire, high-voltage inverter fault, cooling fault, or steering failure.',
      icon: <Wrench className="w-6 h-6 text-blue-600" />,
      color: 'border-blue-500 bg-blue-50/50',
    },
    {
      type: 'OTHER',
      title: 'Other Emergency',
      subtitle: 'Any other situation where you need help.',
      icon: <LifeBuoy className="w-6 h-6 text-emerald-600" />,
      color: 'border-emerald-500 bg-emerald-50/50',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8 pb-12">
      {/* Header: what this page can and cannot do */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 text-white p-6 sm:p-8 border-2 border-slate-900 shadow-neo-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-rose-600/90 text-white text-xs font-black uppercase tracking-wider shadow-sm">
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>Emergency help</span>
              </div>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white font-display">
              Emergency Numbers & SOS Alert
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl font-medium" data-testid="sos-dispatch-not-connected">
              {SOS_DISPATCH_NOT_CONNECTED}
            </p>
          </div>

          {/* National emergency number */}
          <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <a
              href="tel:112"
              className="btn-neo-press inline-flex items-center justify-center space-x-2.5 px-6 py-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-slate-950 text-sm font-black border-2 border-slate-900 shadow-neo transition-all"
            >
              <PhoneCall className="w-5 h-5" />
              <span>Call 112</span>
            </a>
          </div>
        </div>
      </div>

      {/* National Helplines */}
      <div className="rounded-3xl bg-white p-6 border-2 border-slate-900 shadow-neo-lg space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-rose-700">
            <PhoneCall className="w-4 h-4" />
            <span>National emergency numbers (India)</span>
          </div>
          <span className="text-[11px] font-bold text-slate-500">Tap to call</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {helplines.map((h) => {
            const colorMap: Record<string, { bg: string; hoverBg: string; border: string; hoverBorder: string; text: string }> = {
              POLICE:   { bg: 'bg-rose-50',   hoverBg: 'hover:bg-rose-100',   border: 'border-rose-200',   hoverBorder: 'hover:border-rose-400',   text: 'text-rose-600'   },
              HIGHWAY:  { bg: 'bg-amber-50',  hoverBg: 'hover:bg-amber-100',  border: 'border-amber-200',  hoverBorder: 'hover:border-amber-400',  text: 'text-amber-600'  },
              AMBULANCE:{ bg: 'bg-emerald-50',hoverBg: 'hover:bg-emerald-100',border: 'border-emerald-200',hoverBorder: 'hover:border-emerald-400',text: 'text-emerald-600'},
              WOMEN:    { bg: 'bg-purple-50', hoverBg: 'hover:bg-purple-100', border: 'border-purple-200', hoverBorder: 'hover:border-purple-400', text: 'text-purple-600'  },
            };
            const c = colorMap[h.iconType] ?? colorMap.POLICE;
            return (
              <a
                key={h.number}
                href={`tel:${h.number}`}
                className={`p-3.5 rounded-2xl ${c.bg} ${c.hoverBg} border-2 ${c.border} ${c.hoverBorder} transition-all flex flex-col items-center text-center group`}
              >
                <span className={`text-2xl font-black ${c.text} font-display group-hover:scale-110 transition-transform`}>{h.number}</span>
                <span className="text-xs font-black text-slate-900 mt-0.5">{h.name}</span>
                <span className="text-[10px] text-slate-500 font-medium">{h.description}</span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Recorded alert: exactly what the backend returned, including its dispatch state */}
      {recordedIncident && (
        <div
          className="rounded-3xl bg-white p-6 sm:p-8 border-2 border-amber-500 shadow-neo-lg space-y-2"
          role="status"
          data-testid="sos-recorded-incident"
        >
          <h2 className="text-lg font-black text-slate-900 font-display">
            {describeRecordedIncident(recordedIncident).title}
          </h2>
          <p className="text-sm font-bold text-amber-900">{describeRecordedIncident(recordedIncident).body}</p>
          <p className="text-[11px] text-slate-500 font-semibold">
            Status: {recordedIncident.status} • Dispatch: {recordedIncident.dispatch.state}
          </p>
          <p className="text-[11px] text-slate-500 font-semibold" data-testid="sos-recorded-location">
            {describeRecordedLocation(recordedIncident)}
          </p>
        </div>
      )}

      {submitError && (
        <div className="rounded-3xl bg-rose-50 p-6 border-2 border-rose-500 text-sm font-bold text-rose-900" role="alert" data-testid="sos-record-failed">
          {submitError}
          {submitNeedsSignIn && (
            <Link href="/login" className="mt-3 block underline text-rose-700" data-testid="sos-sign-in">
              Sign in to record SOS alerts
            </Link>
          )}
        </div>
      )}

      {/* SOS ALERT FORM & SAFETY NOTES GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form: Select Issue & Submit Request */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-3xl bg-white p-6 sm:p-8 border-2 border-slate-900 shadow-neo-lg space-y-6">
            <div>
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-800 text-[11px] font-black uppercase tracking-wider mb-2 border border-rose-200">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>Step 1: Select Emergency Category</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 font-display">
                What Assistance Do You Require?
              </h2>
            </div>

            {/* 4 Interactive Issue Category Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {issueCards.map((card) => {
                const isSelected = selectedIssue === card.type;

                return (
                  <button
                    key={card.type}
                    type="button"
                    onClick={() => setSelectedIssue(card.type)}
                    className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-neo-sm -translate-y-0.5'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-beige-50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className={`p-2 rounded-xl border ${isSelected ? 'bg-white/20 border-white/30 text-white' : 'bg-slate-50 border-slate-200'}`}>
                          {card.icon}
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black uppercase">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className={`text-xs sm:text-sm font-black leading-snug ${isSelected ? 'text-white' : 'text-slate-900'}`}>
                        {card.title}
                      </div>
                      <p className={`text-[11px] mt-1.5 leading-relaxed font-medium ${isSelected ? 'text-slate-300' : 'text-slate-600'}`}>
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Form Fields: Location, Vehicle, Phone, Notes */}
            <form onSubmit={handleRecordSos} className="space-y-4 pt-2 border-t border-slate-100">
              {/* Device location: shown only from a real fix */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                    Your Location
                  </span>
                  <button
                    type="button"
                    onClick={requestDeviceLocation}
                    disabled={isLocating}
                    data-testid="sos-share-location"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-azure-700 hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{isLocating ? 'Getting location…' : locationFix ? 'Update location' : 'Share my location'}</span>
                  </button>
                </div>
                <div
                  className="flex items-center gap-2 px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900"
                  data-testid={locationFix ? 'sos-location-known' : 'sos-location-unknown'}
                >
                  <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                  {locationFix ? (
                    <span>
                      {locationFix.latitude.toFixed(5)}°, {locationFix.longitude.toFixed(5)}° (device location)
                      <span className="block text-[11px] font-semibold text-slate-500" data-testid="sos-location-detail">
                        {fixDescription.detail}
                      </span>
                    </span>
                  ) : (
                    <span role={locationError ? 'alert' : undefined}>
                      {locationError ??
                        (isLocating
                          ? 'Getting your location…'
                          : 'Location not shared yet. Tap "Share my location" so the alert can include where you are. You can call a helpline without it.')}
                    </span>
                  )}
                </div>
                {locationFix && fixDescription.warning && (
                  <p className="mt-1.5 text-[11px] font-bold text-amber-800" role="status" data-testid="sos-location-warning">
                    {fixDescription.warning}
                    {fixDescription.state === 'STALE' && ` ${SOS_FIX_UPDATE_HINT}`}
                  </p>
                )}
                {locationFix && (
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">{SOS_LOCATION_SENT_NOTE}</p>
                )}
              </div>

              {/* Grid: Vehicle & Contact Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                    Vehicle Model
                  </label>
                  <div className="relative">
                    <Car className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={vehicleModel}
                      placeholder="e.g. make, model, registration"
                      onChange={(e) => setVehicleModel(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                    Contact Phone Number
                  </label>
                  <div className="relative">
                    <PhoneCall className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="tel"
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Incident Notes */}
              <div>
                <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-1.5">
                  Emergency Notes / Visible Landmarks
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe your situation, visible mile markers, or special vehicle requirements..."
                  className="w-full px-4 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              {/* Record Alert Button: records only; nothing is dispatched */}
              <Button
                type="submit"
                disabled={isSubmitting || !locationFix}
                className="w-full py-6 text-sm font-black bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white border-2 border-slate-900 shadow-neo flex items-center justify-center space-x-2 group"
              >
                <LifeBuoy className="w-5 h-5 text-white" />
                <span>{isSubmitting ? 'Recording SOS alert...' : 'Record SOS alert'}</span>
                <Send className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Button>
              <p className="text-[11px] text-slate-500 font-semibold">
                Recording an alert does not contact emergency services. Call a helpline above for help.
              </p>
            </form>
          </div>
        </div>

        {/* Right Column: EV Safety Protocols & Emergency Contacts */}
        <div className="lg:col-span-5 space-y-6">
          {/* Critical EV Roadside Safety Protocol Card */}
          <div className="rounded-3xl bg-white p-6 border-2 border-slate-900 shadow-neo-lg space-y-4">
            <div className="flex items-center space-x-2 text-rose-700 font-black text-xs uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>Crucial EV Roadside Safety Protocols</span>
            </div>

            <h3 className="text-lg font-black text-slate-900 font-display">
              High-Voltage Pack Safety Checklist
            </h3>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 rounded-xl bg-beige-50 border border-slate-200 flex items-start space-x-2.5 font-bold">
                <span className="text-amber-600 shrink-0">⚠️</span>
                <span><strong>Shift to Neutral (N) / Tow Mode:</strong> Never flat-tow with drive wheels on the ground. Permanent magnet motor rotation can damage inverters.</span>
              </div>

              <div className="p-3 rounded-xl bg-beige-50 border border-slate-200 flex items-start space-x-2.5 font-bold">
                <span className="text-rose-600 shrink-0">🚫</span>
                <span><strong>Do Not Jump High-Voltage Pack:</strong> Only low-voltage 12V auxiliary batteries can be boosted.</span>
              </div>

              <div className="p-3 rounded-xl bg-beige-50 border border-slate-200 flex items-start space-x-2.5 font-bold">
                <span className="text-emerald-600 shrink-0">💡</span>
                <span><strong>Turn Off High-Drain AC:</strong> If SOC is below 5%, switch off AC compressor and headlights when safely parked on the shoulder.</span>
              </div>
            </div>
          </div>

          {/* Emergency contacts: no storage exists yet */}
          <div className="rounded-3xl bg-white p-6 border-2 border-slate-900 shadow-neo-lg space-y-3">
            <div className="flex items-center space-x-2 text-slate-700 font-black text-xs uppercase tracking-wider">
              <Users className="w-4 h-4" />
              <span>Emergency Contacts</span>
            </div>
            <p className="text-sm font-bold text-slate-700" data-testid="sos-contacts-not-configured">
              {SOS_CONTACTS_NOT_CONFIGURED}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
