import { useEffect, useState } from 'react'

export type StorageStatus = {
  usage: number
  quota: number
  persisted: boolean | null
}

const ESTIMATE_INTERVAL_MS = 30_000

/**
 * Best-effort storage usage plus a persistent-storage request. The request is
 * silent in browsers that grant it based on engagement.
 */
export function useStorageStatus(): StorageStatus | null {
  const [status, setStatus] = useState<StorageStatus | null>(null)

  useEffect(() => {
    let cancelled = false

    const update = async () => {
      if (!navigator.storage?.estimate) return
      try {
        const [estimate, persisted] = await Promise.all([
          navigator.storage.estimate(),
          navigator.storage.persisted?.() ?? Promise.resolve(false),
        ])
        if (cancelled) return
        setStatus({
          usage: estimate.usage ?? 0,
          quota: estimate.quota ?? 0,
          persisted,
        })
      } catch {
        // Storage estimation is best effort.
      }
    }

    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {})
    }
    void update()
    const timer = window.setInterval(update, ESTIMATE_INTERVAL_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return status
}
