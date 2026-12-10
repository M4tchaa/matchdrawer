import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  MergeRequiredError,
  resolveFirstSync,
  syncOnce,
  type FirstSyncMode,
} from './engine'

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline'

export type MergeInfo = {
  localCount: number
  cloudCount: number
}

type Options = {
  token: string | null
  flushActive: () => Promise<void>
  refreshFromStorage: (reloadActive: boolean) => Promise<void>
  onAuthExpired: () => void
}

const SYNC_INTERVAL_MS = 30_000

export function useSync({
  token,
  flushActive,
  refreshFromStorage,
  onAuthExpired,
}: Options) {
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [merge, setMerge] = useState<MergeInfo | null>(null)
  const [paused, setPaused] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const inFlightRef = useRef(false)
  const mergeRef = useRef<MergeInfo | null>(null)
  const pausedRef = useRef(false)
  const optionsRef = useRef({
    token,
    flushActive,
    refreshFromStorage,
    onAuthExpired,
  })

  useEffect(() => {
    optionsRef.current = {
      token,
      flushActive,
      refreshFromStorage,
      onAuthExpired,
    }
  }, [token, flushActive, refreshFromStorage, onAuthExpired])

  useEffect(() => {
    mergeRef.current = merge
  }, [merge])

  const run = useCallback(async (force = false) => {
    const current = optionsRef.current
    if (!current.token) return
    if (inFlightRef.current) return
    if ((mergeRef.current || pausedRef.current) && !force) return

    inFlightRef.current = true
    setStatus('syncing')
    setError(null)

    try {
      await current.flushActive()
      const outcome = await syncOnce(current.token)
      if (outcome.pulled) {
        await current.refreshFromStorage(outcome.activeChanged)
      }
      if (outcome.notice) setNotice(outcome.notice)
      setLastSyncedAt(Date.now())
      setStatus('idle')
    } catch (caught) {
      if (caught instanceof MergeRequiredError) {
        const info = {
          localCount: caught.localCount,
          cloudCount: caught.cloudCount,
        }
        mergeRef.current = info
        setMerge(info)
        setStatus('idle')
      } else if (caught instanceof ApiError && caught.status === 401) {
        current.onAuthExpired()
        setStatus('idle')
      } else if (
        typeof navigator !== 'undefined' &&
        navigator.onLine === false
      ) {
        setStatus('offline')
      } else {
        setError(caught instanceof Error ? caught.message : 'Sync failed.')
        setStatus('error')
      }
    } finally {
      inFlightRef.current = false
    }
  }, [])

  const syncNow = useCallback(() => {
    mergeRef.current = null
    pausedRef.current = false
    setMerge(null)
    setPaused(false)
    return run(true)
  }, [run])

  const cancelMerge = useCallback(() => {
    mergeRef.current = null
    pausedRef.current = true
    setMerge(null)
    setPaused(true)
    setStatus('idle')
  }, [])

  const resolveMerge = useCallback(async (mode: FirstSyncMode) => {
    const current = optionsRef.current
    if (!current.token) return

    setMerge(null)
    mergeRef.current = null
    pausedRef.current = false
    setPaused(false)
    setStatus('syncing')
    setError(null)

    try {
      await current.flushActive()
      const outcome = await resolveFirstSync(current.token, mode)
      if (outcome.pulled || outcome.pushed) {
        await current.refreshFromStorage(outcome.activeChanged)
      }
      setLastSyncedAt(Date.now())
      setStatus('idle')
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        current.onAuthExpired()
      } else {
        setError(caught instanceof Error ? caught.message : 'Sync failed.')
      }
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    if (!token) return

    void run()
    const timer = window.setInterval(() => {
      void run()
    }, SYNC_INTERVAL_MS)
    const onOnline = () => {
      void run()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void run()
    }

    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [token, run])

  const dismissNotice = useCallback(() => setNotice(null), [])
  const dismissError = useCallback(() => setError(null), [])

  return {
    status,
    error,
    notice,
    merge,
    paused,
    lastSyncedAt,
    syncNow,
    resolveMerge,
    cancelMerge,
    dismissNotice,
    dismissError,
  }
}
