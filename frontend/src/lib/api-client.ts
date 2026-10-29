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

  let response: Response;
  try {
    response = await fetch(url, config);
  } catch (networkErr) {
    throw new ApiError(
      'NETWORK_ERROR',
      0,
      (networkErr instanceof Error && networkErr.message) || 'Network connection failed. Please check your internet.'
    );
  }

  // Handle 401 Unauthorized with Single-Flight Refresh Queue
  if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
    if (isRefreshing) {
      try {
        const retryToken = await new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        });

        headers.set('Authorization', `Bearer ${retryToken}`);
        response = await fetch(url, { ...config, headers });
      } catch (queueErr) {
        throw new ApiError('UNAUTHORIZED', 401, 'Please sign in to access this resource');
      }
    } else {
      isRefreshing = true;

      try {
        const refreshRes = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!refreshRes.ok) {
          throw new Error('Refresh token expired');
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
        throw new ApiError('SESSION_EXPIRED', 401, 'Session expired. Please sign in again.');
      } finally {
        isRefreshing = false;
      }
    }
  }

  // Robust response parsing
  const rawText = await response.text();
  // A parsed JSON body: normally the API envelope ({ success, data } or { success: false, error }).
  let data: unknown;
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    if (!response.ok) {
      // R1-F: a non-JSON error body (proxy page, stack trace) is never shown to the traveler.
      throw new ApiError('SERVER_ERROR', response.status, `The server could not complete the request (HTTP ${response.status}). Please try again.`);
    }
    return rawText as unknown as T;
  }

  if (!response.ok || (data as { success?: unknown }).success === false) {
    const errData = data as ApiErrorResponse;
    throw new ApiError(
      errData?.error?.code || `HTTP_${response.status}`,
      response.status,
      errData?.error?.message || `Request failed with status ${response.status}`,
      errData?.error?.details
    );
  }

  if (data && typeof data === 'object' && 'data' in data && (data as { success?: unknown }).success !== undefined) {
    return (data as ApiResponse<T>).data;
  }

  return data as T;
}
