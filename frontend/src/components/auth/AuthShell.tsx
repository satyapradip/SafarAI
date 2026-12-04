import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Brand } from '@/components/shared/Brand';
import { ThemeToggle } from '@/components/shared/ThemeToggle';

/**
 * Layout for sign-in and registration (DESIGN.md PAGE 02): the form on the warm canvas and, from lg, a calm
 * obsidian panel stating what SafarAI does. No imagery, statistics or claims beyond what the product does.
 */
const POINTS = [
  'Route, energy and charging calculated from your vehicle facts',
  'Charger availability shown only when a source reports it',
  'Emergency numbers one tap away on every trip',
];

export function AuthShell({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    // The page is the main landmark (auth pages render without the app shell).
    <main id="main-content" className="grid min-h-screen bg-canvas lg:grid-cols-[1fr_minmax(0,0.9fr)]">
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-display-2 font-semibold text-slate-900">{title}</h1>
          <p className="mt-2 text-base text-slate-700">{description}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-8 text-sm text-slate-700">{footer}</div>
        </div>
      </div>

      <aside aria-label="About SafarAI" className="hidden flex-col justify-between bg-obsidian p-12 text-white lg:flex">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-cyan-500">EV journey intelligence</p>
        <div>
          <p className="max-w-md font-display text-display-2 font-semibold text-balance">Plan the road. Understand the journey.</p>
          <ul className="mt-10 space-y-5">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-base text-slate-200">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-500" aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-slate-400">SafarAI never shows estimated or unknown data as confirmed.</p>
      </aside>
    </main>
  );
}

/** Password input with a show/hide toggle; the toggle is a real button with a state-reflecting name. */
export function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Show password"
      aria-pressed={shown}
      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-control text-slate-500 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500"
    >
      {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
