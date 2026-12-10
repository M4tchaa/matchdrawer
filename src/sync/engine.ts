import { api } from '../api/client'
import type { SyncPullResponse, SyncPushBody, SyncPushTab } from '../api/types'
import {
  applyRemoteDelete,
  applyRemoteTab,
  applyRemoteWorkspace,
  getTabMeta,
  loadScene,
  loadSyncState,
  loadTabMetas,
  loadWorkspace,
  saveSyncState,
  setTabSyncedAt,
} from '../storage/repository'
import type { SyncState, Tab, Workspace } from '../types'

export type FirstSyncMode = 'upload' | 'download'

export type SyncOutcome = {
  activeChanged: boolean
  pulled: boolean
  pushed: boolean
  notice?: string
}

export class MergeRequiredError extends Error {
  readonly localCount: number
  readonly cloudCount: number

  constructor(localCount: number, cloudCount: number) {
    super('Both this device and the cloud have boards')
    this.name = 'MergeRequiredError'
    this.localCount = localCount
    this.cloudCount = cloudCount
  }
}

type LocalTab = { tab: Tab; scene: string }

async function loadLocalTabs(): Promise<LocalTab[]> {
  const metas = await loadTabMetas()
  return Promise.all(
    metas.map(async (tab) => ({ tab, scene: await loadScene(tab.id) })),
  )
}

async function applyCloud(
  pull: SyncPullResponse,
  localWorkspace: Workspace | null,
): Promise<boolean> {
  let activeChanged = false

  for (const remote of pull.tabs) {
    await applyRemoteTab(
      {
        id: remote.id,
        name: remote.name,
        createdAt: remote.createdAt,
        updatedAt: remote.updatedAt,
      },
      remote.scene,
    )
    if (remote.id === localWorkspace?.activeTabId) activeChanged = true
  }

  if (pull.tabs.length > 0) {
    const tabIds = pull.workspace?.tabIds ?? pull.tabs.map((tab) => tab.id)
    const candidate = localWorkspace?.activeTabId
    const remoteActive =
      pull.workspace?.activeTabId ?? pull.tabs[0]?.id ?? ''
    const activeTabId =
      candidate && tabIds.includes(candidate) ? candidate : remoteActive
    await applyRemoteWorkspace({
      version: 1,
      tabIds,
      activeTabId,
      theme: pull.workspace?.theme ?? localWorkspace?.theme ?? 'light',
    })
    if (activeTabId !== localWorkspace?.activeTabId) activeChanged = true
  }

  return activeChanged
}

async function uploadAll(
  token: string,
  local: LocalTab[],
  serverTime: number,
  deleteIds: string[],
): Promise<void> {
  if (deleteIds.length > 0) {
    await api.push(token, { deletes: deleteIds })
  }

  const tabs: SyncPushTab[] = local.map(({ tab, scene }) => ({
    id: tab.id,
    name: tab.name,
    scene,
  }))
  const workspace = await loadWorkspace()
  const body: SyncPushBody = {
    tabs,
    workspace: workspace
      ? {
          tabIds: workspace.tabIds.filter((id) =>
            tabs.some((tab) => tab.id === id),
          ),
          activeTabId: workspace.activeTabId,
          theme: workspace.theme,
        }
      : undefined,
  }
  const response = await api.push(token, body)

  for (const applied of response.applied) {
    await setTabSyncedAt(applied.id, applied.updatedAt)
  }

  const state = await loadSyncState()
  await saveSyncState({
    ...state,
    initialized: true,
    lastPulledAt: Math.max(serverTime, response.serverTime),
    workspaceSyncedAt: response.serverTime,
    dirtyTabIds: [],
    deletedTabIds: [],
    workspaceDirty: false,
  })
}

async function firstSync(
  token: string,
  state: SyncState,
): Promise<SyncOutcome> {
  const pull = await api.pull(token, 0)
  const local = await loadLocalTabs()
  const cloudHasData = pull.tabs.length > 0

  if (!cloudHasData) {
    await uploadAll(token, local, pull.serverTime, [])
    return { activeChanged: false, pulled: true, pushed: true }
  }

  const pristine = local.every(
    ({ tab, scene }) =>
      scene === '' && /^Untitled \d+$/.test(tab.name),
  )

  if (!pristine) {
    throw new MergeRequiredError(local.length, pull.tabs.length)
  }

  for (const { tab } of local) {
    await applyRemoteDelete(tab.id)
  }
  const localWorkspace = await loadWorkspace()
  const activeChanged = await applyCloud(pull, localWorkspace)

  await saveSyncState({
    ...state,
    initialized: true,
    lastPulledAt: pull.serverTime,
    workspaceSyncedAt: pull.workspace?.updatedAt ?? pull.serverTime,
    dirtyTabIds: [],
    deletedTabIds: [],
    workspaceDirty: false,
  })

  return { activeChanged, pulled: true, pushed: false }
}

