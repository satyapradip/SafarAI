'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin, ArrowRight, Star, Zap, Gauge } from 'lucide-react';

export function ScenicCorridorsGrid() {
  const corridors = [
    {
      title: 'Mumbai to Goa Coastal Corridor',
      location: 'Western Ghats Coastal Highway',
      specs: '580 km • 2 Fast Charges',
      regen: '⚡ 120 kW Hypercharge',
      price: '₹1,240',
      unit: 'Est. Energy Cost',
      rating: '4.9',
      image:
        'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
      tag: '🌊 Ocean View Corridor',
    },
    {
      title: 'Delhi to Jaipur Heritage Express',
      location: 'NH 48 High-Speed Expressway',
      specs: '280 km • 1 Fast Stop',
      regen: '🌱 100% Solar Canopy Hub',
      price: '₹580',
      unit: 'Est. Energy Cost',
      rating: '4.8',
      image:
        'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=800&q=80',
      tag: '🚅 150 kW DC Fast Hub',
    },
    {
      title: 'Bangalore to Ooty Nilgiri Ascent',
      location: 'Nilgiri Mountain Ghat Road',
      specs: '270 km • Mountain Terrain',
      regen: '🏔️ +18% Downhill Regen',
      price: '₹490',
      unit: 'Est. Energy Cost',
      rating: '4.9',
      image:
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
      tag: '🌲 Mountain Elevation Mode',
    },
    {
      title: 'Chandigarh to Manali Himalayan Trail',
      location: 'NH 3 Mountain Pass Express',
      specs: '310 km • Elevation Mode',
      regen: '🏔️ High-Altitude Sub-Zero Model',
      price: '₹980',
      unit: 'Est. Energy Cost',
      rating: '4.9',
      image:
        'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80',
      tag: '❄️ Himalayan Snow Corridor',
    },
  ];

  return (
    <section className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-8">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-azure-600 mb-1">
            Verified Energy Corridors
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 uppercase font-display">
            Popular EV Corridors
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pre-computed, energy-optimized travel corridors with guaranteed fast charging slot reservations.
          </p>
        </div>

        <Link
          href="/routes/planner"
          className="flex items-center space-x-1.5 text-xs sm:text-sm font-extrabold text-azure-600 hover:text-azure-700 group transition"
        >
          <span>Explore All Corridors</span>
          <div className="w-7 h-7 rounded-full bg-sky-50 flex items-center justify-center group-hover:translate-x-1 transition-transform border border-sky-100 shadow-sm">
            <ArrowRight className="w-3.5 h-3.5 text-azure-600" />
          </div>
        </Link>
      </div>

      {/* 4-Column Card Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {corridors.map((pkg, idx) => (
          <div
            key={idx}
            className="group rounded-3xl bg-white overflow-hidden shadow-[0_10px_30px_-8px_rgba(0,50,120,0.08)] border border-slate-100 hover:border-azure-500/30 hover:translate-y-[-4px] hover:shadow-[0_20px_40px_-10px_rgba(0,102,204,0.18)] transition-all duration-300 flex flex-col justify-between"
          >
            {/* Top Photo with Frosted Glass Tag */}
            <div className="relative h-48 w-full overflow-hidden bg-slate-900">
              <img
                src={pkg.image}
                alt={pkg.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-90 group-hover:opacity-100"
              />
              <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/85 backdrop-blur-md text-slate-900 text-[10px] font-extrabold shadow-sm border border-white/80">
                <span>{pkg.tag}</span>
              </div>
            </div>

            {/* Card Content */}
            <div className="p-5 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 group-hover:text-azure-600 transition-colors leading-snug">
                  {pkg.title}
                </h3>

                <div className="flex flex-col space-y-1.5 mt-2.5 text-xs text-slate-500 font-medium">
                  <div className="flex items-center space-x-1.5">
                    <MapPin className="w-3.5 h-3.5 text-azure-500 shrink-0" />
                    <span className="truncate">{pkg.location}</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{pkg.specs}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-emerald-600 font-semibold">
                    <Zap className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{pkg.regen}</span>
                  </div>
                </div>
              </div>

              {/* Price, Rating, and Action Arrow */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-lg font-extrabold text-azure-600 leading-none">{pkg.price}</div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase mt-0.5 tracking-wide">
                    {pkg.unit}
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <div className="flex items-center space-x-1 text-xs font-extrabold text-slate-800 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{pkg.rating}</span>
                  </div>

                  <Link
                    href={`/routes/planner?dest=${encodeURIComponent(pkg.title)}`}
                    className="w-9 h-9 rounded-full bg-azure-50 hover:bg-azure-600 text-azure-600 hover:text-white flex items-center justify-center transition-all shadow-sm group-hover:scale-105"
                    title="Plan this route"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
