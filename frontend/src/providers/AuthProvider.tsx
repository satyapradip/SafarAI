'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserDto, UserRole } from '@safarai/types';
import { apiClient, setAccessToken, getAccessToken } from '@/lib/api-client';
import { DEMO_SEED_PASSWORD, DEMO_SIGN_IN_UNAVAILABLE } from '@/lib/demo-access';

interface AuthContextType {
  user: UserDto | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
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

  const fetchCurrentUser = async () => {
    try {
      // Try refresh or me
      if (!getAccessToken()) {
        try {
          const refreshRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1'}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
          });
          if (refreshRes.ok) {
            const data = await refreshRes.json();
            setAccessToken(data.data.accessToken);
            setUser(data.data.user);
            setIsLoading(false);
            return;
          }
        } catch {
          // No active cookie
        }
      }

      if (getAccessToken()) {
        const userData = await apiClient<UserDto>('/auth/me');
        setUser(userData);
      }
    } catch {
      setUser(null);
      setAccessToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  // No default password: a missing password is never replaced by the demo seed password.
  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const data = await apiClient<{ user: UserDto; accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null);
      setUser(null);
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
    <AuthContext.Provider value={{ user, isLoading, login, logout, switchDemoRole, loginAsDemoTraveler }}>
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
