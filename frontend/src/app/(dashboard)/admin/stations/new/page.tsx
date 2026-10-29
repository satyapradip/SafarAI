'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Building2, ArrowLeft, AlertCircle } from 'lucide-react';
import { ConnectorType, CreateStationRequest } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';

export default function NewStationPage() {
  const router = useRouter();

  const [formData, setFormData] = useState<CreateStationRequest>({
    name: '',
    networkName: 'Tata Power EZ',
    address: '',
    latitude: 19.076,
    longitude: 72.8777,
    connectorTypes: ['CCS2', 'TYPE2'],
    maxPowerKw: 60,
    tariffPerKwh: 19.5,
    totalSlots: 6,
    status: 'ACTIVE',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnectorToggle = (connector: ConnectorType) => {
    setFormData((prev) => {
      const exists = prev.connectorTypes.includes(connector);
      return {
        ...prev,
        connectorTypes: exists
          ? prev.connectorTypes.filter((c) => c !== connector)
          : [...prev.connectorTypes, connector],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.address) {
      setError('Please fill in station name and address');
      return;
    }

    if (formData.connectorTypes.length === 0) {
      setError('Please select at least one compatible connector');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await apiClient('/stations', {
        method: 'POST',
        body: JSON.stringify(formData),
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
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Back Button */}
      <Link
        href="/admin/stations"
        className="inline-flex items-center space-x-2 text-xs font-bold text-slate-500 hover:text-azure-600 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Station Management</span>
      </Link>

      {/* Main Form Card */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-blue-100">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Register Charging Infrastructure</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">
            Add New Charging Station
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Publish a fast charging station to the PostGIS spatial discovery network and enable 30-min slot bookings.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Station Name & Network */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Station Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Jio-bp pulse EV Hub - Panvel"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Charge Network Name *</label>
              <input
                type="text"
                required
                value={formData.networkName}
                onChange={(e) => setFormData({ ...formData, networkName: e.target.value })}
                placeholder="e.g. Tata Power EZ, Jio-bp, Statiq"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>
          </div>

          {/* Full Address */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700">Street Address *</label>
            <input
              type="text"
              required
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="e.g. Mumbai-Pune Expressway, Khalapur Toll Plaza, MH 410203"
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
            />
          </div>

          {/* Geographic Coordinates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Latitude (WGS84) *</label>
              <input
                type="number"
                step="0.0001"
                required
                value={formData.latitude}
                onChange={(e) => setFormData({ ...formData, latitude: parseFloat(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Longitude (WGS84) *</label>
              <input
                type="number"
                step="0.0001"
                required
                value={formData.longitude}
                onChange={(e) => setFormData({ ...formData, longitude: parseFloat(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>
          </div>

          {/* Connectors Checkbox Selection */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold text-slate-700">Connector Standards *</label>
            <div className="flex flex-wrap gap-2">
              {connectorsList.map((c) => {
                const isSelected = formData.connectorTypes.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleConnectorToggle(c)}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition-all ${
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
              <label className="text-xs font-extrabold text-slate-700">Max Power (kW) *</label>
              <input
                type="number"
                required
                value={formData.maxPowerKw}
                onChange={(e) => setFormData({ ...formData, maxPowerKw: parseFloat(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Tariff (₹/kWh) *</label>
              <input
                type="number"
                step="0.5"
                required
                value={formData.tariffPerKwh}
                onChange={(e) => setFormData({ ...formData, tariffPerKwh: parseFloat(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700">Total Charging Bays *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.totalSlots}
                onChange={(e) => setFormData({ ...formData, totalSlots: parseInt(e.target.value) })}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 flex items-center justify-end space-x-3">
            <Link href="/admin/stations">
              <Button type="button" variant="outline" className="rounded-2xl text-xs font-bold">
                Cancel
              </Button>
            </Link>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="py-5 px-8 rounded-2xl bg-azure-600 hover:bg-azure-700 text-white font-extrabold shadow-lg shadow-azure-600/30 gap-2"
            >
              <Building2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Registering Station...' : 'Publish Station to Network'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
