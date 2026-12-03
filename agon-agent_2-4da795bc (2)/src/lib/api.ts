/**
 * Typed API client. Every request attaches the current Supabase session token
 * so the server can authenticate and authorise the caller.
 */
import supabase from './supabase';
import type {
  AdminJob,
  AdminOverview,
  Application,
  Job,
  JobDetailResponse,
  JobsResponse,
  Profile,
  ProfileCompletion,
  ProfileResponse,
  RecentView,
  RecommendationsResponse,
  ResumeUploadResponse,
  SavedJob,
} from './types';

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError('Network error. Check your connection and try again.', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = (payload ?? {}) as { error?: string; details?: { fieldErrors?: Record<string, string> } };
    throw new ApiError(body.error ?? `Request failed (${response.status})`, response.status, body.details?.fieldErrors ?? {});
  }

  return payload as T;
}

type QueryValue = string | number | boolean | string[] | undefined | null;

function toQuery(params: JobQuery): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length) search.set(key, value.join(','));
    } else {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

export interface JobQuery {
  q?: string;
  role?: string[];
  location?: string;
  experience?: string[];
  work_mode?: string[];
  employment_type?: string[];
  skills?: string[];
  salary_min?: number;
  sort?: string;
  page?: number;
  limit?: number;
}

export const api = {
  profile: {
    get: () => request<ProfileResponse>('/api/profile'),
    update: (body: Partial<Profile>) =>
      request<ProfileResponse>('/api/profile', { method: 'PUT', body: JSON.stringify(body) }),
  },

  jobs: {
    list: (query: JobQuery = {}) => request<JobsResponse>(`/api/jobs?${toQuery(query)}`),
    get: (id: number | string) => request<JobDetailResponse>(`/api/jobs/${id}`),
    recentViews: () => request<{ recent: RecentView[] }>('/api/recent-views'),
  },

  saved: {
    list: () => request<{ saved: SavedJob[] }>('/api/saved-jobs'),
    toggle: (jobId: number) => request<{ saved: boolean; job_id: number }>('/api/saved-jobs', {
      method: 'POST',
      body: JSON.stringify({ job_id: jobId }),
    }),
    remove: (jobId: number) => request<{ saved: boolean }>('/api/saved-jobs', {
      method: 'DELETE',
      body: JSON.stringify({ job_id: jobId }),
    }),
  },

  applications: {
    list: () => request<{ applications: Application[] }>('/api/applications'),
    create: (jobId: number, coverNote: string) =>
      request<{ application: Application }>('/api/applications', {
        method: 'POST',
        body: JSON.stringify({ job_id: jobId, cover_note: coverNote }),
      }),
    update: (id: number, updates: { status?: string; notes?: string }) =>
      request<{ application: Application }>('/api/applications', {
        method: 'PATCH',
        body: JSON.stringify({ id, ...updates }),
      }),
    remove: (id: number) =>
      request<{ ok: boolean }>('/api/applications', { method: 'DELETE', body: JSON.stringify({ id }) }),
  },

  recommendations: {
    get: () => request<RecommendationsResponse>('/api/recommendations'),
    regenerate: () => request<RecommendationsResponse>('/api/recommendations', { method: 'POST' }),
  },

  resume: {
    upload: (payload: { fileName: string; contentType: string; fileBase64: string }) =>
      request<ResumeUploadResponse>('/api/resume', { method: 'POST', body: JSON.stringify(payload) }),
    url: () => request<{ url: string; expiresIn: number }>('/api/resume'),
    remove: () => request<{ ok: boolean }>('/api/resume', { method: 'DELETE' }),
  },

  admin: {
    jobs: () => request<{ jobs: AdminJob[] }>('/api/admin/jobs'),
    createJob: (job: Partial<Job>) =>
      request<{ job: Job }>('/api/admin/jobs', { method: 'POST', body: JSON.stringify(job) }),
    updateJob: (id: number, job: Partial<Job>) =>
      request<{ job: Job }>('/api/admin/jobs', { method: 'PUT', body: JSON.stringify({ ...job, id }) }),
    deleteJob: (id: number) =>
      request<{ ok: boolean }>('/api/admin/jobs', { method: 'DELETE', body: JSON.stringify({ id }) }),
    overview: () => request<AdminOverview>('/api/admin/overview'),
  },
};

export type { Profile, ProfileCompletion };
