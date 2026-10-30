import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge taught the design-token names from tailwind.config.ts, so a page override such as
 * `rounded-2xl` or `shadow-sm` replaces a primitive's `rounded-control` or `shadow-raised` instead of both being
 * applied (custom utilities are emitted later in the CSS and would otherwise win).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      borderRadius: ['badge', 'control', 'card', 'panel', 'pill'],
    },
    classGroups: {
      shadow: [{ shadow: ['xs', 'hairline', 'raised', 'overlay', 'neo', 'neo-sm', 'neo-lg', 'soft-float', 'embossed-icon'] }],
      duration: [{ duration: ['micro', 'card', 'drawer'] }],
      ease: [{ ease: ['standard'] }],
    },
  },
});

/**
 * Merges Tailwind classes safely with clsx and twMerge
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
