import { isIPv6 } from 'node:net';
import type { Request } from 'express';
import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import type { ApiErrorResponse } from '@safarai/types';

/**
 * Per-endpoint rate limits (R1-D). Each sensitive endpoint has its own budget instead of one global limit.
 *
 * The key is the verified user (`req.user`, set only by the authentication middleware from a valid token)
 * when the limiter runs after authentication, otherwise the client IP. A user id or role in the request
 * body, query or headers is never part of the key. `req.ip` comes from the socket unless TRUST_PROXY_HOPS
 * is configured, so a client cannot pick its own key with X-Forwarded-For.
 *
 * The store is express-rate-limit's in-memory store: per process. Running more than one instance needs a
 * shared store (the project has no Redis rate-limit store dependency yet).
 */
export interface RateLimitPolicy {
  /** Stable name, used in logs. */
  name: string;
  windowMs: number;
  limit: number;
}

const MINUTE = 60 * 1000;

export const RATE_LIMIT_POLICIES = {
  /** Password guessing: per IP. */
  login: { name: 'login', windowMs: 15 * MINUTE, limit: 10 },
  /** Account creation (each costs an argon2 hash): per IP. */
  register: { name: 'register', windowMs: 60 * MINUTE, limit: 5 },
  recoveryRequest: { name: 'recoveryRequest', windowMs: 15 * MINUTE, limit: 5 },
  recoveryReset: { name: 'recoveryReset', windowMs: 15 * MINUTE, limit: 10 },
  /** Token refresh: per IP (the refresh cookie is not a verified identity until it is checked). */
  refresh: { name: 'refresh', windowMs: 15 * MINUTE, limit: 30 },
  /** SOS incident recording: per user. Generous, so a real emergency retry is never blocked. */
  sos: { name: 'sos', windowMs: 10 * MINUTE, limit: 10 },
  /** Copilot (paid LLM calls): per user, or per IP for a guest. */
  copilot: { name: 'copilot', windowMs: 10 * MINUTE, limit: 20 },
  /** Route and energy planning (routing and elevation providers): per user or IP. */
  planning: { name: 'planning', windowMs: 10 * MINUTE, limit: 30 },
  /** Itinerary planning (routing, weather and LLM): per user or IP. */
  itinerary: { name: 'itinerary', windowMs: 10 * MINUTE, limit: 20 },
  /** Corridor weather / places / safety lookups (external providers): per user or IP. */
  corridorLookup: { name: 'corridorLookup', windowMs: 10 * MINUTE, limit: 60 },
  /** Live trip start and lifecycle changes: per user. */
  liveTripLifecycle: { name: 'liveTripLifecycle', windowMs: 10 * MINUTE, limit: 60 },
  /**
   * Live trip location posts: per user. The service already stores at most one fix per 5 s per trip; this only
   * caps abusive request volume (a well-behaved client sends about 12 per minute).
   */
  liveTripLocation: { name: 'liveTripLocation', windowMs: MINUTE, limit: 30 },
} as const satisfies Record<string, RateLimitPolicy>;

/**
 * One key per client address. An IPv6 client is keyed by its /64 prefix, since a single host can usually
 * use any address in its /64 and would otherwise get a fresh budget per address.
 */
export function clientAddressKey(ip: string | undefined): string {
  if (!ip) return 'ip:unknown';
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return `ip:${mapped[1]}`;
  if (!isIPv6(ip)) return `ip:${ip}`;
  const [head, tail = ''] = ip.split('::');
  const headGroups = head ? head.split(':') : [];
  const tailGroups = ip.includes('::') && tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...headGroups, ...Array(8 - headGroups.length - tailGroups.length).fill('0'), ...tailGroups]
    : headGroups;
  return `ip6:${groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** Rate-limit key: the verified user when present, otherwise the client address. */
export function rateLimitKey(req: Request): string {
  return req.user?.sub ? `user:${req.user.sub}` : clientAddressKey(req.ip);
}

export function createRateLimiter(policy: RateLimitPolicy): RateLimitRequestHandler {
  return rateLimit({
    windowMs: policy.windowMs,
    limit: policy.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: rateLimitKey,
    handler: (_req, res) => {
      // A fixed body: no key, policy internals or stack reach the client.
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please wait before trying again.',
          timestamp: new Date().toISOString(),
        },
      };
      res.status(429).json(body);
    },
  });
}

export const rateLimiters: Record<keyof typeof RATE_LIMIT_POLICIES, RateLimitRequestHandler> = {
  login: createRateLimiter(RATE_LIMIT_POLICIES.login),
  recoveryRequest: createRateLimiter(RATE_LIMIT_POLICIES.recoveryRequest),
  recoveryReset: createRateLimiter(RATE_LIMIT_POLICIES.recoveryReset),
  register: createRateLimiter(RATE_LIMIT_POLICIES.register),
  refresh: createRateLimiter(RATE_LIMIT_POLICIES.refresh),
  sos: createRateLimiter(RATE_LIMIT_POLICIES.sos),
  copilot: createRateLimiter(RATE_LIMIT_POLICIES.copilot),
  planning: createRateLimiter(RATE_LIMIT_POLICIES.planning),
  itinerary: createRateLimiter(RATE_LIMIT_POLICIES.itinerary),
  corridorLookup: createRateLimiter(RATE_LIMIT_POLICIES.corridorLookup),
  liveTripLifecycle: createRateLimiter(RATE_LIMIT_POLICIES.liveTripLifecycle),
  liveTripLocation: createRateLimiter(RATE_LIMIT_POLICIES.liveTripLocation),
};
