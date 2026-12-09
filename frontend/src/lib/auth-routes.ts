/**
 * Signed-in-only pages (DOCS/PAGES.md §3.3, DEC-062). These pages show or change account data, so a signed-out
 * visitor is sent to sign in and brought back afterwards. The backend stays authoritative: every account endpoint
 * requires a valid access token whatever the frontend does.
 *
 * Deliberately NOT protected (they work for guests today and must keep working):
 * - `/sos`: emergency numbers are never put behind a sign-in.
 * - `/trips/plan`, `/routes/planner`, `/trips/[id]`: guest planning (the landing journey starter opens the wizard).
 * - `/stations`, `/stations/[id]`: the public charger directory. Recording a slot hold (`/book`) is protected.
 */
export const PROTECTED_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/dashboard(\/|$)/,
  /^\/battery(\/|$)/,
  // My Trips only: /trips/plan and /trips/[id] stay public for guest planning.
  /^\/trips\/?$/,
  /^\/trips\/[^/]+\/summary(\/|$)/,
  /^\/profile(\/|$)/,
  /^\/stations\/bookings\/?$/,
  /^\/stations\/[^/]+\/book(\/|$)/,
  /^\/fleet(\/|$)/,
  /^\/admin(\/|$)/,
];

/** Whether the page at `pathname` needs a signed-in traveler. */
export function isProtectedRoute(pathname: string | null | undefined): boolean {
  const path = (pathname ?? '').split(/[?#]/)[0];
  return PROTECTED_ROUTE_PATTERNS.some((pattern) => pattern.test(path));
}

/**
 * The `next` value of a sign-in link, accepted only as a same-origin path: it must start with one `/`, must not
 * start with `//` or `/\` (protocol-relative URLs to another host), and must not contain a scheme, backslash or
 * control character. Anything else is refused (null), so a crafted link cannot send a traveler off-site after
 * signing in.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (typeof next !== 'string') return null;
  const value = next.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(value) || /^\/[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  // Never send a traveler back to the sign-in or registration pages themselves.
  if (/^\/(login|register)(\/|\?|#|$)/.test(value)) return null;
  return value;
}

/** The sign-in link for a protected page: `/login?next=<path and query>`. */
export function loginHrefFor(pathname: string, search = ''): string {
  const target = safeNextPath(`${pathname}${search}`);
  return target ? `/login?next=${encodeURIComponent(target)}` : '/login';
}

/** Where to go after signing in: the requested page when it is safe, otherwise the dashboard. */
export function postSignInPath(search: string | null | undefined): string {
  const params = new URLSearchParams(search ?? '');
  return safeNextPath(params.get('next')) ?? '/dashboard';
}
