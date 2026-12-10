export type Theme = 'light' | 'dark'

/** Tab metadata shown in the tab bar. The board scene lives in its own table. */
export type Tab = {
  id: string
  name: string
  createdAt: number
  updatedAt: number
}

/** Serialized Excalidraw scene (output of `serializeAsJSON`). */
export type SceneRow = {
  id: string
  scene: string
}

/** Single source of truth for tab order, the active tab and the theme. */
export type Workspace = {
  version: number
  tabIds: string[]
  activeTabId: string
  theme: Theme
}

export type BackupTab = Tab & { scene: string }

export type BackupFile = {
  app: 'matchdrawer-backup'
  version: 1
  workspace: Workspace
  tabs: BackupTab[]
}

export type ConflictChoice = 'replace' | 'copy' | 'skip'

/** Local sync bookkeeping, persisted in Dexie. */
export type SyncState = {
  lastPulledAt: number
  workspaceSyncedAt: number
  dirtyTabIds: string[]
  deletedTabIds: string[]
  workspaceDirty: boolean
  initialized: boolean
}
