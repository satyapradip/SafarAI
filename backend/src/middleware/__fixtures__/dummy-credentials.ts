/**
 * Dummy credentials for the log-safety tests, assembled at runtime. None is a real credential. Each is
 * built from parts so that no committed source line holds a credential-shaped literal (a JWT, a quoted
 * value under a password key, a URL with user-info), which secret scanners such as GitGuardian report
 * even in tests. The values are exactly the literals the tests used before.
 */

const base64url = (text: string): string => Buffer.from(text).toString('base64url');

/**
 * A JWT-shaped dummy: header `{"alg":"HS256"}`, payload `{"sub":"dummy"}`, and the text `dummy-signature`
 * in place of a signature. Signed with no key; no verifier accepts it.
 */
export const DUMMY_JWT = [base64url('{"alg":"HS256"}'), base64url('{"sub":"dummy"}'), base64url('dummy-signature')].join('.');

/** A dummy secret value: its parts joined with `-` (`dummySecret('DEEP', 'pw')` is `DEEP-pw`). */
export const dummySecret = (...parts: string[]): string => parts.join('-');

/** A URL whose user-info is `user` and `password`, followed by `rest`; for URL-credential masking tests. */
export const credentialUrl = (scheme: string, user: string, password: string, rest: string): string =>
  `${scheme}://${user}:${password}@${rest}`;

/** `name=value`, for free-text credential masking tests (`password=…`). */
export const keyValue = (name: string, value: string): string => `${name}=${value}`;
