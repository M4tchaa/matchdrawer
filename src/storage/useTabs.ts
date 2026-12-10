import { useCallback, useEffect, useRef, useState } from 'react'
import { serializeSnapshot, type SceneSnapshot } from '../editor/scene'
import type {
  BackupFile,
  ConflictChoice,
  Tab,
  Theme,
  Workspace,
} from '../types'
import {
  createTab,
  deleteTab as deleteTabInDb,
  importTabs,
  loadScene,
  loadTabMetas,
  loadWorkspace,
  newTabMeta,
  renameTab as renameTabInDb,
  saveScene,
  saveWorkspace,
  seedWorkspace,
  uniqueTabName as uniqueName,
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

  /** Flush the active board immediately (used before backup export). */
  const flushActive = useCallback(async () => {
    clearTimer()
    await flushTab(activeIdRef.current)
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

  const refreshFromStorage = useCallback(
    async (reloadActive: boolean) => {
      const workspace = await loadWorkspace()
      if (!workspace) return

      const metas = await loadTabMetas()
      const ordered = orderTabs(metas, workspace)
      applyTabs(ordered)
      themeRef.current = workspace.theme
      setTheme(workspace.theme)

      let active = activeIdRef.current
      if (!ordered.some((tab) => tab.id === active)) {
        active = ordered.some((tab) => tab.id === workspace.activeTabId)
          ? workspace.activeTabId
          : (ordered[0]?.id ?? '')
      }
      const activeChanged = active !== activeIdRef.current
      if (activeChanged) {
        activeIdRef.current = active
        setActiveId(active)
      }

      if ((reloadActive || activeChanged) && active) {
        setActiveScene(null)
        const scene = await loadScene(active)
        if (activeIdRef.current === active) setActiveScene(scene)
      }
    },
    [applyTabs],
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

  const renameTab = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim()
      if (!trimmed) return
      const current = tabsRef.current.find((tab) => tab.id === id)
      if (!current || current.name === trimmed) return
      try {
        await renameTabInDb(id, trimmed)
        applyTabs(
          tabsRef.current.map((tab) =>
            tab.id === id ? { ...tab, name: trimmed, updatedAt: Date.now() } : tab,
          ),
        )
      } catch (error) {
        reportError(error, saveErrorMessage(error))
      }
    },
    [applyTabs, reportError],
  )

  const deleteTab = useCallback(
    async (id: string) => {
      if (!tabsRef.current.some((tab) => tab.id === id)) return

      clearTimer()
      if (id === activeIdRef.current) {
        // The board is being deleted; discard its unsaved snapshot.
        pendingRef.current.delete(id)
      } else {
        await flushTab(activeIdRef.current)
      }

      const currentTabs = tabsRef.current

      // Deleting the last board replaces it with a fresh empty one.
      if (currentTabs.length <= 1) {
        const replacement = newTabMeta('Untitled 1')
        const workspace: Workspace = {
          version: 1,
          tabIds: [replacement.id],
          activeTabId: replacement.id,
          theme: themeRef.current,
        }
        try {
          await deleteTabInDb(id, workspace, { tab: replacement, scene: '' })
        } catch (error) {
          reportError(error, saveErrorMessage(error))
          return
        }
        applyTabs([replacement])
        activeIdRef.current = replacement.id
        setActiveId(replacement.id)
        setActiveScene('')
        return
      }

      const index = currentTabs.findIndex((tab) => tab.id === id)
      const nextTabs = currentTabs.filter((tab) => tab.id !== id)
      const wasActive = id === activeIdRef.current
      const nextActive = wasActive
        ? nextTabs[Math.min(index, nextTabs.length - 1)].id
        : activeIdRef.current
      const workspace: Workspace = {
        version: 1,
        tabIds: nextTabs.map((tab) => tab.id),
        activeTabId: nextActive,
        theme: themeRef.current,
      }

      try {
        await deleteTabInDb(id, workspace)
      } catch (error) {
        reportError(error, saveErrorMessage(error))
        return
      }

      applyTabs(nextTabs)

      if (wasActive) {
        activeIdRef.current = nextActive
        setActiveId(nextActive)
        setActiveScene(null)
        try {
          const scene = await loadScene(nextActive)
          if (activeIdRef.current === nextActive) setActiveScene(scene)
        } catch (error) {
          reportError(error, 'Could not open that board.')
          if (activeIdRef.current === nextActive) setActiveScene('')
        }
      }
    },
    [applyTabs, clearTimer, flushTab, reportError],
  )

  const duplicateTab = useCallback(
    async (id: string) => {
      const source = tabsRef.current.find((tab) => tab.id === id)
      if (!source) return

      clearTimer()
      await flushTab(activeIdRef.current)

      let scene: string
      try {
        scene = await loadScene(id)
      } catch (error) {
        reportError(error, 'Could not copy that board.')
        return
      }

      const copy = newTabMeta(`${source.name} copy`)
      const sourceIndex = tabsRef.current.findIndex((tab) => tab.id === id)
      const nextTabs = [...tabsRef.current]
      nextTabs.splice(sourceIndex + 1, 0, copy)
      const workspace: Workspace = {
        version: 1,
        tabIds: nextTabs.map((tab) => tab.id),
        activeTabId: copy.id,
        theme: themeRef.current,
      }

      try {
        await createTab(copy, scene, workspace)
      } catch (error) {
        reportError(error, saveErrorMessage(error))
        return
      }

      applyTabs(nextTabs)
      activeIdRef.current = copy.id
      setActiveId(copy.id)
      setActiveScene(scene)
    },
    [applyTabs, clearTimer, flushTab, reportError],
  )

  const reorderTabs = useCallback(
    (orderedIds: string[]) => {
      const current = tabsRef.current
      const byId = new Map(current.map((tab) => [tab.id, tab]))
      const next = orderedIds
        .map((id) => byId.get(id))
        .filter((tab): tab is Tab => Boolean(tab))
      if (next.length !== current.length) return
      if (next.every((tab, index) => tab.id === current[index]?.id)) return

      applyTabs(next)
      void persistWorkspace(
        next.map((tab) => tab.id),
        activeIdRef.current,
        themeRef.current,
      )
    },
    [applyTabs, persistWorkspace],
  )

  const moveTab = useCallback(
    (id: string, delta: -1 | 1) => {
      const current = tabsRef.current
      const index = current.findIndex((tab) => tab.id === id)
      const target = index + delta
      if (index < 0 || target < 0 || target >= current.length) return

      const next = [...current]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      reorderTabs(next.map((tab) => tab.id))
    },
    [reorderTabs],
  )

  const switchRelative = useCallback(
    (delta: -1 | 1) => {
      const current = tabsRef.current
      if (current.length < 2) return
      const index = current.findIndex((tab) => tab.id === activeIdRef.current)
      if (index < 0) return
      const target = (index + delta + current.length) % current.length
      void selectTab(current[target].id)
    },
    [selectTab],
  )

  const importScene = useCallback(
    async (name: string, scene: string) => {
      clearTimer()
      await flushTab(activeIdRef.current)

      const tab = newTabMeta(
        uniqueName(name.trim() || 'Imported board', tabsRef.current),
      )
      const nextTabs = [...tabsRef.current, tab]
      const workspace: Workspace = {
        version: 1,
        tabIds: nextTabs.map((item) => item.id),
        activeTabId: tab.id,
        theme: themeRef.current,
      }

      try {
        await createTab(tab, scene, workspace)
      } catch (error) {
        reportError(error, saveErrorMessage(error))
        return
      }

      applyTabs(nextTabs)
      activeIdRef.current = tab.id
      setActiveId(tab.id)
      setActiveScene(scene)
    },
    [applyTabs, clearTimer, flushTab, reportError],
  )

  const importBackup = useCallback(
    async (backup: BackupFile, choices: Record<string, ConflictChoice>) => {
      clearTimer()
      await flushTab(activeIdRef.current)

      const current = tabsRef.current
      const currentIds = new Set(current.map((tab) => tab.id))
      const nextTabs = [...current]
      const entries: Array<{ tab: Tab; scene: string }> = []
      let replacedActive = false

      for (const imported of backup.tabs) {
        if (currentIds.has(imported.id)) {
          const choice = choices[imported.id] ?? 'skip'
          if (choice === 'skip') continue
          if (choice === 'replace') {
            const index = nextTabs.findIndex((tab) => tab.id === imported.id)
            const tab: Tab = {
              id: imported.id,
              name: uniqueName(
                imported.name,
                index >= 0
                  ? nextTabs.filter((item) => item.id !== imported.id)
                  : nextTabs,
              ),
              createdAt: imported.createdAt,
              updatedAt: Date.now(),
            }
            if (index >= 0) nextTabs[index] = tab
            else nextTabs.push(tab)
            entries.push({ tab, scene: imported.scene })
            if (imported.id === activeIdRef.current) replacedActive = true
            continue
          }

          const copy = newTabMeta(
            uniqueName(`${imported.name} (imported)`, nextTabs),
          )
          nextTabs.push(copy)
          entries.push({ tab: copy, scene: imported.scene })
          continue
        }

        const tab: Tab = {
          id: imported.id,
          name: uniqueName(imported.name, nextTabs),
          createdAt: imported.createdAt,
          updatedAt: Date.now(),
        }
        nextTabs.push(tab)
        entries.push({ tab, scene: imported.scene })
      }

      if (entries.length > 0) {
        const workspace: Workspace = {
          version: 1,
          tabIds: nextTabs.map((tab) => tab.id),
          activeTabId: activeIdRef.current,
          theme: themeRef.current,
        }
        try {
          await importTabs(entries, workspace)
        } catch (error) {
          reportError(error, saveErrorMessage(error))
          return
        }
        applyTabs(nextTabs)
      }

      if (replacedActive) {
        setActiveScene(null)
        try {
          const scene = await loadScene(activeIdRef.current)
          setActiveScene(scene)
        } catch (error) {
          reportError(error, 'Could not open that board.')
          setActiveScene('')
        }
      }
    },
    [applyTabs, clearTimer, flushTab, reportError],
  )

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
    renameTab,
    deleteTab,
    duplicateTab,
    reorderTabs,
    moveTab,
    switchRelative,
    flushActive,
    refreshFromStorage,
    importScene,
    importBackup,
    toggleTheme,
    handleSceneChange,
  }
}
