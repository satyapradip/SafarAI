'use client';

import React from 'react';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { HeroHorizon } from '@/components/landing/HeroHorizon';
import { FloatingTravelConsole } from '@/components/landing/FloatingTravelConsole';
import { FeaturePillars } from '@/components/landing/FeaturePillars';
import { ScenicCorridorsGrid } from '@/components/landing/ScenicCorridorsGrid';
import { TierPricingMatrix } from '@/components/landing/TierPricingMatrix';
import { HowItWorksFlow } from '@/components/landing/HowItWorksFlow';
import { StatsAndTestimonials } from '@/components/landing/StatsAndTestimonials';
import { LandingFooter } from '@/components/landing/LandingFooter';

export default function RootLandingPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 selection:bg-azure-500/20 selection:text-azure-700 overflow-x-hidden font-sans">
      {/* Top Sky Horizon Gradient Wrapper */}
      <div className="relative gradient-sky-hero text-white">
        {/* Navigation Bar */}
        <LandingNavbar />

        {/* Hero Section with 3D Origami Plane & Landmarks */}
        <HeroHorizon />
      </div>

      {/* Floating Segmented Travel Search & Planner Widget */}
      <FloatingTravelConsole />

      {/* 4-Pillar 3D Embossed Feature Highlights */}
      <FeaturePillars />

      {/* Curated Popular Packages / Scenic EV Corridors Grid */}
      <ScenicCorridorsGrid />

      {/* Tabbed Tier Pricing Matrix (Driver, Fleet, CPO) */}
      <TierPricingMatrix />

      {/* How SafarAI Works 4-Step Interactive Pipeline */}
      <HowItWorksFlow />

      {/* Live Stats & Testimonials Strip with 3D Origami Heart */}
      <StatsAndTestimonials />

      {/* Comprehensive Landing Footer */}
      <LandingFooter />
    </main>
  );
}
