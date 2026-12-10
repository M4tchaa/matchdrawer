import { useCallback, useEffect, useRef, useState } from 'react'
import { serializeSnapshot, type SceneSnapshot } from '../editor/scene'
import type { Tab, Theme, Workspace } from '../types'
import {
  createTab,
  loadScene,
  loadTabMetas,
  loadWorkspace,
  newTabMeta,
  saveScene,
  saveWorkspace,
  seedWorkspace,
} from './repository'

const SAVE_DEBOUNCE_MS = 500

function nextUntitledNumber(tabs: Tab[]): number {
  let max = 0
  for (const tab of tabs) {
    const match = /^Untitled (\d+)$/.exec(tab.name)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max + 1
}

/** Reconcile stored tab order with the workspace, dropping missing ids. */
function orderTabs(metas: Tab[], workspace: Workspace): Tab[] {
  const byId = new Map(metas.map((tab) => [tab.id, tab]))
  const ids: string[] = []
  for (const id of workspace.tabIds) {
    if (byId.has(id) && !ids.includes(id)) ids.push(id)
  }
  for (const tab of metas) {
    if (!ids.includes(tab.id)) ids.push(tab.id)
  }
  return ids.map((id) => byId.get(id)!)
}

function isQuotaError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    ((error as { name?: string }).name === 'QuotaExceededError' ||
      (error as { code?: number }).code === 22)
  )
}

function saveErrorMessage(error: unknown): string {
  return isQuotaError(error)
    ? 'Browser storage is full. Recent changes may not be saved. Export a backup and remove some boards.'
    : "Couldn't save to browser storage. Recent changes may not be saved."
}

