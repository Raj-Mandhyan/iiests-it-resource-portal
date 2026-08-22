import { ApiResponse, Subject, Resource } from '../types';

// Dynamically resolve API base URL.
// - On Server (SSR/Static compilation in Vercel): use the absolute BACKEND_URL.
// - On Client (Browser): use the relative /api path (proxied by Vercel) or fallback.
const getApiBaseUrl = (): string => {
  if (typeof window === 'undefined') {
    const backendUrl = process.env.BACKEND_URL;
    if (backendUrl) {
      const normalized = backendUrl.endsWith('/') ? backendUrl.slice(0, -1) : backendUrl;
      return `${normalized}/api`;
    }
    return process.env.NEXT_PUBLIC_API_URL || '/api';
  } else {
    return process.env.NEXT_PUBLIC_API_URL || '/api';
  }
};

const API_BASE_URL = getApiBaseUrl();

async function fetchJson<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      cache: 'no-store',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      ...options,
    });

    if (!res.ok) {
      try {
        const errorData = await res.json();
        return {
          success: false,
          message: errorData.message || `Request failed with status ${res.status}`,
        };
      } catch {
        return {
          success: false,
          message: `Request failed with status ${res.status}`,
        };
      }
    }

    return await res.json();
  } catch (error: any) {
    console.error(`[API Client Error] Failed on endpoint ${endpoint}:`, error);
    return {
      success: false,
      message: error.message || 'Network connection failed. Please ensure the backend server is running.',
    };
  }
}

export const api = {
  getHealth: async (): Promise<{ success: boolean; message: string; database: string }> => {
    try {
      const res = await fetch(`${API_BASE_URL}/health`, { cache: 'no-store' });
      if (!res.ok) {
        return { success: false, message: `Server error status ${res.status}`, database: 'error' };
      }
      return await res.json();
    } catch (error: any) {
      return {
        success: false,
        message: error.message || 'Unable to connect to the backend server.',
        database: 'disconnected',
      };
    }
  },

  getSubjects: async (semester?: number, search?: string): Promise<ApiResponse<Subject[]>> => {
    const params = new URLSearchParams();
    if (semester !== undefined) params.append('semester', semester.toString());
    if (search && search.trim() !== '') params.append('search', search.trim());

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Subject[]>(`/subjects${queryStr}`);
  },

  getSubject: async (id: string): Promise<ApiResponse<Subject>> => {
    return fetchJson<Subject>(`/subjects/${id}`);
  },

  getResources: async (filter?: {
    type?: string;
    subjectId?: string;
    semester?: number;
    search?: string;
  }): Promise<ApiResponse<Resource[]>> => {
    const params = new URLSearchParams();
    if (filter?.type) params.append('type', filter.type);
    if (filter?.subjectId) params.append('subjectId', filter.subjectId);
    if (filter?.semester !== undefined) params.append('semester', filter.semester.toString());
    if (filter?.search && filter.search.trim() !== '') params.append('search', filter.search.trim());

    const queryStr = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Resource[]>(`/resources${queryStr}`);
  },

  getSubjectResources: async (subjectId: string): Promise<ApiResponse<Resource[]>> => {
    return fetchJson<Resource[]>(`/subjects/${subjectId}/resources`);
  },

  getStats: async (): Promise<ApiResponse<{
    subjectsCount: number;
    resourcesCount: number;
    typeCounts: Record<string, number>;
  }>> => {
    return fetchJson<{
      subjectsCount: number;
      resourcesCount: number;
      typeCounts: Record<string, number>;
    }>('/resources/stats');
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

  login: async (email: string, password: string): Promise<ApiResponse<{ id: string; gsuiteEmail: string; email: string; role: string }>> => {
    return fetchJson<{ id: string; gsuiteEmail: string; email: string; role: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getAdmins: async (): Promise<ApiResponse<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }[]>> => {
    return fetchJson<{ id: string; name: string | null; email: string; role: string; createdAt: string; updatedAt: string }[]>('/admins');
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

  getMe: async (): Promise<ApiResponse<{ id: string; gsuiteEmail: string; email: string; role: string; name?: string | null }>> => {
    return fetchJson<{ id: string; gsuiteEmail: string; email: string; role: string; name?: string | null }>('/auth/me');
  },

  register: async (data: any): Promise<ApiResponse<{ id: string; gsuiteEmail: string; email: string; role: string; name: string }>> => {
    return fetchJson<{ id: string; gsuiteEmail: string; email: string; role: string; name: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getProfile: async (): Promise<ApiResponse<any>> => {
    return fetchJson<any>('/profile');
  },

  updateProfile: async (data: any): Promise<ApiResponse<any>> => {
    return fetchJson<any>('/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  changePassword: async (data: any): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getJuniors: async (search?: string): Promise<ApiResponse<any[]>> => {
    const queryStr = search && search.trim() !== '' ? `?search=${encodeURIComponent(search.trim())}` : '';
    return fetchJson<any[]>(`/admin/juniors${queryStr}`);
  },

  deleteJunior: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    return fetchJson<{ message: string }>(`/admin/juniors/${id}`, {
      method: 'DELETE',
    });
  },
};
