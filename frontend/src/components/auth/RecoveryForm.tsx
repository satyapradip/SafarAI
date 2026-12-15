'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { AuthShell, PASSWORD_HINT, PasswordToggle } from '@/components/auth/AuthShell';
import { Field, Input } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { apiClient } from '@/lib/api-client';

export function RecoveryForm({ reset = false }: { reset?: boolean }) {
  const token = useRef('');
  const busy = useRef(false);
  const [available, setAvailable] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!reset || !window.location.hash) return;
    const fragment = window.location.hash.slice(1);
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (/^[A-Za-z0-9_-]{43}$/.test(fragment)) {
      token.current = fragment;
      setAvailable(true);
    }
  }, [reset]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || done || (reset && !token.current)) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      const response = await apiClient<{ message: string }>(reset ? '/auth/reset-password' : '/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(reset ? { token: token.current, password: value } : { email: value.trim() }),
      });
      if (!response?.message) throw new Error('Your request could not be confirmed. Please try again.');
      setDone(true);
      setValue('');
      token.current = '';
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not complete your request. Please try again.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <AuthShell title={reset ? 'Choose a new password' : 'Forgot your password?'}
    description={reset ? 'Use the link from your recovery email.' : 'Enter the email address you use to sign in.'}
    footer={<Link href="/login" className="font-semibold">Back to sign in</Link>}>
    {done ? <Notice tone="positive" title={reset ? 'Password changed' : 'Request received'}>
      {reset ? 'Sign in with your new password.' : 'If your account is eligible, check your inbox for a recovery link.'}
    </Notice> : reset && !available ? <Notice title="Recovery link required">
      Open the link in your email, or <Link href="/forgot-password">request another link</Link>.
    </Notice> : <form onSubmit={submit} className="space-y-5">
      {error && <Notice title="Could not complete recovery" tone="critical">{error}</Notice>}
      <Field label={reset ? 'New password' : 'Email'} required hint={reset ? PASSWORD_HINT : undefined}>
        {(control) => (
          <div className="relative">
            <Input {...control} type={reset ? (shown ? 'text' : 'password') : 'email'}
              className={reset ? 'pr-12' : undefined} autoComplete={reset ? 'new-password' : 'email'}
              maxLength={reset ? 256 : 255} minLength={reset ? 8 : undefined} value={value}
              onChange={(event) => setValue(event.target.value)} />
            {reset && <PasswordToggle shown={shown} onToggle={() => setShown(current => !current)} />}
          </div>
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" isLoading={pending} disabled={pending}>
        {reset ? 'Change password' : 'Request recovery email'}
        {!pending && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
      </Button>
    </form>}
  </AuthShell>;
}
