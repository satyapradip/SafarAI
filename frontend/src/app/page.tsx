import React from 'react';
import { LandingHeader } from '@/components/landing/LandingHeader';
import { LandingHero } from '@/components/landing/LandingHero';
import {
  CapabilitiesSection,
  CopilotSection,
  ExampleRoutesSection,
  HowItWorksSection,
  PrinciplesSection,
} from '@/components/landing/LandingSections';
import { LandingFooter } from '@/components/landing/LandingFooter';

/**
 * Landing page (DESIGN.md PAGE 01): explain SafarAI in seconds and move the traveler to trip planning.
 * Landmarks: the site header (banner), one <main>, the footer (contentinfo).
 */
export default function RootLandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-control bg-azure-600 px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
      >
        Skip to main content
      </a>
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <LandingHero />
        <CapabilitiesSection />
        <HowItWorksSection />
        <PrinciplesSection />
        <CopilotSection />
        <ExampleRoutesSection />
      </main>
      <LandingFooter />
    </div>
  );
}
