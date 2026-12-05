import * as Sentry from '@sentry/nextjs';
import { ApiResponse, Subject, Resource, UserSession } from '../types';

const DEFAULT_TIMEOUT_MS = 15000;

export interface PaginationQuery {
  page?: number;
  limit?: number;
  cursor?: string;
}

const getApiBaseUrl = (): string => {
  if (typeof window === 'undefined') {
    const backendUrl = process.env.BACKEND_URL?.trim();
    if (backendUrl) {
      const normalized = backendUrl.endsWith('/') ? backendUrl.slice(0, -1) : backendUrl;
      return `${normalized}/api`;
    }
    return 'http://localhost:5000/api';
  }
  return process.env.NEXT_PUBLIC_API_URL || '/api';
};

const API_BASE_URL = getApiBaseUrl();

interface FetchJsonOptions extends RequestInit {
  /** Allow HTTP caching for public idempotent GET endpoints */
  allowCache?: boolean;
  /** Safe single retry on transient network/502/503 errors (GET only) */
  retryOnTransient?: boolean;
  timeoutMs?: number;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function fetchJson<T>(
  endpoint: string,
  options?: FetchJsonOptions
): Promise<ApiResponse<T>> {
  const method = (options?.method || 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const allowCache = options?.allowCache ?? false;
  const maxAttempts = isIdempotentGet && options?.retryOnTransient ? 2 : 1;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const fetchOptions: RequestInit = { ...options };
  delete (fetchOptions as FetchJsonOptions).allowCache;
  delete (fetchOptions as FetchJsonOptions).retryOnTransient;
  delete (fetchOptions as FetchJsonOptions).timeoutMs;

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchWithTimeout(
        `${API_BASE_URL}${endpoint}`,
        {
          ...(allowCache ? {} : { cache: 'no-store' }),
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(fetchOptions.headers || {}),
          },
          ...fetchOptions,
        },
        timeoutMs
      );

      // Retry once on transient gateway/availability failures for idempotent GETs
      if (isIdempotentGet && attempt < maxAttempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }

      if (!res.ok) {
        const requestId = res.headers.get('x-request-id') || undefined;
        // Report unexpected HTTP 5xx server errors to Sentry (never 400/401/403/404/429)
        if (res.status >= 500) {
          try {
            Sentry.captureException(new Error(`API request failed with HTTP ${res.status}`), {
              tags: {
                component: 'frontend-api-client',
                http_method: method,
                http_status: String(res.status),
                ...(requestId ? { request_id: requestId } : {}),
              },
              extra: {
                endpoint: endpoint.split('?')[0],
                requestId,
              },
            });
          } catch {
            // Sentry failures must never disrupt API error handling
          }
        }
        try {
          const errorData = await res.json();
          return {
            success: false,
            status: res.status,
            message: errorData.message || `Request failed with status ${res.status}`,
          };
        } catch {
          return {
            success: false,
            status: res.status,
            message: `Request failed with status ${res.status}`,
          };
        }
      }

      const json = await res.json();
      return { ...json, status: res.status };
    } catch (error: unknown) {
      // Propagate caller-initiated AbortError cleanly without noisy logs or retries
      if (options?.signal?.aborted) {
        throw error;
      }

      lastError = error;
      if (isIdempotentGet && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
    }
  }

  console.error(`[API Client Error] Failed on endpoint ${endpoint}:`, lastError);
  const errObj = lastError as { name?: string; message?: string } | null;

  try {
    Sentry.captureException(
      lastError instanceof Error ? lastError : new Error(errObj?.message || 'Frontend API network error'),
      {
        tags: {
          component: 'frontend-api-client',
          http_method: method,
          failure_type: errObj?.name === 'AbortError' ? 'timeout' : 'network',
        },
        extra: {
          endpoint: endpoint.split('?')[0],
        },
      }
    );
  } catch {
    // Sentry failures must never disrupt frontend API fallback responses
  }

  return {
    success: false,
    message:
      errObj?.name === 'AbortError'
        ? 'Request timed out. Please try again.'
        : errObj?.message || 'Network connection failed. Please ensure the backend server is running.',
  };
}

function appendPagination(params: URLSearchParams, pagination?: PaginationQuery) {
  if (!pagination) return;
  if (pagination.cursor) {
    params.append('cursor', pagination.cursor);
  } else if (pagination.page !== undefined) {
    params.append('page', String(pagination.page));
  }
  if (pagination.limit !== undefined) {
    params.append('limit', String(pagination.limit));
  }
}

