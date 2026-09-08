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
import { MobileBottomNav } from '@/components/shared/MobileBottomNav';

/**
 * SafarAI Root Landing Page
 * Full overview showcasing travel intelligence, physics routing, fast charging discovery, and subscriptions.
 */
export default function RootLandingPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 selection:bg-azure-500/20 selection:text-azure-700 overflow-x-hidden font-sans pb-20 md:pb-0">
      {/* Top Sky Horizon Gradient Wrapper */}
      <div className="relative gradient-sky-hero text-white">
        {/* Navigation Bar */}
        <LandingNavbar />

        {/* Hero Section with EV Travel Showcase */}
        <HeroHorizon />
      </div>

      {/* Floating Segmented Travel Search & Planner Widget */}
      <FloatingTravelConsole />

      {/* 4-Pillar Feature Highlights */}
      <FeaturePillars />

      {/* Curated Popular Packages / Scenic EV Corridors Grid */}
      <ScenicCorridorsGrid />

      {/* Consumer Tier Pricing Matrix (Explorer, Odyssey Pro, Voyager) */}
      <TierPricingMatrix />

      {/* How SafarAI Works 4-Step Interactive Pipeline */}
      <HowItWorksFlow />

      {/* Live Stats & Testimonials Strip */}
      <StatsAndTestimonials />

      {/* Comprehensive Landing Footer */}
      <LandingFooter />

      {/* Mobile-only Bottom Navigation Bar */}
      <MobileBottomNav />
    </main>
  );
}
