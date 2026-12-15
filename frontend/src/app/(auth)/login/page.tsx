'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { AuthShell, AuthSwitchLink, PasswordToggle } from '@/components/auth/AuthShell';
import { DEMO_SIGN_IN_ENABLED } from '@/lib/demo-access';
import { postSignInPath } from '@/lib/auth-routes';

/**
 * Sign in (DESIGN.md PAGE 02). Credentials go to the existing auth API through AuthProvider; the server's error
 * message is shown as returned. The demo account exists in development builds only (DOCS/PAGES.md §8).
 */
export default function LoginPage() {
  const router = useRouter();
  const { login, loginAsDemoTraveler, logout, logoutUnconfirmed } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [retryingLogout, setRetryingLogout] = useState(false);
  const [isDemoSubmitting, setIsDemoSubmitting] = useState(false);

  const handleDemoExplorerLogin = async () => {
    setError(null);
    if (submitting.current) return;
    submitting.current = true;
    setIsDemoSubmitting(true);
    try {
      await loginAsDemoTraveler();
      setPassword('');
      router.push(postSignInPath(window.location.search));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not sign in to the demo account. Please try again.');
      submitting.current = false;
      setIsDemoSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setError(null);
    submitting.current = true;
    setIsSubmitting(true);
    try {
      await login(email, password);
      // Back to the protected page that sent the traveler here (same-origin paths only), else the dashboard.
      setPassword('');
      router.push(postSignInPath(window.location.search));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid email or password. Please check your details.');
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to SafarAI"
      description="You’ll stay signed in on this browser until you sign out or go 24 hours without activity."
      footer={
        <>
          New to SafarAI?{' '}
          <AuthSwitchLink href="/register">
            Create an account
          </AuthSwitchLink>
        </>
      }
    >
      {/* Demo sign-in: development builds only, labelled as such (DOCS/PAGES.md §8) */}
      {DEMO_SIGN_IN_ENABLED && (
        <div data-testid="demo-sign-in" className="mb-8 rounded-card border border-dashed border-slate-300 bg-surface-subtle p-4">
          <p className="text-sm font-semibold text-slate-900">Development demo account</p>
          <p className="mt-1 text-sm text-slate-700">
            Signs in to the seeded development account. Its data is demo seed data, not real trips. Not available in
            production.
          </p>
          <Button variant="secondary" className="mt-3 w-full" onClick={handleDemoExplorerLogin} isLoading={isDemoSubmitting} disabled={isSubmitting}>
            Use the demo account
          </Button>
        </div>
      )}

      {logoutUnconfirmed && (
        <Notice tone="warning" title="Server sign-out is unconfirmed" actions={
          <Button type="button" isLoading={retryingLogout} onClick={async () => {
            setRetryingLogout(true);
            try { await logout(); } finally { setRetryingLogout(false); }
          }}>Retry sign-out</Button>
        }>
          This page has cleared your account. Reconnect and retry to finish signing out on the server.
        </Notice>
      )}
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Notice tone="critical" title="Could not sign in" data-testid="login-error">
            {error}
          </Notice>
        )}

        <Field label="Email" required>
          {(control) => (
            <Input {...control} name="email" className="text-base md:text-sm" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          )}
        </Field>

        <Field label="Password" required>
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-12 text-base md:text-sm"
              />
              <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
            </div>
          )}
        </Field>

        <Link href="/forgot-password" className="inline-flex min-h-10 items-center text-sm font-semibold">Forgot password?</Link>
        <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting} disabled={isDemoSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
          {!isSubmitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </Button>
      </form>
    </AuthShell>
  );
}
