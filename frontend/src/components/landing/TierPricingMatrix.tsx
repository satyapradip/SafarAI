'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Sparkles, Zap, Shield, Crown, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function TierPricingMatrix() {
  const tiers = [
    {
      name: 'Driver Starter',
      subtitle: 'Free essential tools for everyday EV commuters',
      price: '₹0',
      unit: 'Free Forever',
      isPopular: false,
      icon: <Zap className="w-5 h-5 text-azure-600" />,
      features: [
        'Unlimited Physics-Based Route Plans',
        'PostGIS Multi-Network Charger Discovery',
        'Basic Trip History & Net kWh Log',
        'Community Reviews & Amenity Ratings',
        'Standard Email & Community Support',
      ],
      btnText: 'Start Free',
      btnVariant: 'outline' as const,
    },
    {
      name: 'Driver Pro',
      subtitle: 'Advanced intelligence for frequent EV tourers',
      price: '₹499',
      unit: 'Per Month (Billed Yearly)',
      isPopular: true,
      popularLabel: 'Most Popular Choice',
      icon: <Crown className="w-5 h-5 text-amber-500" />,
      features: [
        'Guaranteed 30-Min Zero-Wait Slot Locks',
        'Predictive Battery Health (SOH) AI Coaching',
        'Real-Time Elevation & HVAC Weather Engine',
        'Priority 24/7 Roadside Emergency SOS',
        'Full ESG Carbon & Cost-per-km Reports',
        'Multi-Vehicle Garage Sync',
      ],
      btnText: 'Upgrade to Pro',
      btnVariant: 'sky' as const,
    },
    {
      name: 'Commercial Fleet',
      subtitle: 'Operational control for logistics & cab fleets',
      price: '₹2,499',
      unit: 'Per Vehicle / Month',
      isPopular: false,
      icon: <Building2 className="w-5 h-5 text-blue-600" />,
      features: [
        'Multi-Vehicle Live PostGIS Telemetry Map',
        'Critical Low-SOC Alert Matrix (<20%)',
        'Automated Driver Route Dispatch',
        'Corporate ESG Carbon Audit & CSV Export',
        'Fleet SOH Thermal Degradation Warnings',
        'Dedicated Fleet Account Manager',
      ],
      btnText: 'Deploy Fleet',
      btnVariant: 'outline' as const,
    },
    {
      name: 'Enterprise CPO',
      subtitle: 'Infrastructure control for Charge Point Operators',
      price: '₹9,999',
      unit: 'Per Station Hub / Month',
      isPopular: false,
      icon: <Shield className="w-5 h-5 text-indigo-600" />,
      features: [
        'Charge Point Operator Management Console',
        'Real-Time Socket.io Occupancy Broadcast',
        'Dynamic Tariffs & Peak-Hour Pricing Engine',
        'Hardware Fault Triage & Dispatch Desk',
        '99.9% Uptime SLA Guarantee',
        'Custom REST & Webhook Telemetry API',
      ],
      btnText: 'Contact Enterprise',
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

        {/* 4-Tier Pricing Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch relative z-10">
          {tiers.map((tier, idx) => (
            <div
              key={idx}
              className={`antigravity-card relative rounded-3xl bg-white p-6 sm:p-7 shadow-xl flex flex-col justify-between transition-all duration-300 ${
                tier.isPopular
                  ? 'ring-4 ring-white/80 lg:-translate-y-3 shadow-2xl pt-8'
                  : 'hover:translate-y-[-4px]'
              }`}
            >
              {/* Integrated Top Ribbon for Popular Plan */}
              {tier.isPopular && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-gradient-to-r from-azure-600 to-sky-600 text-white text-[11px] font-black uppercase tracking-wider shadow-lg border border-white/80 flex items-center space-x-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>{tier.popularLabel}</span>
                </div>
              )}

              <div>
                {/* Header & Icon */}
                <div className="text-center pb-5 border-b border-slate-100 pt-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center mx-auto mb-3 shadow-xs">
                    {tier.icon}
                  </div>
                  <h3 className="text-lg font-black text-slate-900 font-display">{tier.name}</h3>
                  <p className="text-xs text-slate-600 mt-1 font-medium leading-tight">{tier.subtitle}</p>

                  {/* Price */}
                  <div className="mt-4">
                    <div className="text-3xl font-black text-azure-600 font-display leading-none">{tier.price}</div>
                    <div className="text-[10px] text-slate-500 uppercase font-black mt-1.5 tracking-wide">
                      {tier.unit}
                    </div>
                  </div>
                </div>

                {/* Features Checklist */}
                <ul className="mt-6 space-y-3.5">
                  {tier.features.map((feat, fIdx) => (
                    <li key={fIdx} className="flex items-start space-x-2.5 text-xs text-slate-700 font-semibold">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Button with Clean High-Contrast Styling */}
              <div className="mt-8 pt-4">
                <Link href="/register" className="block w-full">
                  <Button
                    variant={tier.isPopular ? 'sky' : 'outline'}
                    className={`w-full h-12 rounded-2xl text-xs font-black transition-all transform hover:scale-[1.02] active:scale-[0.98] ${
                      tier.isPopular
                        ? 'bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white shadow-lg shadow-azure-600/30'
                        : 'bg-slate-900 text-white hover:bg-azure-600 border-0 shadow-md'
                    }`}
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
