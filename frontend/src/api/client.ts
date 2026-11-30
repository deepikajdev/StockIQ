// Centralized API Client using VITE_API_URL.
// The bearer token stays in tab-scoped sessionStorage and is cleared on logout or
// an expired protected session. Login credential errors are never relabelled as
// session expiry. XSS is the main residual risk; CSP is defined in src/utils/csp.ts.
import {
  AUTH_EXPIRED_EVENT,
  authErrorMessage,
  clearAuthSession,
  isLoginEndpoint,
  messageFromApiData,
  shouldDispatchSessionExpiry,
} from '../utils/authPolicy';
import { errorDetailFromBody } from '../utils/apiErrors';

const configuredApiUrl = import.meta.env.VITE_API_URL;

if (!configuredApiUrl) {
  throw new Error('VITE_API_URL must be provided at build time (see frontend/.env.example).');
}

export const API_BASE_URL = configuredApiUrl.replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  /** Legacy-compatible `detail` payload; retained for existing consumers. */
  data: any;
  /** Full parsed response body, when one was available. */
  responseBody: any;

  constructor(status: number, message: string, data?: any, responseBody?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.responseBody = responseBody ?? data;
  }
}

function getAuthHeader(): Record<string, string> {
  const token = sessionStorage.getItem('stockiq_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
    ...(options.headers as Record<string, string>),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      authErrorMessage(0, false, `Cannot connect to StockIQ server at ${API_BASE_URL}. Please ensure backend is running.`),
    );
  }

  const data = await response.json().catch(() => null);
  const detail = messageFromApiData(data);
  const errorData = errorDetailFromBody(data);

  // A failed login is a credential error, not an expired session.
  if (response.status === 401) {
    const isLogin = isLoginEndpoint(endpoint);
    if (!isLogin) {
      clearAuthSession(sessionStorage);
      if (shouldDispatchSessionExpiry(response.status, endpoint, window.location.pathname)) {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      }
    }
    throw new ApiError(401, authErrorMessage(401, isLogin, detail), errorData, data);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      authErrorMessage(response.status, false, detail),
      errorData,
      data,
    );
  }

  return data as T;
}

export const api = {
  get: <T>(endpoint: string, params?: Record<string, any>) => {
    let url = endpoint;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          searchParams.append(k, String(v));
        }
      });
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }
    return request<T>(url, { method: 'GET' });
  },

  post: <T>(endpoint: string, body?: any) =>
    request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),

  patch: <T>(endpoint: string, body?: any) =>
    request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: <T>(endpoint: string, body?: any) =>
    request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(endpoint: string) =>
    request<T>(endpoint, {
      method: 'DELETE',
    }),
};
