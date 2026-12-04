'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, LifeBuoy, MessageSquareText, Navigation, Route, Zap } from 'lucide-react';
import { useCopilot } from '@/components/copilot/FloatingCoPilotButton';
import { Button, ButtonLink } from '@/components/ui/button';
import { wizardPrefillHref } from '@/lib/place-selection';

/**
 * Landing sections (DESIGN.md PAGE 01, DEC-070). Every statement describes something the product does today;
 * there are no statistics, prices, testimonials, partner or availability claims, and every link goes to a working
 * page. Battery health is not promoted: the app has no way yet to record the battery logs it is estimated from.
 */

function SectionIntro({ id, title, children, tone = 'light' }: { id: string; title: string; children?: React.ReactNode; tone?: 'light' | 'dark' }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className={`font-display text-display-1 font-semibold text-balance ${tone === 'dark' ? '' : 'text-slate-900'}`}>
        {title}
      </h2>
      {children && <p className={`mt-4 text-lg leading-relaxed ${tone === 'dark' ? 'text-white/80' : 'text-slate-700'}`}>{children}</p>}
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: Route,
    title: 'Route and energy',
    text: 'Distance and time come from a mapping provider; the energy your vehicle needs is calculated by code, not guessed by an assistant.',
    href: '/trips/plan',
    cta: 'Plan a trip',
  },
  {
    icon: Zap,
    title: 'Charging candidates',
    text: 'Stations near your route or a place you choose. Power, connectors and availability appear only when a source reports them.',
    href: '/stations',
    cta: 'Find charging stations',
  },
  {
    icon: Navigation,
    title: 'Your trip in progress',
    text: 'Start a planned trip, pause and resume it, and share your location while you drive. Needs a free account.',
    href: '/register',
    cta: 'Create an account',
  },
  {
    icon: LifeBuoy,
    title: 'Emergency help',
    text: 'India’s national emergency numbers one tap away, and your device location ready to read out.',
    href: '/sos',
    cta: 'Emergency help',
  },
];

export function CapabilitiesSection() {
  return (
    <section id="capabilities" aria-labelledby="capabilities-title" className="scroll-mt-20 border-t border-slate-200">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-24">
        <SectionIntro id="capabilities-title" title="One plan for the whole drive." />

        <div className="section-reveal divide-y divide-slate-200 border-y border-slate-200">
          {CAPABILITIES.map(({ icon: Icon, title, text, href, cta }) => (
            <article
              key={title}
              className="group grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 py-5 sm:gap-x-5"
            >
              <Icon className="mt-1 h-5 w-5 text-azure-700" aria-hidden="true" />
              <div>
                <h3 className="font-display text-display-3 font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-base leading-relaxed text-slate-700">{text}</p>
                <Link
                  href={href}
                  className="journey-nav mt-1 inline-flex min-h-12 items-center gap-1.5 rounded-control text-sm font-semibold text-azure-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
                >
                  {cta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-micro ease-standard motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  { title: 'Choose your places', text: 'Pick a start and a destination from search results — nothing is assumed for you.' },
  { title: 'Describe your vehicle', text: 'Battery size and charge level, from your saved vehicle or typed in. Anything you leave out stays unknown.' },
  { title: 'Review the plan', text: 'Route, energy and charging candidates, with every estimate and unknown marked as such.' },
];

export function HowItWorksSection() {
  return (
    <section id="how" aria-labelledby="how-title" className="journey-blue-band scroll-mt-20">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-24">
        <SectionIntro id="how-title" title="Three steps to a plan you can check." tone="dark" />
        <ol className="section-reveal mt-10 grid gap-8 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.title} className="border-t border-white/25 pt-5">
              <h3 className="font-display text-display-3 font-semibold">{step.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-white/80">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12">
          <ButtonLink href="/trips/plan" size="lg" variant="secondary">
            Start planning
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

const PRINCIPLES = [
  { title: 'Unknown stays unknown', text: 'If no source reports a charger as free, SafarAI says “unknown” — never “available”.' },
  { title: 'Every value has a source', text: 'Estimates are labelled as estimates, and reported data shows where and when it came from.' },
  { title: 'Code decides, AI explains', text: 'Range, energy and charging are calculated. The assistant explains the result; planning works without it.' },
  { title: 'Location on your terms', text: 'Your device location is requested only when you tap to share it.' },
];

export function PrinciplesSection() {
  return (
    <section aria-labelledby="principles-title">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-24">
        <SectionIntro id="principles-title" title="Know what’s measured." />
        <dl className="section-reveal grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="border-t border-slate-200 pt-4">
              <dt className="font-display text-lg font-semibold">{p.title}</dt>
              <dd className="mt-2 text-base leading-relaxed text-slate-700">{p.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function CopilotSection() {
  const { open } = useCopilot();
  return (
    <section aria-labelledby="copilot-title" className="border-y border-slate-200">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
        <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
          <div className="flex gap-5">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center text-azure-700 sm:flex" aria-hidden="true">
              <MessageSquareText className="h-6 w-6" />
            </span>
            <div>
              <h2 id="copilot-title" className="font-display text-display-2 font-semibold text-slate-900">
                Questions about your trip?
              </h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-700">
                Ask SafarAI in plain words. It explains your plan and says when something is not known; it never makes up
                a range or a charging stop.
              </p>
            </div>
          </div>
          <Button size="lg" variant="secondary" onClick={open}>
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            Ask SafarAI
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Example drives open the trip planner with the two names as search text; the traveler confirms each place. */
const EXAMPLE_ROUTES = [
  { from: 'Mumbai', to: 'Goa' },
  { from: 'Delhi', to: 'Jaipur' },
  { from: 'Bengaluru', to: 'Mysuru' },
  { from: 'Pune', to: 'Nashik' },
];

export function ExampleRoutesSection() {
  return (
    <section id="routes" aria-labelledby="routes-title" className="scroll-mt-20">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20 lg:py-24">
        <SectionIntro id="routes-title" title="Try a familiar drive.">
          Pick an example to start. You’ll confirm both places and add your vehicle in the planner.
        </SectionIntro>
        <ul className="section-reveal divide-y divide-slate-200 border-y border-slate-200">
          {EXAMPLE_ROUTES.map((r) => (
            <li key={`${r.from}-${r.to}`}>
              <Link
                href={wizardPrefillHref(r.from, r.to)}
                className="group flex min-h-[64px] items-center justify-between gap-4 py-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
              >
                <span className="font-display text-display-3 font-semibold text-slate-900">
                  {r.from} <span className="text-slate-400" aria-hidden="true">→</span>
                  <span className="sr-only"> to </span> {r.to}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-azure-700">
                  <span className="hidden sm:inline">Plan this drive</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-micro ease-standard motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
