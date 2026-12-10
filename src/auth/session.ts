import type { StoredSession } from './types'

const STORAGE_KEY = 'matchdrawer.session'

function isStoredSession(value: unknown): value is StoredSession {
  if (!value || typeof value !== 'object') return false
  const session = value as Record<string, unknown>
  if (typeof session.token !== 'string' || typeof session.expiresAt !== 'number') {
    return false
  }
  const user = session.user
  if (!user || typeof user !== 'object') return false
  const candidate = user as Record<string, unknown>
  return typeof candidate.id === 'number' && typeof candidate.email === 'string'
}

export function loadSession(): StoredSession | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isStoredSession(parsed) || parsed.expiresAt <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    localStorage.removeItem(STORAGE_KEY)
    return null
  }
}

export function saveSession(session: StoredSession): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY)
}
