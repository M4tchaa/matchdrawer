import { db, WORKSPACE_KEY } from './db'
import type { Tab, Workspace } from '../types'

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function newTabMeta(name: string): Tab {
  const now = Date.now()
  return { id: newId(), name, createdAt: now, updatedAt: now }
}

export async function loadWorkspace(): Promise<Workspace | null> {
  const row = await db.kv.get(WORKSPACE_KEY)
  return row?.value ?? null
}

export async function saveWorkspace(workspace: Workspace): Promise<void> {
  await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
}

export async function loadTabMetas(): Promise<Tab[]> {
  return db.tabs.toArray()
}

export async function loadScene(id: string): Promise<string> {
  const row = await db.scenes.get(id)
  return row?.scene ?? ''
}

/** Persist one board and bump its metadata timestamp in a single transaction. */
export async function saveScene(id: string, scene: string): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.scenes, db.tabs, async () => {
    await db.scenes.put({ id, scene })
    await db.tabs.update(id, { updatedAt: now })
  })
}

/** Create a board and its workspace row atomically. */
export async function createTab(
  tab: Tab,
  scene: string,
  workspace: Workspace,
): Promise<void> {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, async () => {
    await db.tabs.put(tab)
    await db.scenes.put({ id: tab.id, scene })
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
  })
}

export async function renameTab(id: string, name: string): Promise<void> {
  await db.tabs.update(id, { name, updatedAt: Date.now() })
}

/**
 * Delete a board and update the workspace in one transaction. Pass a
 * replacement when deleting the last board, so the app never ends up empty.
 */
export async function deleteTab(
  id: string,
  workspace: Workspace,
  replacement?: { tab: Tab; scene: string },
): Promise<void> {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, async () => {
    await db.tabs.delete(id)
    await db.scenes.delete(id)
    if (replacement) {
      await db.tabs.put(replacement.tab)
      await db.scenes.put({ id: replacement.tab.id, scene: replacement.scene })
    }
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
  })
}

/** Write imported boards and the merged workspace in one transaction. */
export async function importTabs(
  entries: Array<{ tab: Tab; scene: string }>,
  workspace: Workspace,
): Promise<void> {
  if (entries.length === 0) return
  await db.transaction('rw', db.tabs, db.scenes, db.kv, async () => {
    for (const entry of entries) {
      await db.tabs.put(entry.tab)
      await db.scenes.put({ id: entry.tab.id, scene: entry.scene })
    }
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
  })
}

/**
 * First-run seed: two empty boards plus a workspace record. Idempotent, so a
 * double-run (e.g. React StrictMode) reuses what the first run wrote.
 */
export async function seedWorkspace(): Promise<{ tabs: Tab[]; workspace: Workspace }> {
  return db.transaction('rw', db.tabs, db.scenes, db.kv, async () => {
    const existingWorkspace = await db.kv.get(WORKSPACE_KEY)
    const existingTabs = await db.tabs.toArray()

    if (existingTabs.length > 0) {
      const tabs = [...existingTabs].sort((a, b) => a.createdAt - b.createdAt)
      const workspace: Workspace =
        existingWorkspace?.value ?? {
          version: 1,
          tabIds: tabs.map((tab) => tab.id),
          activeTabId: tabs[0].id,
          theme: 'light',
        }
      if (!existingWorkspace) {
        await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
      }
      return { tabs, workspace }
    }

    const tabs = [newTabMeta('Untitled 1'), newTabMeta('Untitled 2')]
    const workspace: Workspace = {
      version: 1,
      tabIds: tabs.map((tab) => tab.id),
      activeTabId: tabs[0].id,
      theme: 'light',
    }

    await db.tabs.bulkPut(tabs)
    await db.scenes.bulkPut(tabs.map((tab) => ({ id: tab.id, scene: '' })))
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })

    return { tabs, workspace }
  })
}
