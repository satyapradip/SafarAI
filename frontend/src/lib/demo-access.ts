/**
 * One-click demo sign-in is a development convenience, never a production feature (DOCS/PAGES.md §8, and the
 * /login row of the migration table: "Remove the one-click demo explorer from production").
 *
 * `next build` runs with NODE_ENV=production and inlines it, so the demo entry and the seeded demo password are
 * compiled out of production bundles.
 */
export const DEMO_SIGN_IN_ENABLED = process.env.NODE_ENV !== 'production';

/** The seeded development password (backend demo seed); null in production builds. */
export const DEMO_SEED_PASSWORD: string | null = process.env.NODE_ENV === 'production' ? null : 'Password123!';

export const DEMO_SIGN_IN_UNAVAILABLE = 'Demo sign-in is not available in this environment.';
