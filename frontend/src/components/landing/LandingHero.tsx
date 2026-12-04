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
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-canvas">
      <div className="mx-auto flex max-w-7xl flex-col px-5 pb-12 pt-12 sm:px-8 sm:pt-16 lg:min-h-[min(48rem,calc(100svh-4.5rem))] lg:justify-center lg:py-16">
        <div className="relative z-10 max-w-[39rem] motion-safe:animate-riseIn">
          <p className="journey-nav text-sm font-semibold text-azure-700">The EV trip planner</p>
          <h1 id="hero-title" className="journey-hero-heading mt-4 font-display font-semibold text-slate-900">
            Plan the drive.
            <em className="block font-editorial font-normal text-azure-700">Know the charge.</em>
          </h1>
          <p className="mt-5 max-w-[29rem] text-base leading-relaxed text-slate-700 sm:text-lg">
            Map the route, estimate your EV’s energy needs, and find charging options along the way.
          </p>
        </div>

        <figure className="journey-hero-photo relative -mx-5 mt-7 overflow-hidden sm:-mx-8 lg:m-0">
          <Image
            src={roadHero}
            alt="Illustration of a deep-blue electric car on a highway through dry hills"
            sizes="(min-width: 1024px) 74vw, 100vw"
            className="object-cover object-[70%_52%] lg:object-[66%_54%]"
            fill
            preload
          />
          <figcaption className="absolute bottom-3 right-5 z-10 text-xs font-medium text-white [text-shadow:0_1px_5px_black] lg:bottom-24 lg:right-8">
            Illustrative image
          </figcaption>
        </figure>

        <div className="relative z-10 mt-7 max-w-[34rem] lg:mt-9">
          <JourneyStarter />
          <div className="mt-3 flex flex-wrap items-center gap-x-5">
            <Link
              href="#how"
              className="journey-nav inline-flex min-h-12 items-center gap-1.5 rounded-control text-sm font-semibold text-azure-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
            >
              See how it works
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="text-sm text-slate-700">No account needed to plan.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
