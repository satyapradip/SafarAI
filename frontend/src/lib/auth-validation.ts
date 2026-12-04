/**
 * Client checks for registration, mirroring the backend's Zod rules (name ≥ 2 characters; password ≥ 8
 * characters with an uppercase letter and a number). The server stays authoritative.
 */
export type RegistrationErrors = Partial<Record<'name' | 'password', string>>;

export function validateRegistration(name: string, password: string): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (name.trim().length < 2) errors.name = 'Enter at least 2 characters.';
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  else if (!/[A-Z]/.test(password)) errors.password = 'Include at least one uppercase letter (A–Z).';
  else if (!/[0-9]/.test(password)) errors.password = 'Include at least one number (0–9).';
  return errors;
}
