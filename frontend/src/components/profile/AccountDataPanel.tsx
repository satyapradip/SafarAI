'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccountPrivacyDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { formatRecordedDate } from '@/lib/dashboard';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';

export function AccountDataPanel({ userId }: { userId: string }) {
  const [confirming, setConfirming] = useState(false);
  const client = useQueryClient();
  const key = ['account', userId, 'privacy'];
  const privacy = useQuery({ queryKey: key, queryFn: ({ signal }) => apiClient<AccountPrivacyDto>('/auth/me/privacy', { signal }) });
  const submit = useMutation({
    mutationFn: () => apiClient<AccountPrivacyDto>('/auth/me/privacy/deletion', { method: 'POST' }),
    onSuccess: (data) => { client.setQueryData(key, data); setConfirming(false); },
  });

  return (
    <section id="account-data" aria-labelledby="account-data-title" className="rounded-card border border-slate-200 bg-surface p-6">
      <h2 id="account-data-title" className="font-display text-xl font-semibold">Privacy and account data</h2>
      <p className="mt-2 text-sm text-slate-700">Review the <Link href="/privacy" className="font-semibold text-azure-700 underline">privacy notice</Link> for details on account data and deletion.</p>
      {privacy.isPending && <LoadingState label="Loading privacy settings…" />}
      {privacy.isError && <AccountLoadError error={privacy.error} onRetry={() => void privacy.refetch()} subject="Privacy settings" />}
      {privacy.data?.deletionRequestedAt && <p role="status" className="mt-4 font-medium">Deletion requested on {formatRecordedDate(privacy.data.deletionRequestedAt)}. Your request is awaiting review.</p>}
      {privacy.isSuccess && !privacy.data.deletionRequestedAt && (
        <div className="mt-4 space-y-3">
          {confirming ? (
            <>
              <p className="text-sm">This sends a request to review deletion of your account and its data. Your account remains usable while the request is pending.</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" isLoading={submit.isPending} onClick={() => submit.mutate()}>Submit deletion request</Button>
                <Button variant="secondary" disabled={submit.isPending} onClick={() => { submit.reset(); setConfirming(false); }}>Cancel</Button>
              </div>
              {submit.isError && <p role="alert" className="text-sm text-crimson-700">Your request could not be saved. Please try again.</p>}
            </>
          ) : <Button variant="secondary" onClick={() => setConfirming(true)}>Request account deletion</Button>}
        </div>
      )}
    </section>
  );
}
