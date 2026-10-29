'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Navigation,
  ArrowLeftRight,
  Zap,
  BatteryCharging,
  LifeBuoy,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export function FloatingTravelConsole() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'routes' | 'chargers' | 'battery' | 'sos'>('routes');

  // Route Planner State. R0: inputs start empty; nothing is prefilled as if it were the traveler's data.
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [soc, setSoc] = useState('');
  const [vehicle, setVehicle] = useState('');

  // Station Locator State
  const [stationLocation, setStationLocation] = useState('');
  const [connectorType, setConnectorType] = useState('CCS2');
  const [minPower, setMinPower] = useState('50 kW+');

  // Battery SOH State
  const [batteryModel, setBatteryModel] = useState('');
  const [odometerKm, setOdometerKm] = useState('');
  const [dcfcRatio, setDcfcRatio] = useState('');

  // SOS State. No location is shown or "locked" here; the emergency page uses the device location.
  const [sosLocation, setSosLocation] = useState('');
  const [sosIssue, setSosIssue] = useState('BATTERY_DEPLETED');

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const handleAction = () => {
    if (activeTab === 'routes') {
      router.push(`/trips/plan`);
    } else if (activeTab === 'chargers') {
      router.push(`/stations`);
    } else if (activeTab === 'battery') {
      router.push(`/battery`);
    } else {
      router.push(`/sos`);
    }
  };

  // Dynamic SOC color
  const getSocColor = (level: number) => {
    if (level >= 50) return 'text-emerald-600 bg-emerald-50 border-emerald-200';
    if (level >= 20) return 'text-amber-600 bg-amber-50 border-amber-200';
    return 'text-rose-600 bg-rose-50 border-rose-200 animate-pulse';
  };

  return (
    <div className="relative -mt-16 lg:-mt-20 z-40 max-w-6xl mx-auto px-4 sm:px-8">
      {/* Top Arched Segmented Pill Tabs */}
      <div className="flex items-center space-x-2 pl-2 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab('routes')}
          className={`flex items-center space-x-2 px-6 py-3.5 rounded-t-2xl text-xs sm:text-sm font-black transition-all shrink-0 border-t-2 border-x-2 ${
            activeTab === 'routes'
              ? 'bg-white text-slate-900 border-slate-900 relative z-10 shadow-neo-sm'
              : 'bg-white/70 hover:bg-white text-slate-700 border-transparent backdrop-blur-md'
          }`}
        >
          <Navigation className="w-4 h-4 text-azure-600" />
          <span>Route & Range</span>
        </button>

        <button
          onClick={() => setActiveTab('chargers')}
          className={`flex items-center space-x-2 px-6 py-3.5 rounded-t-2xl text-xs sm:text-sm font-black transition-all shrink-0 border-t-2 border-x-2 ${
            activeTab === 'chargers'
              ? 'bg-white text-slate-900 border-slate-900 relative z-10 shadow-neo-sm'
              : 'bg-white/70 hover:bg-white text-slate-700 border-transparent backdrop-blur-md'
          }`}
        >
          <Zap className="w-4 h-4 text-emerald-600" />
          <span>Fast Chargers</span>
        </button>

        <button
          onClick={() => setActiveTab('battery')}
          className={`hidden sm:flex items-center space-x-2 px-6 py-3.5 rounded-t-2xl text-xs sm:text-sm font-black transition-all shrink-0 border-t-2 border-x-2 ${
            activeTab === 'battery'
              ? 'bg-white text-slate-900 border-slate-900 relative z-10 shadow-neo-sm'
              : 'bg-white/70 hover:bg-white text-slate-700 border-transparent backdrop-blur-md'
          }`}
        >
          <BatteryCharging className="w-4 h-4 text-amber-500" />
          <span>Battery SOH</span>
        </button>

        <button
          onClick={() => setActiveTab('sos')}
          className={`hidden md:flex items-center space-x-2 px-6 py-3.5 rounded-t-2xl text-xs sm:text-sm font-black transition-all shrink-0 border-t-2 border-x-2 ${
            activeTab === 'sos'
              ? 'bg-white text-rose-700 border-slate-900 relative z-10 shadow-neo-sm'
              : 'bg-white/70 hover:bg-white text-slate-700 border-transparent backdrop-blur-md'
          }`}
        >
          <LifeBuoy className="w-4 h-4 text-rose-600" />
          <span>Emergency SOS</span>
        </button>
      </div>

      {/* Main Segmented Connected Bar Container */}
      <div className="bg-white rounded-3xl rounded-tl-none p-3.5 sm:p-5 shadow-neo-lg border-2 border-slate-900 relative z-20">
        {/* TAB 1: Route & Range Planner */}
        {activeTab === 'routes' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            {/* Origin Field */}
            <div className="lg:col-span-3 px-3 py-2 flex items-center justify-between">
              <div className="flex-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                  From (Origin)
                </span>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Starting city / corridor..."
                  className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
                />
              </div>
              {/* Circular Embossed Swap Button */}
              <button
                onClick={handleSwap}
                type="button"
                className="w-8 h-8 rounded-full bg-slate-50 hover:bg-sky-50 border border-slate-200/80 flex items-center justify-center text-slate-400 hover:text-azure-600 transition-all shadow-sm hover:rotate-180 duration-300 shrink-0 ml-2"
                title="Swap origin and destination"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Destination Field */}
            <div className="lg:col-span-3 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                To (Destination)
              </span>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Destination city / waypoint..."
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            {/* Battery SOC Selector with Dynamic Range Gauge */}
            <div className="lg:col-span-2 px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Battery SOC
                </span>
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={soc}
                  placeholder="%"
                  onChange={(e) => setSoc(e.target.value)}
                  className="w-12 font-extrabold text-slate-900 text-sm focus:outline-none bg-transparent"
                />
                {soc !== '' && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getSocColor(
                      Number(soc)
                    )}`}
                  >
                    {soc}% Charge
                  </span>
                )}
              </div>
            </div>

            {/* Vehicle Profile Selector */}
            <div className="lg:col-span-2 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Vehicle Profile
              </span>
              <div className="relative pt-1">
                <select
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-bold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-azure-500 cursor-pointer appearance-none truncate pr-6"
                >
                  <option value="">Select vehicle</option>
                  <option value="Tata Nexon EV Max (40.5 kWh)">Tata Nexon EV (40.5 kWh)</option>
                  <option value="MG ZS EV (50.3 kWh)">MG ZS EV (50.3 kWh)</option>
                  <option value="Hyundai Ioniq 5 (72.6 kWh)">Hyundai Ioniq 5 (72.6 kWh)</option>
                  <option value="Tesla Model Y (75 kWh)">Tesla Model Y (75 kWh)</option>
                  <option value="Mahindra XUV400 (39.4 kWh)">Mahindra XUV400 (39.4 kWh)</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Action Button */}
            <div className="lg:col-span-2 px-2 py-1">
              <Button
                onClick={handleAction}
                className="w-full py-5 rounded-2xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-extrabold shadow-lg shadow-azure-600/30 gap-2 shrink-0 transform hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <Navigation className="w-4 h-4" />
                <span>Start Planning</span>
              </Button>
            </div>
          </div>
        )}

        {/* TAB 2: Station Locator */}
        {activeTab === 'chargers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            <div className="lg:col-span-4 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Search City or Highway
              </span>
              <input
                type="text"
                value={stationLocation}
                onChange={(e) => setStationLocation(e.target.value)}
                placeholder="City, corridor, or express highway..."
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            <div className="lg:col-span-3 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Connector Standard
              </span>
              <select
                value={connectorType}
                onChange={(e) => setConnectorType(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-bold text-slate-900 text-xs focus:outline-none cursor-pointer mt-1"
              >
                <option value="CCS2">CCS2 (DC Fast Charge)</option>
                <option value="TYPE2">Type 2 (AC Rapid)</option>
                <option value="CHADEMO">CHAdeMO (DC)</option>
                <option value="ALL">All Compatible Connectors</option>
              </select>
            </div>

            <div className="lg:col-span-3 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Minimum Power
              </span>
              <select
                value={minPower}
                onChange={(e) => setMinPower(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-bold text-slate-900 text-xs focus:outline-none cursor-pointer mt-1"
              >
                <option value="22 kW+">22 kW+ (Standard)</option>
                <option value="50 kW+">50 kW+ (Rapid DC)</option>
                <option value="120 kW+">120 kW+ (Hypercharge)</option>
                <option value="350 kW">350 kW (Ultra-Fast)</option>
              </select>
            </div>

            <div className="lg:col-span-2 px-2 py-1">
              <Button
                onClick={handleAction}
                className="w-full py-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold shadow-lg shadow-emerald-600/30 gap-2 shrink-0 transform hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <Zap className="w-4 h-4" />
                <span>Find Chargers</span>
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: Battery Health SOH */}
        {activeTab === 'battery' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            <div className="lg:col-span-4 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                EV Model & Pack
              </span>
              <input
                type="text"
                value={batteryModel}
                placeholder="Your EV model"
                onChange={(e) => setBatteryModel(e.target.value)}
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            <div className="lg:col-span-3 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Odometer Distance
              </span>
              <input
                type="text"
                value={odometerKm}
                placeholder="km"
                onChange={(e) => setOdometerKm(e.target.value)}
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            <div className="lg:col-span-3 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                DC Fast Charge Ratio
              </span>
              <input
                type="text"
                value={dcfcRatio}
                placeholder="% of sessions"
                onChange={(e) => setDcfcRatio(e.target.value)}
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            <div className="lg:col-span-2 px-2 py-1">
              <Button
                onClick={handleAction}
                className="w-full py-5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-extrabold shadow-lg shadow-amber-500/30 gap-2 shrink-0 transform hover:scale-[1.02] active:scale-[0.98] transition-all"
              >
                <BatteryCharging className="w-4 h-4" />
                <span>View Battery Health</span>
              </Button>
            </div>
          </div>
        )}

        {/* TAB 4: SOS Roadside Assistance */}
        {activeTab === 'sos' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            <div className="lg:col-span-5 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-500 block">
                Location
              </span>
              <input
                type="text"
                value={sosLocation}
                placeholder="Shared on the emergency page"
                onChange={(e) => setSosLocation(e.target.value)}
                className="w-full font-bold text-slate-900 text-sm focus:outline-none bg-transparent pt-0.5"
              />
            </div>

            <div className="lg:col-span-4 px-3 py-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                Emergency Category
              </span>
              <select
                value={sosIssue}
                onChange={(e) => setSosIssue(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 font-bold text-slate-900 text-xs focus:outline-none cursor-pointer mt-1"
              >
                <option value="BATTERY_DEPLETED">🪫 Battery Completely Depleted</option>
                <option value="CHARGER_UNREACHABLE">🔌 Charger Out of Order / Blocked</option>
                <option value="BREAKDOWN">🚗 Mechanical Breakdown</option>
                <option value="OTHER">❓ Roadside Assistance</option>
              </select>
            </div>

            <div className="lg:col-span-3 px-2 py-1">
              <Button
                onClick={handleAction}
                className="w-full py-5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white font-extrabold shadow-lg shadow-rose-600/30 gap-2 shrink-0 animate-pulse"
              >
                <LifeBuoy className="w-4 h-4" />
                <span>Open Emergency Help</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
