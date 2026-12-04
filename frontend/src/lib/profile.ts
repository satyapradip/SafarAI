import type { UserDto, UserRole } from '@safarai/types';

/**
 * Profile (DOCS/PAGES.md §5.16, DEC-069). Data: `GET /auth/me` (UserDto). Read only: the backend has no profile
 * update, password change, emergency contact, preference or data export endpoint, so none is offered.
 */

const ROLE_LABEL: Record<UserRole, string> = {
  // Registration stores DRIVER for travelers (AUDIT/FRONTEND-REBUILD-PROGRESS.md, slice 3); both read as Traveler.
  TRAVELER: 'Traveler',
  DRIVER: 'Traveler',
  FLEET_MANAGER: 'Fleet manager',
  STATION_ADMIN: 'Station administrator',
  SUPPORT_STAFF: 'Support staff',
};

export interface ProfileView {
  name: string;
  email: string;
  /** Null when no phone number is on the account. */
  phoneNumber: string | null;
  accountType: string;
  /** ISO creation time; null when unparseable. */
  memberSince: string | null;
  initial: string;
}

export function profileView(user: Pick<UserDto, 'name' | 'email' | 'role' | 'phoneNumber' | 'createdAt'>): ProfileView {
  const name = (user.name ?? '').trim();
  const phone = typeof user.phoneNumber === 'string' ? user.phoneNumber.trim() : '';
  return {
    name: name || 'Name not set',
    email: (user.email ?? '').trim(),
    phoneNumber: phone || null,
    accountType: ROLE_LABEL[user.role] ?? 'Account',
    memberSince: typeof user.createdAt === 'string' && Number.isFinite(Date.parse(user.createdAt)) ? user.createdAt : null,
    initial: (name[0] ?? '?').toUpperCase(),
  };
}

export const PROFILE_READ_ONLY_NOTE =
  'Account details cannot be changed in SafarAI yet. There is no option to edit your name, email, phone number or password here.';
