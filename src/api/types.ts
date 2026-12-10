import type { Theme } from '../types'

export type SyncPushTab = {
  id: string
  name: string
  scene: string
}

export type SyncWorkspacePayload = {
  tabIds: string[]
  activeTabId: string
  theme: Theme
}

export type SyncPushBody = {
  tabs?: SyncPushTab[]
  deletes?: string[]
  workspace?: SyncWorkspacePayload
}

export type SyncApplied = {
  id: string
  rev: number
  updatedAt: number
}

export type SyncPushResponse = {
  applied: SyncApplied[]
  serverTime: number
}

export type SyncPullTab = {
  id: string
  name: string
  scene: string
  createdAt: number
  updatedAt: number
  rev: number
}

export type SyncPullResponse = {
  tabs: SyncPullTab[]
  deleted: Array<{ id: string; updatedAt: number }>
  workspace: (SyncWorkspacePayload & { updatedAt: number }) | null
  serverTime: number
}
