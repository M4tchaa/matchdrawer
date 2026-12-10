import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../api/client'
import { clearSession, loadSession, saveSession } from './session'
import type { StoredSession } from './types'

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in'

export function useAuth() {
  const [session, setSession] = useState<StoredSession | null>(() =>
    loadSession(),
  )
  const [status, setStatus] = useState<AuthStatus>(() =>
    session ? 'loading' : 'signed-out',
  )

  useEffect(() => {
    const current = loadSession()
    if (!current) return

    let cancelled = false
    void api
      .me(current.token)
      .then(({ user }) => {
        if (cancelled) return
        const next = { ...current, user }
        saveSession(next)
        setSession(next)
        setStatus('signed-in')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          clearSession()
          setSession(null)
          setStatus('signed-out')
          return
        }
        // Offline or the API is down: keep the stored session.
        setSession(current)
        setStatus('signed-in')
      })

    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async (credential: string) => {
    const result = await api.googleSignIn(credential)
    const next: StoredSession = {
      token: result.token,
      expiresAt: result.expiresAt,
      user: result.user,
    }
    saveSession(next)
    setSession(next)
    setStatus('signed-in')
    return next
  }, [])

  const signOut = useCallback(async () => {
    const current = loadSession()
    if (current) {
      try {
        await api.logout(current.token)
      } catch {
        // Local sign-out still wins if the API is unreachable.
      }
    }
    clearSession()
    setSession(null)
    setStatus('signed-out')
  }, [])

  /** Clear a session the API rejected, without another network call. */
  const expire = useCallback(() => {
    clearSession()
    setSession(null)
    setStatus('signed-out')
  }, [])

  return {
    status,
    user: session?.user ?? null,
    session,
    signIn,
    signOut,
    expire,
  }
}
