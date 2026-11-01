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
    // Landmarks: the site header (banner), one <main>, the footer (contentinfo) and the mobile bar (nav).
    // The header is laid over the hero so both share its gradient while staying outside <main>.
    <div className="relative min-h-screen bg-slate-50 text-slate-900 selection:bg-azure-500/20 selection:text-azure-700 overflow-x-hidden font-sans pb-20 md:pb-0">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-control bg-azure-600 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Skip to main content
      </a>

      {/* Navigation Bar (its own <header>) */}
      <div className="absolute inset-x-0 top-0 z-50 text-white">
        <LandingNavbar />
      </div>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Top Sky Horizon Gradient (room at the top for the header laid over it) */}
        <div className="relative gradient-sky-hero text-white pt-[4.75rem]">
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
      </main>

      {/* Comprehensive Landing Footer */}
      <LandingFooter />

      {/* Mobile-only Bottom Navigation Bar (the landing header has no mobile menu until the Phase 4 redesign) */}
      <MobileBottomNav />
    </div>
  );
}
