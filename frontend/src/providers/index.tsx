'use client';

import React from 'react';
import { QueryProvider } from './QueryProvider';
import { AuthProvider } from './AuthProvider';
import { SocketProvider } from './SocketProvider';
import { CopilotProvider } from '@/components/copilot/FloatingCoPilotButton';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <AuthProvider>
        <SocketProvider>
          <CopilotProvider>{children}</CopilotProvider>
        </SocketProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
