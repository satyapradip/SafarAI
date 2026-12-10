import React from 'react';
import Image from 'next/image';
import { JourneyStarter } from './JourneyStarter';
import roadHero from '@/assets/ev-road-hero.webp';

/**
 * Hero (DESIGN.md PAGE 01, DEC-070): what SafarAI does in one line, the journey starter as the primary action
 * (guest planning works without an account), and an illustrative road scene.
 */
export function LandingHero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-canvas">
      <div className="entry-hero mx-auto max-w-7xl px-5 sm:px-8">
        <div className="entry-intro">
          <h1 id="hero-title" className="journey-hero-heading font-display font-semibold text-slate-900">
            Plan the drive.
            <em className="block font-editorial font-normal text-azure-700">Know the charge.</em>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-slate-700 sm:text-lg">
            Plan your EV route, estimate arrival charge and find chargers along the way.
          </p>
        </div>
        <div className="journey-hero-photo">
          <Image
            src={roadHero}
            alt="Illustration of a deep-blue electric car on a highway through dry hills"
            sizes="(min-width: 1280px) 760px, (min-width: 960px) 56vw, (min-width: 640px) 90vw, 100vw"
            className="object-cover object-[70%_61%]"
            fill
            preload
          />
        </div>
        <div className="entry-starter">
          <JourneyStarter />
        </div>
      </div>
    </section>
  );
}
