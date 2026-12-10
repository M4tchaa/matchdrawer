import Dexie, { type Table } from 'dexie'
import type { SceneRow, Tab, Workspace } from '../types'

export const WORKSPACE_KEY = 'workspace'

export type WorkspaceRow = {
  key: typeof WORKSPACE_KEY
  value: Workspace
}

/**
 * `tabs` holds metadata only, `scenes` holds the (potentially large) serialized
 * boards, so startup never has to load every image into memory.
 */
class DrawerDB extends Dexie {
  tabs!: Table<Tab, string>
  scenes!: Table<SceneRow, string>
  kv!: Table<WorkspaceRow, string>

  constructor() {
    super('matchdrawer')
    this.version(1).stores({
      tabs: 'id, name, updatedAt',
      scenes: 'id',
      kv: 'key',
    })
  }
}

export const db = new DrawerDB()
