'use client';

import React from 'react';
import { LogIn, RefreshCw } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/empty-state';
import { ACCOUNT_FAILURE_COPY, accountLoadFailure } from '@/lib/account-errors';

interface AccountLoadErrorProps {
  error: unknown;
  onRetry: () => void;
  /** What failed, e.g. "Your vehicles"; replaces the generic title for retryable failures. */
  subject?: string;
  headingLevel?: 'h2' | 'h3';
  className?: string;
  'data-testid'?: string;
}

/**
 * A failed account read. An expired session offers "Sign in again" (ending the page session hands the page to
 * RequireAuth, which sends the traveler to /login?next=<this page>); any other failure offers a retry.
 */
export function AccountLoadError({ error, onRetry, subject, headingLevel = 'h2', className, ...rest }: AccountLoadErrorProps) {
  const { logout } = useAuth();
  const failure = accountLoadFailure(error);
  const copy = ACCOUNT_FAILURE_COPY[failure];
  const title = failure !== 'SESSION_EXPIRED' && subject ? `${subject} could not be loaded` : copy.title;

  return (
    <ErrorState
      title={title}
      description={copy.body}
      headingLevel={headingLevel}
      className={className}
      data-testid={rest['data-testid'] ?? `account-error-${failure.toLowerCase()}`}
      actions={
        failure === 'SESSION_EXPIRED' ? (
          <Button variant="primary" onClick={() => void logout()}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign in again
          </Button>
        ) : (
          <Button variant="secondary" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </Button>
        )
      }
    />
  );
}
