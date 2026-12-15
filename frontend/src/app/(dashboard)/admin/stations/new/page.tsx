'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Building2, ArrowLeft, AlertCircle } from 'lucide-react';
import { createStationSchema, type ConnectorType, type CreateStationRequest } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button, ButtonLink } from '@/components/ui/button';

export default function NewStationPage() {
  const router = useRouter();

  const [formData, setFormData] = useState<Partial<CreateStationRequest>>({
    name: '',
    networkName: '',
    address: '',
    connectorTypes: [],
    status: 'ACTIVE',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnectorToggle = (connector: ConnectorType) => {
    setFormData((prev) => {
      const current = prev.connectorTypes ?? [];
      const exists = current.includes(connector);
      return {
        ...prev,
        connectorTypes: exists
          ? current.filter((c) => c !== connector)
          : [...current, connector],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!formData.name?.trim() || !formData.address?.trim()) {
      setError('Please fill in station name and address');
      return;
    }

    if (!formData.connectorTypes?.length) {
      setError('Please select at least one compatible connector');
      return;
    }

    const station = createStationSchema.safeParse({
      ...formData,
      name: formData.name.trim(),
      address: formData.address.trim(),
      networkName: formData.networkName?.trim(),
    });
    if (!station.success) {
      setError('Check the station and network names, full address, coordinates, power, tariff and number of bays.');
      return;
    }
    try {
      setIsSubmitting(true);
      setError(null);
      await apiClient('/stations', {
        method: 'POST',
        body: JSON.stringify(station.data),
      });

      router.push('/admin/stations');
    } catch (err) {
      setError((err instanceof Error && err.message) || 'Failed to create charging station');
    } finally {
      setIsSubmitting(false);
    }
  };

  const connectorsList: ConnectorType[] = ['CCS2', 'TYPE2', 'CHADEMO', 'AC_TYPE1', 'GB_T'];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Back Button */}
      <Link
        href="/admin/stations"
        className="inline-flex items-center space-x-2 text-xs font-bold text-slate-500 hover:text-azure-600 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Station Management</span>
      </Link>

      {/* Main Form Card */}
      <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-blue-100">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Register Charging Infrastructure</span>
          </div>
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.6rem)] font-semibold tracking-tight leading-tight text-slate-900">
            Add New Charging Station
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Enter the location, connectors and pricing from your station records.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Station Name & Network */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="station-name" className="text-sm font-semibold text-slate-700">Station Name *</label>
              <input id="station-name"
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Jio-bp pulse EV Hub - Panvel"
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="station-network" className="text-sm font-semibold text-slate-700">Charge Network Name *</label>
              <input id="station-network"
                type="text"
                required
                value={formData.networkName}
                onChange={(e) => setFormData({ ...formData, networkName: e.target.value })}
                placeholder="e.g. Tata Power EZ, Jio-bp, Statiq"
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>
          </div>

          {/* Full Address */}
          <div className="space-y-1.5">
            <label htmlFor="station-address" className="text-sm font-semibold text-slate-700">Street Address *</label>
            <input id="station-address"
              type="text"
              required
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="e.g. Mumbai-Pune Expressway, Khalapur Toll Plaza, MH 410203"
              className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
            />
          </div>

          {/* Geographic Coordinates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="station-latitude" className="text-sm font-semibold text-slate-700">Latitude (WGS84) *</label>
              <input id="station-latitude" min="-90" max="90"
                type="number"
                step="any"
                required
                value={formData.latitude ?? ''}
                onChange={(e) => setFormData({ ...formData, latitude: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="station-longitude" className="text-sm font-semibold text-slate-700">Longitude (WGS84) *</label>
              <input id="station-longitude" min="-180" max="180"
                type="number"
                step="any"
                required
                value={formData.longitude ?? ''}
                onChange={(e) => setFormData({ ...formData, longitude: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>
          </div>

          {/* Connectors Checkbox Selection */}
          <div className="space-y-2">
            <span id="connector-options" className="text-sm font-semibold text-slate-700">Connector standards *</span>
            <div role="group" aria-labelledby="connector-options" className="flex flex-wrap gap-2">
              {connectorsList.map((c) => {
                const isSelected = formData.connectorTypes?.includes(c) ?? false;
                return (
                  <button
                    key={c} aria-pressed={isSelected}
                    type="button"
                    onClick={() => handleConnectorToggle(c)}
                    className={`min-h-12 px-3 rounded-control text-sm font-semibold border transition ${
                      isSelected
                        ? 'bg-azure-600 text-white border-azure-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Technical Specs: Max Power, Tariff, Total Bays */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="station-power" className="text-sm font-semibold text-slate-700">Max Power (kW) *</label>
              <input id="station-power" step="any"
                type="number"
                required
                value={formData.maxPowerKw ?? ''}
                onChange={(e) => setFormData({ ...formData, maxPowerKw: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="station-tariff" className="text-sm font-semibold text-slate-700">Tariff (₹/kWh) *</label>
              <input id="station-tariff"
                type="number"
                step="any"
                required
                value={formData.tariffPerKwh ?? ''}
                onChange={(e) => setFormData({ ...formData, tariffPerKwh: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="station-bays" className="text-sm font-semibold text-slate-700">Total Charging Bays *</label>
              <input id="station-bays"
                type="number"
                min="1"
                required
                value={formData.totalSlots ?? ''}
                onChange={(e) => setFormData({ ...formData, totalSlots: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full bg-slate-50 border border-slate-200 rounded-control px-4 py-3 text-base sm:text-sm font-medium text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 flex flex-wrap items-center justify-end gap-3">
            <ButtonLink href="/admin/stations" variant="secondary">
              Cancel
            </ButtonLink>

            <Button type="submit" variant="primary" size="lg" isLoading={isSubmitting}>
              <Building2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Registering Station...' : 'Add station'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
