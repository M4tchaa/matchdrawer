import type { AuthUser, SignInResponse } from '../auth/types'
import type {
  CreateShareBody,
  CreateShareResponse,
  SharePayload,
  SyncPullResponse,
  SyncPushBody,
  SyncPushResponse,
} from './types'

const env = import.meta.env as Record<string, string | undefined>

// Same-origin by default so production never ships the API hostname. Only a
// relative path is honored; an absolute URL in VITE_API_BASE_URL is ignored.
// The dev server proxies /api to the local API (see vite.config.ts).
const configuredBase = env.VITE_API_BASE_URL?.trim()
export const API_BASE = (
  configuredBase?.startsWith('/') && configuredBase !== '/'
    ? configuredBase
    : '/api/v1'
).replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type RequestOptions = {
  method?: string
  body?: unknown
  token?: string
  signal?: AbortSignal
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = (await response.json()) as {
        message?: string | string[]
      }
      if (Array.isArray(data.message)) message = data.message.join(', ')
      else if (typeof data.message === 'string') message = data.message
    } catch {
      // Keep the generic message.
    }
    throw new ApiError(response.status, message)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  googleSignIn: (credential: string) =>
    request<SignInResponse>('/auth/google', {
      method: 'POST',
      body: { credential },
    }),
  me: (token: string, signal?: AbortSignal) =>
    request<{ user: AuthUser }>('/auth/me', { token, signal }),
  logout: (token: string) =>
    request<{ ok: true }>('/auth/logout', { method: 'POST', token }),
  pull: (token: string, since: number, signal?: AbortSignal) =>
    request<SyncPullResponse>(
      `/sync/pull?since=${Math.max(0, Math.floor(since))}`,
      { token, signal },
    ),
  push: (token: string, body: SyncPushBody, signal?: AbortSignal) =>
    request<SyncPushResponse>('/sync/push', {
      method: 'POST',
      body,
      token,
      signal,
    }),
  createShare: (
    token: string,
    body: CreateShareBody,
    signal?: AbortSignal,
  ) =>
    request<CreateShareResponse>('/shares', {
      method: 'POST',
      body,
      token,
      signal,
    }),
  getShare: (id: string, signal?: AbortSignal) =>
    request<SharePayload>(`/shares/${id}`, { signal }),
  deleteShare: (token: string, id: string) =>
    request<{ ok: true }>(`/shares/${id}`, { method: 'DELETE', token }),
}
