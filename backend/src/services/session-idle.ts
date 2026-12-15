/** Expiry is enforced on both token types. Old tokens only have iat. */
export const SESSION_IDLE_MS = 24 * 60 * 60 * 1000;

export function idleDeadlineMs(claims: { iat: number; idleUntil?: number }): number {
  const limit = Math.round(claims.iat * 1000) + SESSION_IDLE_MS;
  return Math.min(claims.idleUntil ?? limit, limit);
}
