'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BatteryCharging, History, LogOut, ShieldCheck } from 'lucide-react';
import type { UserDto, VehicleDto } from '@safarai/types';
import { useAuth } from '@/providers/AuthProvider';
import { apiClient } from '@/lib/api-client';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { AccountLoadError } from '@/components/account/AccountLoadError';
import { VehicleList } from '@/components/profile/VehicleList';
import { GarageVehicleForm, ProfileNameForm, RemoveVehicleForm } from '@/components/profile/AccountSetupForms';
import { formatRecordedDate, sectionState } from '@/lib/dashboard';
import { profileView } from '@/lib/profile';
import { vehicleProfiles } from '@/lib/vehicles';
import { AccountDataPanel } from '@/components/profile/AccountDataPanel';

/**
 * Profile (DOCS/PAGES.md §5.16, §5.5, DEC-069). Signed-in only. Data: `GET /auth/me` (fresh, not the copy held by
 * AuthProvider) and `GET /vehicles`. Account and garage writes use the signed-in user's API session.
 */
export default function ProfilePage() {
  const { user, logout } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [garageAction, setGarageAction] = useState<{ mode: 'add' | 'edit' | 'remove'; id?: string } | null>(null);

  const meQuery = useQuery({
    queryKey: ['account', userId, 'me'],
    queryFn: () => apiClient<UserDto>('/auth/me'),
    enabled: userId !== null,
  });
  const vehiclesQuery = useQuery({
    queryKey: ['account', userId, 'vehicles'],
    queryFn: () => apiClient<VehicleDto[]>('/vehicles'),
    enabled: userId !== null,
  });
  const ownedVehicles = (vehiclesQuery.data ?? []).filter((vehicle) => vehicle.userId === userId);
  const vehicles = vehicleProfiles(ownedVehicles);
  const selected = ownedVehicles.find((vehicle) => vehicle.id === garageAction?.id);
  const finishGarageWrite = () => {
    setGarageAction(null);
    void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes('vehicles') });
  };

  const signOut = async () => {
    setSigningOut(true);
    await logout();
    // Nothing of this account stays in the page cache for the next person at this browser.
    queryClient.removeQueries({ queryKey: ['account', userId] });
    queryClient.removeQueries({ queryKey: ['dashboard', userId] });
    router.replace('/login');
  };

  const profile = meQuery.data ? profileView(meQuery.data) : null;

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Account" title="Profile" description="Your account, the vehicles on it and this browser’s session." />

      <section aria-labelledby="account-heading" aria-busy={meQuery.isPending} data-testid="profile-account">
        <h2 id="account-heading" className="sr-only">
          Account details
        </h2>
        {meQuery.isPending && <LoadingState label="Loading your account…" className="min-h-[12rem] rounded-card border border-slate-200 bg-surface" />}
        {meQuery.isError && <AccountLoadError error={meQuery.error} onRetry={() => void meQuery.refetch()} subject="Your account details" />}
        {profile && (
          <div className="rounded-card border border-slate-200 bg-surface p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <span
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-pill bg-azure-50 font-display text-2xl font-semibold text-azure-700"
                aria-hidden="true"
              >
                {profile.initial}
              </span>
              <div className="min-w-0">
                <p className="break-words font-display text-display-3 font-semibold text-slate-900">{profile.name}</p>
                <p className="mt-0.5 break-all text-sm text-slate-700">{profile.email}</p>
              </div>
            </div>
            <dl className="mt-6 grid gap-5 border-t border-slate-200 pt-6 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-slate-500">Account type</dt>
                <dd className="mt-0.5 text-base text-slate-900">{profile.accountType}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Phone number</dt>
                <dd className="mt-0.5 text-base text-slate-900">
                  {profile.phoneNumber ?? <span className="text-sm text-slate-500">Not added</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Member since</dt>
                <dd className="mt-0.5 text-base text-slate-900">
                  {profile.memberSince ? (
                    <time dateTime={profile.memberSince}>{formatRecordedDate(profile.memberSince)}</time>
                  ) : (
                    <span className="text-sm text-slate-500">Not recorded</span>
                  )}
                </dd>
              </div>
            </dl>
            {meQuery.data && <ProfileNameForm key={meQuery.data.id} profile={meQuery.data}
              onSaved={(saved) => queryClient.setQueryData(['account', userId, 'me'], saved)} />}
          </div>
        )}
      </section>

      <nav aria-label="Your data" className="grid gap-3 sm:grid-cols-2">
        <ProfileLink href="/trips" icon={History} title="My trips" body="Journeys and recorded trips on your account" />
        <ProfileLink href="/battery" icon={BatteryCharging} title="Battery health" body="Estimates from your recorded battery logs" />
      </nav>

      <VehicleList
        state={sectionState({ isPending: vehiclesQuery.isPending, isError: vehiclesQuery.isError, count: vehicles.length })}
        vehicles={vehicles}
        error={vehiclesQuery.error}
        onRetry={() => void vehiclesQuery.refetch()}
        onAdd={() => setGarageAction({ mode: 'add' })}
        onEdit={(id) => setGarageAction({ mode: 'edit', id })}
        onRemove={(id) => setGarageAction({ mode: 'remove', id })}
        editor={garageAction && (garageAction.mode === 'add' || selected) && (
          garageAction.mode === 'remove' && selected
            ? <RemoveVehicleForm key={selected.id} vehicle={selected} onRemoved={finishGarageWrite} onCancel={() => setGarageAction(null)} />
            : <GarageVehicleForm key={selected?.id ?? 'new'} vehicle={selected} onSaved={finishGarageWrite} onCancel={() => setGarageAction(null)} />
        )}
      />

      {userId && <AccountDataPanel key={userId} userId={userId} />}

      <section aria-labelledby="session-heading" className="rounded-card border border-slate-200 bg-surface p-6" data-testid="profile-session">
        <h2 id="session-heading" className="flex items-center gap-2 font-display text-xl font-semibold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-slate-400" aria-hidden="true" />
          Session
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-700">
          Signing out ends your session in this browser and returns you to the sign-in page. Sessions on other
          devices stay signed in until they expire.
        </p>
        <Button variant="danger" className="mt-5" onClick={() => void signOut()} isLoading={signingOut} disabled={signingOut}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </section>
    </div>
  );
}

function ProfileLink({ href, icon: Icon, title, body }: { href: string; icon: React.ElementType; title: string; body: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-[64px] items-center gap-4 rounded-card border border-slate-200 bg-surface px-5 py-4 transition-colors duration-micro ease-standard hover:border-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
    >
      <Icon className="h-5 w-5 shrink-0 text-azure-600" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{body}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-micro group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
    </Link>
  );
}
