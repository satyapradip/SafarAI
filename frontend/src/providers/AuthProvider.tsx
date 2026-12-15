'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { UserDto, UserRole } from '@safarai/types';
import { monitorSessionIdle } from '@/lib/session-idle';
import { clearLastPlannedTrip } from '@/lib/use-last-planned-trip';
import { apiClient, setAccessToken, getAccessToken, refreshSession, endSession, getSessionEpoch, signOutState, setSignOutState, observeSignOutState, SIGN_OUT_KEY } from '@/lib/api-client';
import { DEMO_SEED_PASSWORD, DEMO_SIGN_IN_UNAVAILABLE } from '@/lib/demo-access';

interface AuthContextType {
  user: UserDto | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutUnconfirmed: boolean;
  switchDemoRole: (role: UserRole) => Promise<void>;
  loginAsDemoTraveler: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const DEMO_CREDENTIALS: Record<UserRole, { email: string; name: string; description: string }> = {
  TRAVELER: {
    email: 'traveler@safarai.io',
    name: 'Aarav Mehta (Explorer)',
    description: 'Everyday Road-tripper & Vacationer',
  },
  DRIVER: {
    email: 'driver@safarai.io',
    name: 'Rohan Sharma (Driver)',
    description: 'Individual EV Owner & Road-tripper',
  },
  FLEET_MANAGER: {
    email: 'fleet@safarai.io',
    name: 'Anita Verma (Fleet Manager)',
    description: 'Commercial EV Fleet Supervisor',
  },
  STATION_ADMIN: {
    email: 'admin@safarai.io',
    name: 'Karan Patel (Station Admin)',
    description: 'Charge Point Operator (CPO)',
  },
  SUPPORT_STAFF: {
    email: 'support@safarai.io',
    name: 'Priya Iyer (Support Desk)',
    description: 'Emergency Roadside SOS Desk',
  },
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const queryClient = useQueryClient();
  const [logoutUnconfirmed, setLogoutUnconfirmed] = useState(false);
  const authRequest = useRef<AbortController | null>(null);

  const changeSession = useCallback(() => {
    const epoch = endSession();
    clearLastPlannedTrip();
    authRequest.current?.abort();
    const controller = new AbortController();
    authRequest.current = controller;
    queryClient.clear();
    setUser(null);
    return { epoch, controller };
  }, [queryClient]);

  const fetchCurrentUser = async () => {
    const epoch = getSessionEpoch();
    try {
      // Restore the session from the refresh cookie (shared single-flight refresh, see refreshSession).
      if (!getAccessToken()) {
        try {
          const refreshed = await refreshSession();
          if (refreshed.user && epoch === getSessionEpoch()) {
            setUser(refreshed.user);
            setIsLoading(false);
            return;
          }
        } catch {
          // No active cookie
        }
      }

      if (epoch === getSessionEpoch() && getAccessToken()) {
        const userData = await apiClient<UserDto>('/auth/me');
        if (epoch === getSessionEpoch()) setUser(userData);
      }
    } catch {
      if (epoch === getSessionEpoch()) {
        setUser(null);
        setAccessToken(null);
      }
    } finally {
      if (epoch === getSessionEpoch()) setIsLoading(false);
    }
  };

  useEffect(() => {
    setLogoutUnconfirmed(signOutState() === 'pending');
    void fetchCurrentUser();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SIGN_OUT_KEY) return;
      // Drop the previous account's requests and caches on either sign-out or a new sign-in.
      const state = observeSignOutState(event.newValue);
      changeSession();
      setIsLoading(false);
      setLogoutUnconfirmed(state === 'pending');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [changeSession]);

  useEffect(() => {
    if (!user) return;
    return monitorSessionIdle(() => {
      changeSession();
      setIsLoading(false);
    });
  }, [user, changeSession]);

  const startSession = async (endpoint: '/auth/login' | '/auth/register', body: { email: string; password: string; name?: string; role?: 'TRAVELER' }) => {
    const { epoch, controller } = changeSession();
    if (!signOutState()) setSignOutState('complete');
    setIsLoading(true);
    try {
      const data = await apiClient<{ user: UserDto; accessToken: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (epoch !== getSessionEpoch()) throw new Error('Your sign-in session changed. Please try again.');
      if (!data?.user?.id || typeof data.accessToken !== 'string' || !data.accessToken.trim()) {
        throw new Error(endpoint === '/auth/register'
          ? 'Your sign-in could not be confirmed. Try signing in with the details you just entered.'
          : 'Sign-in could not be confirmed. Please try again.');
      }
      setSignOutState(null);
      setLogoutUnconfirmed(false);
      setAccessToken(data.accessToken);
      setUser(data.user);
    } finally {
      if (epoch === getSessionEpoch()) {
        authRequest.current = null;
        setIsLoading(false);
      }
    }
  };

  const login = (email: string, password: string) =>
    startSession('/auth/login', { email: email.trim(), password });

  const register = (name: string, email: string, password: string) =>
    startSession('/auth/register', { name: name.trim(), email: email.trim().toLowerCase(), password, role: 'TRAVELER' });

  const logout = async () => {
    // End the session on this page first: an in-flight refresh can no longer sign the page back in, and the
    // socket reconnects anonymously at once. The sign-out request itself needs only the refresh cookie.
    const { epoch, controller } = changeSession();
    setSignOutState('pending');
    setLogoutUnconfirmed(true);
    setIsLoading(false);
    try {
      await apiClient('/auth/logout', { method: 'POST', signal: controller.signal });
      if (epoch === getSessionEpoch()) {
        setSignOutState('complete');
        setLogoutUnconfirmed(false);
      }
    } catch {
      // The login page offers an explicit retry, including after a reload.
    } finally {
      if (epoch === getSessionEpoch()) authRequest.current = null;
    }
  };

  // Demo accounts exist only outside production builds (lib/demo-access.ts).
  const switchDemoRole = async (role: UserRole) => {
    if (DEMO_SEED_PASSWORD === null) throw new Error(DEMO_SIGN_IN_UNAVAILABLE);
    const cred = DEMO_CREDENTIALS[role];
    await login(cred.email, DEMO_SEED_PASSWORD);
  };

  const loginAsDemoTraveler = async () => {
    if (DEMO_SEED_PASSWORD === null) throw new Error(DEMO_SIGN_IN_UNAVAILABLE);
    await login(DEMO_CREDENTIALS.TRAVELER.email, DEMO_SEED_PASSWORD);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, logoutUnconfirmed, switchDemoRole, loginAsDemoTraveler }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
