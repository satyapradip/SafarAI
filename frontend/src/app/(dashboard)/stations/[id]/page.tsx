'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MapPin,
  Zap,
  Star,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { ChargingStationDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { StationDetailSkeleton } from '@/components/ui/skeletons/StationDetailSkeleton';
import { describeStationAvailability } from '@/lib/station-availability';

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

  // R0: only fields the API returned are shown. Availability comes from the canonical section; there are
  // no assumed amenities, opening hours, ratings or booking guarantees, and no reservation CTA (a SafarAI
  // hold is not a charger reservation).
  const availability = describeStationAvailability(station.availability);
  const hasReviews = typeof station.averageRating === 'number' && (station.totalReviews ?? 0) > 0;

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

          {/* Tariff (no reservation CTA) */}
          <div className="shrink-0 flex flex-col sm:items-end space-y-2">
            <div className="text-2xl font-extrabold text-azure-600 leading-none">
              {station.tariffPerKwh === null ? 'Tariff unknown' : `₹${station.tariffPerKwh}`}{' '}
              {station.tariffPerKwh !== null && <span className="text-xs text-slate-400 font-bold uppercase">/ kWh</span>}
            </div>
          </div>
        </div>

        {/* Reported Availability (canonical) */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <Zap className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-extrabold text-slate-900">Availability</span>
          </div>
          <span className="text-xs font-extrabold text-slate-700" data-testid="station-availability">
            {availability.label}
            {availability.source ? ` • ${availability.source}` : ''}
          </span>
        </div>

        {/* Specs Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Max Power</span>
            <div className="text-lg font-extrabold text-slate-900">
              {station.maxPowerKw === null ? 'Power unknown' : `⚡ ${station.maxPowerKw} kW`}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Connectors</span>
            {station.connectorTypes.length === 0 ? (
              <div className="text-sm font-extrabold text-slate-500 mt-1">Connectors unknown</div>
            ) : (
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
            )}
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Community Rating</span>
            {hasReviews ? (
              <>
                <div className="flex items-center space-x-1 text-lg font-extrabold text-slate-900">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>{station.averageRating}</span>
                </div>
                <p className="text-[10px] text-slate-500">{station.totalReviews} reviews</p>
              </>
            ) : (
              <div className="text-sm font-extrabold text-slate-500 mt-1">No reviews</div>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 font-semibold">
          Station record source: {station.provenance.sourceName}. Amenities and opening hours are not recorded.
        </p>
      </div>
    </div>
  );
}
