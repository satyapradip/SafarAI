import React from 'react';
import { UserRole } from '@safarai/types';

interface RoleBadgeProps {
  role: UserRole;
  size?: 'sm' | 'md';
}

export function RoleBadge({ role, size = 'md' }: RoleBadgeProps) {
  const styles: Record<UserRole, { label: string; bg: string; text: string; border: string }> = {
    TRAVELER: {
      label: 'Traveler',
      bg: 'bg-azure-500/10',
      text: 'text-azure-600',
      border: 'border-azure-500/30',
    },
    DRIVER: {
      label: 'Driver',
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-400',
      border: 'border-emerald-500/30',
    },
    FLEET_MANAGER: {
      label: 'Fleet Manager',
      bg: 'bg-cyan-500/10',
      text: 'text-cyan-400',
      border: 'border-cyan-500/30',
    },
    STATION_ADMIN: {
      label: 'Station Admin',
      bg: 'bg-amber-500/10',
      text: 'text-amber-400',
      border: 'border-amber-500/30',
    },
    SUPPORT_STAFF: {
      label: 'Support Desk',
      bg: 'bg-rose-500/10',
      text: 'text-rose-400',
      border: 'border-rose-500/30',
    },
  };

  const current = styles[role] || styles.TRAVELER;
  const sizeClasses = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-xs font-semibold px-2.5 py-1';

  return (
    <span
      className={`inline-flex items-center rounded-full border ${current.bg} ${current.text} ${current.border} ${sizeClasses}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 animate-pulse" />
      {current.label}
    </span>
  );
}
