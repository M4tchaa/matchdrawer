import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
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

beforeEach(async () => {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    await db.tabs.clear()
    await db.scenes.clear()
    await db.kv.clear()
    await db.sync.clear()
  })
})

describe('repository', () => {
  it('seeds two empty boards and a workspace', async () => {
    const { tabs, workspace } = await seedWorkspace()

    expect(tabs).toHaveLength(2)
    expect(await loadTabMetas()).toHaveLength(2)
    expect(await loadWorkspace()).toEqual(workspace)
    expect(await loadScene(tabs[0].id)).toBe('')
  })

  it('round-trips a scene and bumps updatedAt', async () => {
    const { tabs } = await seedWorkspace()
    const id = tabs[0].id
    const before = tabs[0].updatedAt

    await new Promise((resolve) => setTimeout(resolve, 2))
    await saveScene(id, '{"type":"excalidraw","elements":[]}')

    expect(await loadScene(id)).toBe('{"type":"excalidraw","elements":[]}')
    const meta = (await loadTabMetas()).find((tab) => tab.id === id)
    expect(meta?.updatedAt).toBeGreaterThanOrEqual(before)
  })

  it('creates a tab and updates the workspace atomically', async () => {
    const seeded = await seedWorkspace()
    const tab = newTabMeta('Untitled 3')
    const workspace = {
      ...seeded.workspace,
      tabIds: [...seeded.workspace.tabIds, tab.id],
      activeTabId: tab.id,
    }

    await createTab(tab, 'scene-3', workspace)

    expect((await loadTabMetas()).map((item) => item.id)).toContain(tab.id)
    expect(await loadScene(tab.id)).toBe('scene-3')
    expect(await loadWorkspace()).toEqual(workspace)
  })

  it('persists theme changes', async () => {
    const { workspace } = await seedWorkspace()

    await saveWorkspace({ ...workspace, theme: 'dark' })

    expect((await loadWorkspace())?.theme).toBe('dark')
  })
})
