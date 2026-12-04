import { describe, expect, it } from 'vitest';
import { profileView } from './profile';

const user = {
  name: ' Asha Rao ',
  email: 'asha@example.test',
  role: 'DRIVER' as const,
  phoneNumber: null,
  createdAt: '2026-11-01T10:00:00.000Z',
};

describe('profile view', () => {
  it('shows the account facts and reads the stored DRIVER role as Traveler', () => {
    expect(profileView(user)).toEqual({
      name: 'Asha Rao',
      email: 'asha@example.test',
      phoneNumber: null,
      accountType: 'Traveler',
      memberSince: user.createdAt,
      initial: 'A',
    });
  });

  it('keeps a missing phone number missing and a blank name visibly unset', () => {
    const view = profileView({ ...user, name: '   ', phoneNumber: '  ' });
    expect(view.phoneNumber).toBeNull();
    expect(view.name).toBe('Name not set');
    expect(view.initial).toBe('?');
  });

  it('labels other roles and rejects an unparseable creation date', () => {
    expect(profileView({ ...user, role: 'FLEET_MANAGER' }).accountType).toBe('Fleet manager');
    expect(profileView({ ...user, createdAt: 'x' }).memberSince).toBeNull();
    expect(profileView({ ...user, phoneNumber: '+91 98765 43210' }).phoneNumber).toBe('+91 98765 43210');
  });
});