export const api = {
  getSubjects: async (
    semester?: number,
    search?: string,
    pagination?: PaginationQuery,
    signal?: AbortSignal
  ): Promise<ApiResponse<Subject[]>> => {
    const params = new URLSearchParams();
    if (semester !== undefined) params.append('semester', semester.toString());
    if (search && search.trim() !== '') params.append('search', search.trim());
    appendPagination(params, pagination);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Subject[]>(`/subjects${queryStr}`, {
      allowCache: true,
      retryOnTransient: true,
      signal,
    });
  },

  getSubject: async (
    id: string,
    options?: PaginationQuery & { type?: string },
    signal?: AbortSignal
  ): Promise<ApiResponse<Subject>> => {
    const params = new URLSearchParams();
    if (options?.type) params.append('type', options.type);
    appendPagination(params, options);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Subject>(`/subjects/${id}${queryStr}`, {
      allowCache: true,
      retryOnTransient: true,
      signal,
    });
  },

  getResources: async (
    filter?: {
      type?: string;
      subjectId?: string;
      semester?: number;
      search?: string;
      page?: number;
      limit?: number;
      cursor?: string;
    },
    signal?: AbortSignal
  ): Promise<ApiResponse<Resource[]>> => {
    const params = new URLSearchParams();
    if (filter?.type) params.append('type', filter.type);
    if (filter?.subjectId) params.append('subjectId', filter.subjectId);
    if (filter?.semester !== undefined) params.append('semester', filter.semester.toString());
    if (filter?.search && filter.search.trim() !== '') params.append('search', filter.search.trim());
    appendPagination(params, filter);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Resource[]>(`/resources${queryStr}`, {
      allowCache: true,
      retryOnTransient: true,
      signal,
    });
  },

  getSubjectResources: async (
    subjectId: string,
    options?: PaginationQuery & { type?: string },
    signal?: AbortSignal
  ): Promise<ApiResponse<Resource[]>> => {
    const params = new URLSearchParams();
    if (options?.type) params.append('type', options.type);
    appendPagination(params, options);

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Resource[]>(`/subjects/${subjectId}/resources${queryStr}`, {
      allowCache: true,
      retryOnTransient: true,
      signal,
    });
  },

  getStats: async (signal?: AbortSignal): Promise<ApiResponse<{
    subjectsCount: number;
    resourcesCount: number;
    typeCounts: Record<string, number>;
  }>> => {
    return fetchJson<{
      subjectsCount: number;
      resourcesCount: number;
      typeCounts: Record<string, number>;
    }>('/resources/stats', { signal });
  },

  createSubject: async (data: { name: string; code?: string; semester: number }): Promise<ApiResponse<Subject>> => {
    return fetchJson<Subject>('/subjects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateSubject: async (id: string, data: { name?: string; code?: string; semester?: number }): Promise<ApiResponse<Subject>> => {
    return fetchJson<Subject>(`/subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteSubject: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>(`/subjects/${id}`, {
      method: 'DELETE',
    });
  },

  createResource: async (data: {
    title: string;
    description?: string;
    type: string;
    fileUrl: string;
    subjectId: string;
  }): Promise<ApiResponse<Resource>> => {
    return fetchJson<Resource>('/resources', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateResource: async (
    id: string,
    data: {
      title?: string;
      description?: string;
      type?: string;
      fileUrl?: string;
      subjectId?: string;
    }
  ): Promise<ApiResponse<Resource>> => {
    return fetchJson<Resource>(`/resources/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteResource: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>(`/resources/${id}`, {
      method: 'DELETE',
    });
  },

  login: async (email: string, password: string): Promise<ApiResponse<UserSession>> => {
    return fetchJson<UserSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getAdmins: async (
    pagination?: PaginationQuery,
    signal?: AbortSignal
  ): Promise<ApiResponse<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }[]>> => {
    const params = new URLSearchParams();
    appendPagination(params, pagination);
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }[]>(
      `/admins${queryStr}`,
      { signal }
    );
  },

  createAdmin: async (data: { name: string; email: string; password: string }): Promise<ApiResponse<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }>> => {
    return fetchJson<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }>('/admins', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  deleteAdmin: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>(`/admins/${id}`, {
      method: 'DELETE',
    });
  },

  logout: async (): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>('/auth/logout', {
      method: 'POST',
    });
  },

  getMe: async (signal?: AbortSignal): Promise<ApiResponse<UserSession>> => {
    return fetchJson<UserSession>('/auth/me', { signal });
  },

  register: async (data: Record<string, unknown>): Promise<ApiResponse<UserSession>> => {
    return fetchJson<UserSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getProfile: async (signal?: AbortSignal): Promise<ApiResponse<any>> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fetchJson<any>('/profile', { signal });
  },

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  updateProfile: async (data: Record<string, unknown>): Promise<ApiResponse<any>> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fetchJson<any>('/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  changePassword: async (data: Record<string, unknown>): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getJuniors: async (
    search?: string,
    pagination?: PaginationQuery,
    signal?: AbortSignal
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ): Promise<ApiResponse<any[]>> => {
    const params = new URLSearchParams();
    if (search && search.trim() !== '') params.append('search', search.trim());
    appendPagination(params, pagination);
    const queryStr = params.toString() ? `?${params.toString()}` : '';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fetchJson<any[]>(`/admin/juniors${queryStr}`, { signal });
  },

  deleteJunior: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>(`/admin/juniors/${id}`, {
      method: 'DELETE',
    });
  },
};
