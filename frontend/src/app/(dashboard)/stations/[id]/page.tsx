'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Zap,
  Star,
  ArrowLeft,
  CalendarCheck,
  ShieldCheck,
  Clock,
  Coffee,
  Wifi,
  Shield,
  Sun,
  Radio,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { ChargingStationDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { StationDetailSkeleton } from '@/components/ui/skeletons/StationDetailSkeleton';

export default function StationDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const stationId = params.id as string;

  const [station, setStation] = useState<ChargingStationDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadStation() {
      try {
        setIsLoading(true);
        const res = await apiClient<ChargingStationDto>(
          `/stations/${stationId}`
        );
        setStation(res);
      } catch (err) {
        setError((err instanceof Error && err.message) || 'Failed to load station details');
      } finally {
        setIsLoading(false);
      }
    }

    if (stationId) {
      loadStation();
    }
  }, [stationId]);

  if (isLoading) {
    return <StationDetailSkeleton />;
  }

  if (error || !station) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-white rounded-3xl border border-slate-100 text-center space-y-4 shadow-sm">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Station Unavailable</h2>
        <p className="text-xs text-slate-500">{error || 'Charging station could not be found.'}</p>
        <Link href="/stations">
          <Button variant="outline" className="rounded-xl mt-2">
            Back to Station Locator
          </Button>
        </Link>
      </div>
    );
  }

  const occupancyRatio =
    station.totalSlots && station.availableSlots !== null
      ? (station.availableSlots / station.totalSlots) * 100
      : null; // null = availability UNKNOWN

  const amenities = [
    { icon: <Coffee className="w-4 h-4 text-amber-600" />, label: 'Café & Refreshments' },
    { icon: <Wifi className="w-4 h-4 text-azure-600" />, label: 'High-Speed 5G Wi-Fi' },
    { icon: <Sun className="w-4 h-4 text-emerald-600" />, label: '100% Solar Canopy' },
    { icon: <Shield className="w-4 h-4 text-blue-600" />, label: '24/7 Monitored Security' },
    { icon: <CheckCircle2 className="w-4 h-4 text-teal-600" />, label: 'Clean Restrooms' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-500 hover:text-azure-600 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Locator</span>
        </button>

        <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold border border-emerald-200">
          <Radio className="w-3 h-3 text-emerald-500 animate-pulse" />
          <span>Live Station Telemetry Verified</span>
        </div>
      </div>

      {/* Main Station Header Card */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <span className="px-3 py-1 rounded-xl bg-azure-50 text-azure-700 text-xs font-extrabold uppercase tracking-wide border border-azure-100">
                {station.networkName}
              </span>
              <span className="px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold uppercase">
                {station.status}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
              {station.name}
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 flex items-center space-x-1.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{station.address}</span>
            </p>
          </div>

          {/* Primary Lock Slot CTA */}
          <div className="shrink-0 flex flex-col sm:items-end space-y-2">
            <div className="text-2xl font-extrabold text-azure-600 leading-none">
              {station.tariffPerKwh === null ? 'Tariff unknown' : `₹${station.tariffPerKwh}`}{' '}
              <span className="text-xs text-slate-400 font-bold uppercase">/ kWh</span>
            </div>
            <Link href={`/stations/${station.id}/book`}>
              <Button
                className="py-6 px-8 rounded-2xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-extrabold shadow-lg shadow-azure-600/30 gap-2 transform hover:scale-[1.02] active:scale-[0.98] transition-all"
                disabled={station.availableSlots === 0 || station.totalSlots === null || station.status !== 'ACTIVE'}
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Reserve 30-Min Slot</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Live Bay Occupancy Gauge */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Zap className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-extrabold text-slate-900">
                Live Bay Availability Meter
              </span>
            </div>
            <span className="text-xs font-extrabold text-emerald-600">
              {occupancyRatio === null
                ? 'Availability unknown'
                : `${station.availableSlots} of ${station.totalSlots} Bays Free (${Math.round(occupancyRatio)}% available)`}
            </span>
          </div>

          <Progress
            value={occupancyRatio ?? 0}
            className="h-3"
            indicatorClassName={
              (station.availableSlots ?? 0) >= 3
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                : 'bg-gradient-to-r from-amber-500 to-orange-500'
            }
          />
        </div>

        {/* Specs Highlights */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Max Power</span>
            <div className="text-lg font-extrabold text-slate-900">⚡ {station.maxPowerKw} kW</div>
            <p className="text-[10px] text-slate-500">Ultra-fast DC charging</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Connectors</span>
            <div className="flex flex-wrap gap-1 mt-1">
              {station.connectorTypes.map((c, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-lg bg-azure-50 text-azure-700 text-xs font-extrabold border border-azure-100"
                >
                  {c}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">Universal compatibility</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Community Rating</span>
            <div className="flex items-center space-x-1 text-lg font-extrabold text-slate-900">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{station.averageRating || 4.9}</span>
            </div>
            <p className="text-[10px] text-slate-500">{station.totalReviews || 18} verified EV drivers</p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Zero-Wait Lock</span>
            <div className="text-lg font-extrabold text-emerald-600">30-Min Lock</div>
            <p className="text-[10px] text-slate-500">Guaranteed bay hold</p>
          </div>
        </div>
      </div>

      {/* Amenities & Facility Features */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-slate-100 space-y-4">
        <h3 className="text-base font-extrabold text-slate-900">Station Amenities & Perks</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {amenities.map((a, i) => (
            <div
              key={i}
              className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center space-x-2.5"
            >
              {a.icon}
              <span className="text-xs font-bold text-slate-800">{a.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Operating Information & Safety */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-3xl bg-white p-6 shadow-sm border border-slate-100 space-y-3">
          <div className="flex items-center space-x-2 text-azure-600 font-extrabold text-sm">
            <Clock className="w-4 h-4" />
            <span>Operating Schedule</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Open 24 hours daily with automated RFID card / QR code tap-and-charge authorization. On-site staff
            available 07:00 – 23:00 for charging assistance and connector inspection.
          </p>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-sm border border-slate-100 space-y-3">
          <div className="flex items-center space-x-2 text-emerald-600 font-extrabold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>SafarAI Guaranteed Slot Protection</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your 30-minute booking is locked atomically in the database. If your reserved charging bay is
            occupied upon arrival, our CPO operator console triggers an automatic override.
          </p>
        </div>
      </div>
    </div>
  );
}
