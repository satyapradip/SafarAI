import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import mountains from '@/assets/drives/himalayas.webp';
import desert from '@/assets/drives/rajasthan.webp';
import sea from '@/assets/drives/coast.webp';
import { RouteIllustration } from './RouteIllustration';
import { ArrowRight, LifeBuoy, Navigation, Route, Zap } from 'lucide-react';
import { AskCopilotButton } from './AskCopilotButton';
import { ButtonLink } from '@/components/ui/button';
import { wizardPrefillHref } from '@/lib/place-selection';

/**
 * Landing sections (DESIGN.md PAGE 01, DEC-070). Every statement describes something the product does today;
 * there are no statistics, prices, testimonials, partner or availability claims, and every link goes to a working
 * page. Battery health is not promoted: the app has no way yet to record the battery logs it is estimated from.
 */

function SectionIntro({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="font-display text-display-1 font-semibold text-balance text-slate-900">
        {title}
      </h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-slate-700">{children}</p>}
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: Route,
    title: 'Route and energy',
    text: 'See routed distance, driving time and an energy estimate for the vehicle you enter.',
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
    text: 'Start a planned trip, pause and resume it, and share your location while you drive. Sign in to use Live Trip.',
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
        <div>
          <SectionIntro id="capabilities-title" title="One plan for the whole drive." />
          <RouteIllustration />
        </div>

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
  { title: 'Set your route', text: 'Choose your starting point and destination from the search results.' },
  { title: 'Add your EV', text: 'Select a saved vehicle or enter its battery size and current charge.' },
  { title: 'Review the drive', text: 'Check the estimated arrival charge and compare nearby chargers.' },
];

export function HowItWorksSection() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20 border-t border-slate-200 bg-surface-subtle">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <SectionIntro id="how-title" title="How it works" />
        <ol className="section-reveal mt-8 grid md:mt-12 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="route-step relative grid grid-cols-[auto_1fr] gap-x-4 pb-8 last:pb-0 md:block md:pb-0 md:pr-8">
              <span aria-hidden="true" className="relative z-10 grid h-10 w-10 place-items-center rounded-full border border-slate-300 bg-surface font-display font-semibold tabular-nums text-azure-700">
                {index + 1}
              </span>
              <div className="pt-1 md:pt-5">
                <h3 className="font-display text-display-3 font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 max-w-sm text-base leading-relaxed text-slate-700">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <ButtonLink href="/trips/plan" size="lg" className="mt-8 w-full sm:w-auto md:mt-10">
          Start planning
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </ButtonLink>
      </div>
    </section>
  );
}

export function CopilotSection() {
  return (
    <section aria-labelledby="copilot-title" className="border-y border-slate-200">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
        <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <h2 id="copilot-title" className="font-display text-display-2 font-semibold text-slate-900">
              Questions about your trip?
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-700">
              Ask about your route, charging options or travel costs. Open a saved trip for advice about that drive.
            </p>
          </div>
          <AskCopilotButton />
        </div>
      </div>
    </section>
  );
}

/** Example drives open the trip planner with the two names as search text; the traveler confirms each place. */
const EXAMPLE_ROUTES = [
  { from: 'Srinagar', to: 'Sonamarg', image: mountains, region: 'Himalayas' },
  { from: 'Jodhpur', to: 'Jaisalmer', image: desert, region: 'Rajasthan' },
  { from: 'Panaji', to: 'Palolem', image: sea, region: 'Goa' },
];

export function ExampleRoutesSection() {
  return (
    <section id="routes" aria-labelledby="routes-title" className="mx-auto max-w-7xl scroll-mt-10 px-5 py-16 sm:px-8 lg:py-24">
      <SectionIntro id="routes-title" title="Scenic drives">
        Pick a drive, then confirm both places and choose your vehicle in the planner.
      </SectionIntro>
      <ul className="section-reveal mt-8 grid gap-5 md:grid-cols-3">
        {EXAMPLE_ROUTES.map(r => (
          <li key={r.region}>
            <Link href={wizardPrefillHref(r.from, r.to)}
              className="scenic-link group relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-panel bg-obsidian p-5 text-white lg:min-h-96">
              <Image src={r.image} alt="" fill sizes="(max-width: 767px) 100vw, 410px" className={r.image === desert ? "-z-20 object-cover object-[12%_50%]" : "-z-20 object-cover object-[67%_50%]"} />
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
              <span className="font-serif text-3xl">{r.region}</span>
              <span className="mt-2 flex items-center gap-2 text-sm">
                {r.from} <ArrowRight aria-hidden="true" size={16} />
                <span className="sr-only">to</span> {r.to}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
