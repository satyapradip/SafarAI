'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { validateRegistration, type RegistrationErrors } from '@/lib/auth-validation';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { AuthShell, AuthSwitchLink, PasswordToggle } from '@/components/auth/AuthShell';

/**
 * Create an account (DESIGN.md PAGE 02). Client checks mirror the backend's Zod rules (name ≥ 2 characters;
 * password ≥ 8 characters with an uppercase letter and a number) so mistakes are caught before submitting;
 * the server stays authoritative and its message is shown as returned. Accounts are created as TRAVELER.
 *
 * AuthProvider uses the session issued by registration immediately.
 */
type Errors = RegistrationErrors;

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting.current) return;
    setError(null);
    const errors = validateRegistration(name, password);
    setFieldErrors(errors);
    if (errors.name || errors.password) {
      const invalid = e.currentTarget.elements.namedItem(errors.name ? 'name' : 'password');
      if (invalid instanceof HTMLInputElement) invalid.focus();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await register(name, email, password);
      setPassword('');
      router.push('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not create your account. Please check your details.');
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      description="Save your vehicle and keep your trip plans together."
      footer={
        <>
          Already have an account?{' '}
          <AuthSwitchLink href="/login">
            Sign in
          </AuthSwitchLink>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Notice tone="critical" title="Registration needs attention" data-testid="register-error">
            {error}
          </Notice>
        )}

        <Field label="Name" required error={fieldErrors.name}>
          {(control) => <Input {...control} name="name" className="text-base md:text-sm" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>

        <Field label="Email" required>
          {(control) => (
            <Input {...control} name="email" className="text-base md:text-sm" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          )}
        </Field>

        <Field label="Password" required hint="At least 8 characters, with an uppercase letter and a number." error={fieldErrors.password}>
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-12 text-base md:text-sm"
              />
              <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
            </div>
          )}
        </Field>

        <div className="flex items-start gap-3 text-sm">
          <input id="registration-terms" name="terms" type="checkbox" required className="mt-1 h-5 w-5 shrink-0 accent-azure-600" />
          <div className="space-y-1 text-sm text-slate-700">
            <label htmlFor="registration-terms" className="block font-medium">I agree to the terms of service.</label>
            <p><Link href="/terms" className="text-azure-700 underline">Read the terms</Link>{' · '}<Link href="/privacy" className="text-azure-700 underline">Privacy notice</Link></p>
          </div>
        </div>

        <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
          {!isSubmitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </Button>
      </form>
    </AuthShell>
  );
}
