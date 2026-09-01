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
            className="group rounded-3xl bg-white overflow-hidden border-2 border-slate-900 shadow-neo-sm hover:shadow-neo hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between"
          >
            {/* Top Photo with Frosted Glass Tag */}
            <div className="relative h-48 w-full overflow-hidden bg-slate-900">
              <img
                src={pkg.image}
                alt={pkg.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-95 group-hover:opacity-100"
              />
              <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md text-slate-900 text-[10px] font-black shadow-xs border border-slate-900/10">
                <span>{pkg.tag}</span>
              </div>
            </div>

            {/* Card Content */}
            <div className="p-5 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="font-black text-base text-slate-900 group-hover:text-azure-600 transition-colors leading-snug font-display">
                  {pkg.title}
                </h3>

                <div className="flex flex-col space-y-1.5 mt-2.5 text-xs text-slate-600 font-medium">
                  <div className="flex items-center space-x-1.5">
                    <MapPin className="w-3.5 h-3.5 text-azure-600 shrink-0" />
                    <span className="truncate">{pkg.location}</span>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{pkg.specs}</span>
                  </div>
                  <div className="flex items-center space-x-1.5 text-emerald-700 font-bold">
                    <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{pkg.regen}</span>
                  </div>
                </div>
              </div>

              {/* Card Footer: Price & Rating */}
              <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-[10px] text-slate-500 font-bold uppercase">{pkg.unit}</div>
                  <div className="text-base font-black text-slate-900 font-display">{pkg.price}</div>
                </div>

                <div className="flex items-center space-x-2">
                  <div className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 text-xs font-black border border-amber-200">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    <span>{pkg.rating}</span>
                  </div>

                  <Link
                    href={`/routes/planner?dest=${encodeURIComponent(pkg.title)}`}
                    className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-azure-600 text-white flex items-center justify-center transition shadow-neo-sm active:translate-x-[1px] active:translate-y-[1px]"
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
