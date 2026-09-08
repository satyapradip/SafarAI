'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Sparkles, Zap, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function TierPricingMatrix() {
  const tiers = [
    {
      name: 'Explorer Starter',
      subtitle: 'Free essential co-pilot for everyday EV road-trippers',
      price: '₹0',
      unit: 'Free Forever',
      isPopular: false,
      icon: <Zap className="w-5 h-5 text-azure-600" />,
      features: [
        'Unlimited Physics-Based Route Plans',
        'PostGIS Multi-Network Charger Discovery',
        'Live Highway Dhabas & Viewpoint Alerts',
        'Basic Trip History & Net kWh Log',
        'Standard 24/7 Roadside SOS Dispatch',
      ],
      btnText: 'Start Free Journey',
      btnVariant: 'outline' as const,
    },
    {
      name: 'Odyssey Pro',
      subtitle: 'Advanced intelligence for frequent highway tourers',
      price: '₹499',
      unit: 'Per Month (Billed Yearly)',
      isPopular: true,
      popularLabel: 'Most Popular Choice',
      icon: <Crown className="w-5 h-5 text-amber-500" />,
      features: [
        'Guaranteed 30-Min Zero-Wait Bay Slot Locks',
        'Predictive Battery Health (SOH) AI Coaching',
        'Curated Highway Dhabas & Boutique Stays',
        'Real-Time Elevation Regen & Weather Engine',
        'Priority 24/7 Roadside Mobile DC Fast Boost',
        'Multi-Vehicle Garage Sync',
      ],
      btnText: 'Unlock Odyssey Pro',
      btnVariant: 'sky' as const,
    },
    {
      name: 'Annual Voyager',
      subtitle: 'Complete year-round freedom across all national corridors',
      price: '₹3,999',
      unit: 'Per Year (~₹333 / Month)',
      isPopular: false,
      icon: <Sparkles className="w-5 h-5 text-indigo-600" />,
      features: [
        'Everything in Odyssey Pro Included',
        'Zero Reservation & Booking Convenience Fees',
        'Offline Topographic Corridor Map Caches',
        'Family Sharing (Up to 4 EV Co-Pilots)',
        'Exclusive High-Altitude Himalayan Route Guides',
        'VIP SOS Emergency Recovery (<15 Min SLA)',
      ],
      btnText: 'Get Annual Voyager',
      btnVariant: 'outline' as const,
    },
  ];

  return (
    <section id="pricing" className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-8">
      {/* Outer Blue Gradient Container */}
      <div className="relative rounded-[2.5rem] bg-gradient-to-br from-azure-600 via-blue-600 to-sky-600 p-6 sm:p-12 shadow-[0_25px_50px_-12px_rgba(0,50,150,0.35)] overflow-hidden">
        {/* Background 3D Origami Watermark */}
        <div className="absolute -left-12 bottom-0 w-96 h-96 opacity-15 pointer-events-none">
          <svg viewBox="0 0 200 200" className="w-full h-full">
            <polygon points="20,80 180,20 100,120" fill="#ffffff" />
            <polygon points="100,120 180,20 120,180" fill="#cbd5e1" />
          </svg>
        </div>

        {/* Section Header */}
        <div className="mb-12 text-left relative z-10">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/20 text-white text-[11px] font-black uppercase tracking-wider mb-2 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Platform Tiers & Subscriptions</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white uppercase font-display">
            SafarAI Subscriptions
          </h2>
          <div className="w-20 h-1.5 bg-white/50 rounded-full mt-2" />
        </div>

        {/* 3-Tier Consumer Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch relative z-10 max-w-5xl mx-auto">
          {tiers.map((tier, idx) => (
            <div
              key={idx}
              className={`relative rounded-3xl bg-white p-6 sm:p-7 border-2 border-slate-900 shadow-neo-sm hover:shadow-neo flex flex-col justify-between transition-all duration-200 ${
                tier.isPopular
                  ? 'lg:-translate-y-3 shadow-neo-lg pt-9'
                  : 'hover:-translate-y-1'
              }`}
            >
              {/* Integrated Top Ribbon for Popular Plan */}
              {tier.isPopular && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider shadow-neo-sm border-2 border-slate-900 flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>{tier.popularLabel}</span>
                </div>
              )}

              <div>
                {/* Header & Icon */}
                <div className="text-center pb-5 border-b border-slate-100 pt-1">
                  <div className="w-12 h-12 rounded-2xl bg-beige-50 border-2 border-slate-900 shadow-neo-sm flex items-center justify-center mx-auto mb-3">
                    {tier.icon}
                  </div>
                  <h3 className="text-lg font-black text-slate-900 font-display">{tier.name}</h3>
                  <p className="text-xs text-slate-600 mt-1 font-medium leading-tight">{tier.subtitle}</p>

                  {/* Price */}
                  <div className="mt-4">
                    <div className="text-3xl font-black text-slate-900 font-display leading-none">{tier.price}</div>
                    <div className="text-[10px] text-slate-500 uppercase font-black mt-1.5 tracking-wide">
                      {tier.unit}
                    </div>
                  </div>
                </div>

                {/* Features Checklist */}
                <ul className="mt-6 space-y-3">
                  {tier.features.map((feat, fIdx) => (
                    <li key={fIdx} className="flex items-start space-x-2.5 text-xs text-slate-700 font-bold">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Button with Clean High-Contrast Styling */}
              <div className="mt-8 pt-4 border-t border-slate-100">
                <Link href="/register" className="block w-full">
                  <Button
                    variant={tier.isPopular ? 'neo-emerald' : 'neo-outline'}
                    className="w-full py-5 text-xs font-black shadow-neo-sm"
                  >
                    {tier.btnText}
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
