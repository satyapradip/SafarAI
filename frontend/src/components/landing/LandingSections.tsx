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

function SectionIntro({ id, eyebrow, title, children, tone = 'light' }: { id: string; eyebrow: string; title: string; children?: React.ReactNode; tone?: 'light' | 'dark' }) {
  return (
    <div className="max-w-2xl">
      <p className={tone === 'dark' ? 'text-xs font-semibold uppercase tracking-[0.08em] text-cyan-500' : 'text-xs font-semibold uppercase tracking-[0.08em] text-azure-700'}>
        {eyebrow}
      </p>
      <h2 id={id} className={`mt-3 font-display text-display-1 font-semibold text-balance ${tone === 'dark' ? 'text-white' : 'text-slate-900'}`}>
        {title}
      </h2>
      {children && <p className={`mt-4 text-lg leading-relaxed ${tone === 'dark' ? 'text-white/80' : 'text-slate-700'}`}>{children}</p>}
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: Route,
    accent: 'bg-azure-50 text-azure-700',
    title: 'Route and energy',
    text: 'Distance and time come from a mapping provider; the energy your vehicle needs is calculated by code, not guessed by an assistant.',
    href: '/trips/plan',
    cta: 'Plan a trip',
  },
  {
    icon: Zap,
    accent: 'bg-emerald-50 text-emerald-700',
    title: 'Charging candidates',
    text: 'Stations near your route or a place you choose. Power, connectors and availability appear only when a source reports them.',
    href: '/stations',
    cta: 'Find charging stations',
  },
  {
    icon: Navigation,
    accent: 'bg-amber-50 text-amber-700',
    title: 'Your trip in progress',
    text: 'Start a planned trip, pause and resume it, and share your location while you drive. Needs a free account.',
    href: '/register',
    cta: 'Create an account',
  },
  {
    icon: LifeBuoy,
    accent: 'bg-crimson-50 text-crimson-700',
    title: 'Emergency help',
    text: 'India’s national emergency numbers one tap away, and your device location ready to read out.',
    href: '/sos',
    cta: 'Emergency help',
  },
];

export function CapabilitiesSection() {
  return (
    <section id="capabilities" aria-labelledby="capabilities-title" className="scroll-mt-20 border-t border-slate-200 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionIntro id="capabilities-title" eyebrow="What SafarAI does" title="One plan for the whole drive.">
          Check the route, battery estimate and charging options before you leave.
        </SectionIntro>

        <div className="section-reveal mt-14 grid gap-4 sm:grid-cols-2">
          {CAPABILITIES.map(({ icon: Icon, accent, title, text, href, cta }) => (
            <article
              key={title}
              className="group flex flex-col rounded-panel border border-slate-200 border-l-4 border-l-action bg-surface p-6 transition-shadow duration-card ease-standard hover:shadow-raised sm:p-8"
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-control ${accent}`} aria-hidden="true">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-5 font-display text-display-3 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 flex-1 text-base leading-relaxed text-slate-700">{text}</p>
              <Link
                href={href}
                className="mt-5 inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-control text-sm font-semibold text-azure-700 hover:text-azure-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
              >
                {cta}
                <ArrowRight className="h-4 w-4 transition-transform duration-micro ease-standard motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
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
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionIntro id="how-title" eyebrow="How it works" title="Three steps to a plan you can check." />
        <ol className="section-reveal mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative border-t border-slate-300 pt-6">
              <span className="absolute -top-px left-0 h-0.5 w-12 bg-gradient-to-r from-azure-600 to-cyan-500" aria-hidden="true" />
              <span className="font-mono text-sm text-slate-500" aria-hidden="true">
                0{i + 1}
              </span>
              <h3 className="mt-3 font-display text-display-3 font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-slate-700">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12">
          <ButtonLink href="/trips/plan" size="lg">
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
    <section aria-labelledby="principles-title" className="relative overflow-hidden bg-obsidian">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SectionIntro id="principles-title" eyebrow="Truthful by design" title="A journey planner that never pretends." tone="dark" />
        <dl className="mt-14 grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="border-l-2 border-cyan-500 pl-5">
              <dt className="font-display text-display-3 font-semibold text-white">{p.title}</dt>
              <dd className="mt-2 text-base leading-relaxed text-slate-200">{p.text}</dd>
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
    <section aria-labelledby="copilot-title">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid items-center gap-8 rounded-panel border border-slate-200 bg-surface p-6 sm:p-10 lg:grid-cols-[1fr_auto]">
          <div className="flex gap-5">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-control bg-azure-600 text-white sm:flex" aria-hidden="true">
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
    <section id="routes" aria-labelledby="routes-title" className="scroll-mt-20 border-t border-slate-200 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <SectionIntro id="routes-title" eyebrow="Example routes" title="Try a familiar drive.">
          Each example opens the trip planner with both places filled in as search text. You confirm each place and add
          your vehicle before anything is calculated.
        </SectionIntro>
        <ul className="mt-12 divide-y divide-slate-200 border-y border-slate-200">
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
