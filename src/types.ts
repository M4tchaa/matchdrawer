export type Theme = 'light' | 'dark'

/**
 * One tab = one independent board. `scene` is the Excalidraw-serialized JSON
 * string (output of `serializeAsJSON`), restored on load with `restore()`.
 */
export type Tab = {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  scene: string
}

/** Single source of truth for tab order and the active tab. */
export type Workspace = {
  version: number
  tabIds: string[]
  activeTabId: string
  theme: Theme
}
