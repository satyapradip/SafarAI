import { ApiResponse, ApiErrorResponse } from '@safarai/types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

// In-memory access token storage
let currentAccessToken: string | null = null;
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

export function setAccessToken(token: string | null) {
  currentAccessToken = token;
}

export function getAccessToken(): string | null {
  return currentAccessToken;
}

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (currentAccessToken) {
    headers.set('Authorization', `Bearer ${currentAccessToken}`);
  }

  const config: RequestInit = {
    ...options,
    headers,
    credentials: 'include', // Includes httpOnly cookies for refresh token rotation
  };

  let response = await fetch(url, config);

  // Handle 401 Unauthorized with Single-Flight Refresh Queue
  if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
    if (isRefreshing) {
      // Join the queue
      const retryToken = await new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      });

      headers.set('Authorization', `Bearer ${retryToken}`);
      response = await fetch(url, { ...config, headers });
    } else {
      isRefreshing = true;

      try {
        const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!refreshRes.ok) {
          throw new Error('Refresh token expired or revoked');
        }

        const refreshData: ApiResponse<{ accessToken: string }> = await refreshRes.json();
        const newAccessToken = refreshData.data.accessToken;
        setAccessToken(newAccessToken);

        processQueue(null, newAccessToken);

        // Retry original request
        headers.set('Authorization', `Bearer ${newAccessToken}`);
        response = await fetch(url, { ...config, headers });
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        setAccessToken(null);
        if (typeof window !== 'undefined') {
          window.location.href = '/login?expired=true';
        }
        throw new ApiError('SESSION_EXPIRED', 401, 'Your session has expired. Please sign in again.');
      } finally {
        isRefreshing = false;
      }
    }
  }

  const data = await response.json();

  if (!response.ok || data.success === false) {
    const errData = data as ApiErrorResponse;
    throw new ApiError(
      errData.error?.code || 'API_ERROR',
      response.status,
      errData.error?.message || 'An error occurred during API request',
      errData.error?.details
    );
  }

  return (data as ApiResponse<T>).data;
}