export function useTabs() {
  const [tabs, setTabs] = useState<Tab[]>([])
  const [activeId, setActiveId] = useState('')
  const [activeScene, setActiveScene] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>('light')
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState<string | null>(null)

  // Refs are the synchronous source of truth. Do not mirror state into them
  // with effects: a late effect can overwrite a newer ref value during a fast
  // tab switch, which makes the scene load look cancelled.
  const tabsRef = useRef<Tab[]>([])
  const activeIdRef = useRef('')
  const themeRef = useRef<Theme>('light')
  const pendingRef = useRef(new Map<string, SceneSnapshot>())
  const timerRef = useRef<number | null>(null)

  const applyTabs = useCallback((next: Tab[]) => {
    tabsRef.current = next
    setTabs(next)
  }, [])

  const reportError = useCallback((error: unknown, message: string) => {
    console.error(`[matchdrawer] ${message}`, error)
    setStorageError(message)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  /** Serialize and write a tab's pending scene, if any. */
  const flushTab = useCallback(
    async (id: string) => {
      const snapshot = pendingRef.current.get(id)
      if (!snapshot) return
      pendingRef.current.delete(id)

      let scene: string
      try {
        // Serialize only at flush time: onChange fires on every pointer move,
        // and serializing a board with images on each frame is expensive.
        scene = serializeSnapshot(snapshot)
      } catch (error) {
        if (!pendingRef.current.has(id)) pendingRef.current.set(id, snapshot)
        reportError(error, 'Could not serialize that board.')
        return
      }

      try {
        await saveScene(id, scene)
        applyTabs(
          tabsRef.current.map((tab) =>
            tab.id === id ? { ...tab, updatedAt: Date.now() } : tab,
          ),
        )
      } catch (error) {
        // Keep the change pending so a later flush can retry it, unless newer
        // edits arrived while the write was in flight.
        if (!pendingRef.current.has(id)) pendingRef.current.set(id, snapshot)
        reportError(error, saveErrorMessage(error))
      }
    },
    [applyTabs, reportError],
  )

  const scheduleFlush = useCallback(() => {
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void flushTab(activeIdRef.current)
    }, SAVE_DEBOUNCE_MS)
  }, [clearTimer, flushTab])

  const persistWorkspace = useCallback(
    async (tabIds: string[], active: string, themeValue: Theme) => {
      try {
        await saveWorkspace({
          version: 1,
          tabIds,
          activeTabId: active,
          theme: themeValue,
        })
      } catch (error) {
        reportError(error, saveErrorMessage(error))
      }
    },
    [reportError],
  )

  const handleSceneChange = useCallback(
    (snapshot: SceneSnapshot) => {
      const id = activeIdRef.current
      if (!id) return
      pendingRef.current.set(id, snapshot)
      scheduleFlush()
    },
    [scheduleFlush],
  )

  const dismissStorageError = useCallback(() => setStorageError(null), [])

  // Initial load: workspace + tab metadata, then the active board's scene.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const loadedWorkspace = await loadWorkspace()
        const loadedMetas = await loadTabMetas()

        let workspace: Workspace
        let metas: Tab[]
        if (loadedWorkspace && loadedMetas.length > 0) {
          workspace = loadedWorkspace
          metas = loadedMetas
        } else {
          const seeded = await seedWorkspace()
          workspace = seeded.workspace
          metas = seeded.tabs
        }

        const ordered = orderTabs(metas, workspace)
        if (ordered.length === 0) {
          throw new Error('No boards available')
        }
        const active = ordered.some((tab) => tab.id === workspace.activeTabId)
          ? workspace.activeTabId
          : ordered[0].id

        if (cancelled) return

        applyTabs(ordered)
        activeIdRef.current = active
        setActiveId(active)
        themeRef.current = workspace.theme
        setTheme(workspace.theme)
        setReady(true)

        const scene = await loadScene(active)
        if (!cancelled) setActiveScene(scene)

        const tabIds = ordered.map((tab) => tab.id)
        if (
          workspace.activeTabId !== active ||
          workspace.tabIds.join(',') !== tabIds.join(',')
        ) {
          await persistWorkspace(tabIds, active, workspace.theme)
        }
      } catch (error) {
        if (cancelled) return
        reportError(error, 'Could not open local boards. Browser storage may be unavailable.')
        setReady(true)
        setActiveScene('')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyTabs, persistWorkspace, reportError])

  const selectTab = useCallback(
    async (id: string) => {
      if (id === activeIdRef.current) return
      clearTimer()
      await flushTab(activeIdRef.current)

      activeIdRef.current = id
      setActiveId(id)
      setActiveScene(null)

      try {
        const scene = await loadScene(id)
        if (activeIdRef.current === id) setActiveScene(scene)
      } catch (error) {
        reportError(error, 'Could not open that board.')
        if (activeIdRef.current === id) setActiveScene('')
      }

      await persistWorkspace(
        tabsRef.current.map((tab) => tab.id),
        id,
        themeRef.current,
      )
    },
    [clearTimer, flushTab, persistWorkspace, reportError],
  )

  const createNewTab = useCallback(async () => {
    clearTimer()
    await flushTab(activeIdRef.current)

    const tab = newTabMeta(`Untitled ${nextUntitledNumber(tabsRef.current)}`)
    const nextTabs = [...tabsRef.current, tab]
    const workspace: Workspace = {
      version: 1,
      tabIds: nextTabs.map((item) => item.id),
      activeTabId: tab.id,
      theme: themeRef.current,
    }

    try {
      await createTab(tab, '', workspace)
    } catch (error) {
      reportError(error, saveErrorMessage(error))
      return
    }

    applyTabs(nextTabs)
    activeIdRef.current = tab.id
    setActiveId(tab.id)
    setActiveScene('')
  }, [applyTabs, clearTimer, flushTab, reportError])

  const toggleTheme = useCallback(() => {
    if (!activeIdRef.current) return
    const next: Theme = themeRef.current === 'light' ? 'dark' : 'light'
    themeRef.current = next
    setTheme(next)
    void persistWorkspace(
      tabsRef.current.map((tab) => tab.id),
      activeIdRef.current,
      next,
    )
  }, [persistWorkspace])

  // Best-effort save when the page is hidden or closed.
  useEffect(() => {
    const flush = () => {
      void flushTab(activeIdRef.current)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      flush()
    }
  }, [flushTab])

  return {
    ready,
    tabs,
    activeId,
    activeScene,
    theme,
    storageError,
    dismissStorageError,
    selectTab,
    createNewTab,
    toggleTheme,
    handleSceneChange,
  }
}
