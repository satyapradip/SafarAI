'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { THEME_STORAGE_KEY } from '@/lib/theme';
import { cn } from '@/lib/utils';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark';
}

export function ThemeToggle({ className }: { className?: string }) {
  const isDark = useSyncExternalStore(subscribe, isDarkTheme, () => false);

  function toggleTheme() {
    const root = document.documentElement;
    const next = isDarkTheme() ? 'light' : 'dark';
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      delete root.dataset.themeOverride;
    } catch {
      root.dataset.themeOverride = next;
    }
    root.dataset.theme = next;
  }

  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={isDark}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
      className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-full text-slate-700 transition-colors duration-micro ease-standard hover:bg-slate-100 hover:text-slate-900 sm:h-10 sm:w-10', className)}
    >
      <Moon aria-hidden="true" className="h-[19px] w-[19px] dark:hidden" />
      <Sun aria-hidden="true" className="hidden h-[19px] w-[19px] dark:block" />
    </button>
  );
}
