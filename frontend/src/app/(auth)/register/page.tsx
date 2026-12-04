'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { validateRegistration, type RegistrationErrors } from '@/lib/auth-validation';
import { useAuth } from '@/providers/AuthProvider';
import { UserDto } from '@safarai/types';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { AuthShell, PasswordToggle } from '@/components/auth/AuthShell';

/**
 * Create an account (DESIGN.md PAGE 02). Client checks mirror the backend's Zod rules (name ≥ 2 characters;
 * password ≥ 8 characters with an uppercase letter and a number) so mistakes are caught before submitting;
 * the server stays authoritative and its message is shown as returned. Accounts are created as TRAVELER.
 *
 * After the account is created the session is established through AuthProvider.login, so the app knows who is
 * signed in immediately (previously the token was stored but the signed-in user was not, until a reload).
 */
type Errors = RegistrationErrors;

export default function RegisterPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const errors = validateRegistration(name, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      await apiClient<{ user: UserDto; accessToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), email: normalizedEmail, password, role: 'TRAVELER' }),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not create your account. Please check your details.');
      setIsSubmitting(false);
      return;
    }

    try {
      await login(normalizedEmail, password);
      router.push('/dashboard');
    } catch {
      // The account exists; only the automatic sign-in failed.
      router.push('/login');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      description="Plan EV and road trips with route, energy and charging checks you can trust."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-azure-700 underline-offset-2 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Notice tone="critical" title="Could not create your account" data-testid="register-error">
            {error}
          </Notice>
        )}

        <Field label="Name" required error={fieldErrors.name}>
          {(control) => <Input {...control} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>

        <Field label="Email" required>
          {(control) => (
            <Input {...control} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          )}
        </Field>

        <Field label="Password" required hint="At least 8 characters, with an uppercase letter and a number." error={fieldErrors.password}>
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-12"
              />
              <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
            </div>
          )}
        </Field>

        <div className="flex items-start gap-3 rounded-control border border-slate-200 bg-surface-subtle p-3">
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