async function pushDirty(
  token: string,
  state: SyncState,
): Promise<{ state: SyncState; pushed: boolean }> {
  const tabs: SyncPushTab[] = []
  const snapshots = new Map<string, number>()

  for (const id of state.dirtyTabIds) {
    const tab = await getTabMeta(id)
    if (!tab) continue
    tabs.push({ id, name: tab.name, scene: await loadScene(id) })
    snapshots.set(id, tab.updatedAt)
  }

  const deletes = [...state.deletedTabIds]
  let workspace: SyncPushBody['workspace']
  if (state.workspaceDirty) {
    const current = await loadWorkspace()
    if (current) {
      workspace = {
        tabIds: current.tabIds,
        activeTabId: current.activeTabId,
        theme: current.theme,
      }
    }
  }

  if (tabs.length === 0 && deletes.length === 0 && !workspace) {
    return { state, pushed: false }
  }

  const response = await api.push(token, {
    tabs: tabs.length > 0 ? tabs : undefined,
    deletes: deletes.length > 0 ? deletes : undefined,
    workspace,
  })

  const latest = await loadSyncState()
  const remaining: string[] = []
  for (const id of latest.dirtyTabIds) {
    const snapshot = snapshots.get(id)
    if (snapshot === undefined) {
      remaining.push(id)
      continue
    }
    const current = await getTabMeta(id)
    if (current && current.updatedAt === snapshot) continue
    remaining.push(id)
  }
  latest.dirtyTabIds = remaining

  for (const applied of response.applied) {
    const snapshot = snapshots.get(applied.id)
    if (snapshot === undefined) continue
    const current = await getTabMeta(applied.id)
    if (current && current.updatedAt === snapshot) {
      await setTabSyncedAt(applied.id, applied.updatedAt)
    }
  }
  latest.deletedTabIds = latest.deletedTabIds.filter(
    (id) => !deletes.includes(id),
  )
  if (workspace) {
    latest.workspaceDirty = false
    latest.workspaceSyncedAt = response.serverTime
  }
  await saveSyncState(latest)

  return { state: latest, pushed: true }
}

async function applyPull(
  pull: SyncPullResponse,
  state: SyncState,
): Promise<{ activeChanged: boolean; changed: boolean; notice?: string }> {
  const localWorkspace = await loadWorkspace()
  const activeId = localWorkspace?.activeTabId ?? ''
  const changedNames: string[] = []
  let activeChanged = false
  let changed = false

  for (const remote of pull.tabs) {
    const local = await getTabMeta(remote.id)
    if (local && remote.updatedAt <= local.updatedAt) continue

    await applyRemoteTab(
      {
        id: remote.id,
        name: remote.name,
        createdAt: remote.createdAt,
        updatedAt: remote.updatedAt,
      },
      remote.scene,
    )
    changed = true
    if (local) changedNames.push(remote.name)
    if (remote.id === activeId) activeChanged = true
  }

  for (const deleted of pull.deleted) {
    const local = await getTabMeta(deleted.id)
    if (!local) continue
    await applyRemoteDelete(deleted.id)
    changed = true
    changedNames.push(local.name)
    if (deleted.id === activeId) activeChanged = true
  }

  if (
    pull.workspace &&
    pull.workspace.updatedAt > state.workspaceSyncedAt &&
    !state.workspaceDirty
  ) {
    const candidate = localWorkspace?.activeTabId
    const activeTabId =
      candidate && pull.workspace.tabIds.includes(candidate)
        ? candidate
        : pull.workspace.activeTabId
    await applyRemoteWorkspace({
      version: 1,
      tabIds: pull.workspace.tabIds,
      activeTabId,
      theme: pull.workspace.theme,
    })
    if (activeTabId !== candidate) activeChanged = true
    state.workspaceSyncedAt = pull.workspace.updatedAt
  }

  return {
    activeChanged,
    changed,
    notice:
      changedNames.length > 0
        ? `Updated from another device: ${changedNames.slice(0, 3).join(', ')}${
            changedNames.length > 3 ? '…' : ''
          }`
        : undefined,
  }
}

export async function syncOnce(token: string): Promise<SyncOutcome> {
  const state = await loadSyncState()

  if (!state.initialized) {
    return firstSync(token, state)
  }

  const pushedState = await pushDirty(token, state)
  const pull = await api.pull(token, pushedState.state.lastPulledAt)
  const applied = await applyPull(pull, pushedState.state)

  await saveSyncState({
    ...pushedState.state,
    initialized: true,
    lastPulledAt: pull.serverTime,
  })

  return {
    activeChanged: applied.activeChanged,
    pulled: applied.changed,
    pushed: pushedState.pushed,
    notice: applied.notice,
  }
}

/** Resolve a first-run conflict by choosing the device or the cloud. */
export async function resolveFirstSync(
  token: string,
  mode: FirstSyncMode,
): Promise<SyncOutcome> {
  const state = await loadSyncState()
  const pull = await api.pull(token, 0)
  const localWorkspace = await loadWorkspace()

  if (mode === 'upload') {
    const local = await loadLocalTabs()
    const localIds = new Set(local.map(({ tab }) => tab.id))
    const cloudIds = pull.tabs
      .map((tab) => tab.id)
      .filter((id) => !localIds.has(id))
    await uploadAll(token, local, pull.serverTime, cloudIds)
    return { activeChanged: false, pulled: true, pushed: true }
  }

  const local = await loadLocalTabs()
  for (const { tab } of local) {
    await applyRemoteDelete(tab.id)
  }
  const activeChanged = await applyCloud(pull, localWorkspace)

  await saveSyncState({
    ...state,
    initialized: true,
    lastPulledAt: pull.serverTime,
    workspaceSyncedAt: pull.workspace?.updatedAt ?? pull.serverTime,
    dirtyTabIds: [],
    deletedTabIds: [],
    workspaceDirty: false,
  })

  return { activeChanged, pulled: true, pushed: false }
}
