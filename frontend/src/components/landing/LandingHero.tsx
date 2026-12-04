import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JourneyStarter } from './JourneyStarter';
import roadHero from '@/assets/ev-road-hero.webp';

/**
 * Hero (DESIGN.md PAGE 01, DEC-070): what SafarAI does in one line, the journey starter as the primary action
 * (guest planning works without an account), and an illustrative road scene.
 */
export function LandingHero() {
  return (
    <section aria-labelledby="hero-title" className="journey-surface relative overflow-hidden">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-8 lg:pb-28 lg:pt-20">
        <div className="motion-safe:animate-riseIn">
          <p className="inline-flex rounded-pill border border-slate-200 bg-surface px-3 py-1 text-xs font-semibold text-azure-700">EV trip planner</p>
          <h1 id="hero-title" className="mt-4 font-display text-display-hero font-semibold text-slate-900 text-balance">
            Plan your next drive
            <span className="journey-accent block font-editorial font-normal italic">with charging in mind.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-700">
            Map your route, estimate the energy your EV needs, and check charging options along the way.
          </p>

          <div className="mt-8 max-w-lg">
            <JourneyStarter />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              href="#how"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control text-sm font-semibold text-slate-700 hover:text-azure-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
            >
              See how it works
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="text-sm text-slate-500">No account needed to plan.</p>
          </div>
        </div>

        <figure className="relative isolate overflow-hidden rounded-panel border border-slate-200 bg-obsidian shadow-overlay">
          <Image
            src={roadHero}
            alt="Illustration of a deep-blue electric car on a highway through dry hills"
            sizes="(min-width: 1280px) 550px, (min-width: 1024px) 46vw, 100vw"
            className="block h-auto w-full"
            preload
          />
          <figcaption className="absolute bottom-3 left-3 rounded-pill border border-white/20 bg-obsidian/80 px-3 py-1 text-xs text-white backdrop-blur-md">
            Illustrative image
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
