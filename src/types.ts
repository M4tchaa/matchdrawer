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
