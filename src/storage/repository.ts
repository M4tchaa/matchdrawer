import { db, WORKSPACE_KEY } from './db'
import type { SyncState, Tab, Workspace } from '../types'

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function createDefaultSyncState(): SyncState {
  return {
    lastPulledAt: 0,
    workspaceSyncedAt: 0,
    dirtyTabIds: [],
    deletedTabIds: [],
    workspaceDirty: false,
    initialized: false,
  }
}

export function newTabMeta(name: string): Tab {
  const now = Date.now()
  return { id: newId(), name, createdAt: now, updatedAt: now }
}

export function uniqueTabName(base: string, tabs: Tab[]): string {
  const names = new Set(tabs.map((tab) => tab.name))
  if (!names.has(base)) return base
  let index = 2
  while (names.has(`${base} (${index})`)) index += 1
  return `${base} (${index})`
}

export async function loadWorkspace(): Promise<Workspace | null> {
  const row = await db.kv.get(WORKSPACE_KEY)
  return row?.value ?? null
}

export async function saveWorkspace(
  workspace: Workspace,
  options: { markDirty?: boolean } = {},
): Promise<void> {
  await db.transaction('rw', db.kv, db.sync, async () => {
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
    if (options.markDirty !== false) await markWorkspaceDirtyInTx()
  })
}

export async function loadTabMetas(): Promise<Tab[]> {
  return db.tabs.toArray()
}

export async function getTabMeta(id: string): Promise<Tab | null> {
  const tab = await db.tabs.get(id)
  return tab ?? null
}

export async function loadScene(id: string): Promise<string> {
  const row = await db.scenes.get(id)
  return row?.scene ?? ''
}

/** Align a local timestamp with the server after a successful push. */
export async function setTabSyncedAt(
  id: string,
  updatedAt: number,
): Promise<void> {
  await db.tabs.update(id, { updatedAt })
}

export async function loadSyncState(): Promise<SyncState> {
  const row = await db.sync.get('state')
  if (!row) return createDefaultSyncState()
  return {
    ...row.value,
    dirtyTabIds: [...row.value.dirtyTabIds],
    deletedTabIds: [...row.value.deletedTabIds],
  }
}

export async function saveSyncState(state: SyncState): Promise<void> {
  await db.sync.put({ key: 'state', value: state })
}

async function readSyncStateInTx(): Promise<SyncState> {
  const row = await db.sync.get('state')
  if (!row) return createDefaultSyncState()
  return {
    ...row.value,
    dirtyTabIds: [...row.value.dirtyTabIds],
    deletedTabIds: [...row.value.deletedTabIds],
  }
}

async function writeSyncStateInTx(state: SyncState): Promise<void> {
  await db.sync.put({ key: 'state', value: state })
}

async function markTabDirtyInTx(id: string): Promise<void> {
  const state = await readSyncStateInTx()
  if (!state.dirtyTabIds.includes(id)) state.dirtyTabIds.push(id)
  state.deletedTabIds = state.deletedTabIds.filter((item) => item !== id)
  await writeSyncStateInTx(state)
}

async function markTabDeletedInTx(id: string): Promise<void> {
  const state = await readSyncStateInTx()
  state.dirtyTabIds = state.dirtyTabIds.filter((item) => item !== id)
  if (!state.deletedTabIds.includes(id)) state.deletedTabIds.push(id)
  await writeSyncStateInTx(state)
}

async function markWorkspaceDirtyInTx(): Promise<void> {
  const state = await readSyncStateInTx()
  if (state.workspaceDirty) return
  state.workspaceDirty = true
  await writeSyncStateInTx(state)
}

/** Persist one board, bump its metadata timestamp and mark it for sync. */
export async function saveScene(id: string, scene: string): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.scenes, db.tabs, db.sync, async () => {
    await db.scenes.put({ id, scene })
    await db.tabs.update(id, { updatedAt: now })
    await markTabDirtyInTx(id)
  })
}

/** Create a board and its workspace row atomically. */
export async function createTab(
  tab: Tab,
  scene: string,
  workspace: Workspace,
): Promise<void> {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    await db.tabs.put(tab)
    await db.scenes.put({ id: tab.id, scene })
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
    await markTabDirtyInTx(tab.id)
  })
}

export async function renameTab(id: string, name: string): Promise<void> {
  await db.transaction('rw', db.tabs, db.sync, async () => {
    await db.tabs.update(id, { name, updatedAt: Date.now() })
    await markTabDirtyInTx(id)
  })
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
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    await db.tabs.delete(id)
    await db.scenes.delete(id)
    await markTabDeletedInTx(id)
    if (replacement) {
      await db.tabs.put(replacement.tab)
      await db.scenes.put({ id: replacement.tab.id, scene: replacement.scene })
      await markTabDirtyInTx(replacement.tab.id)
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
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    for (const entry of entries) {
      await db.tabs.put(entry.tab)
      await db.scenes.put({ id: entry.tab.id, scene: entry.scene })
      await markTabDirtyInTx(entry.tab.id)
    }
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
  })
}

/** Write a remote tab without marking it dirty. */
export async function applyRemoteTab(tab: Tab, scene: string): Promise<void> {
  await db.transaction('rw', db.tabs, db.scenes, async () => {
    await db.tabs.put(tab)
    await db.scenes.put({ id: tab.id, scene })
  })
}

/** Remove a tab deleted on another device without creating a tombstone. */
export async function applyRemoteDelete(id: string): Promise<void> {
  await db.transaction('rw', db.tabs, db.scenes, async () => {
    await db.tabs.delete(id)
    await db.scenes.delete(id)
  })
}

/** Write a remote workspace without marking it dirty. */
export async function applyRemoteWorkspace(
  workspace: Workspace,
): Promise<void> {
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: WORKSPACE_KEY, value: workspace })
  })
}

/**
 * Keep a local copy during the first-sync merge: new id, unique name, inserted
 * into the workspace and marked dirty so it is pushed on the next round.
 */
export async function cloneLocalTabForSync(
  source: Tab,
  scene: string,
): Promise<Tab> {
  return db.transaction(
    'rw',
    db.tabs,
    db.scenes,
    db.kv,
    db.sync,
    async () => {
      const existing = await db.tabs.toArray()
      const copy = newTabMeta(
        uniqueTabName(`${source.name} (local copy)`, existing),
      )
      await db.tabs.put(copy)
      await db.scenes.put({ id: copy.id, scene })
      await markTabDirtyInTx(copy.id)

      const row = await db.kv.get(WORKSPACE_KEY)
      if (row) {
        await db.kv.put({
          key: WORKSPACE_KEY,
          value: { ...row.value, tabIds: [...row.value.tabIds, copy.id] },
        })
        await markWorkspaceDirtyInTx()
      }

      return copy
    },
  )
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
