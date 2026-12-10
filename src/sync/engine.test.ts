import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { db } from '../storage/db'
import {
  createDefaultSyncState,
  loadSyncState,
  loadTabMetas,
  loadWorkspace,
  saveScene,
  saveSyncState,
  seedWorkspace,
} from '../storage/repository'
import { MergeRequiredError, syncOnce } from './engine'

vi.mock('../api/client', () => ({
  api: {
    pull: vi.fn(),
    push: vi.fn(),
  },
}))

const mockApi = vi.mocked(api)

async function resetDb() {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    await db.tabs.clear()
    await db.scenes.clear()
    await db.kv.clear()
    await db.sync.clear()
  })
}

beforeEach(async () => {
  await resetDb()
  vi.clearAllMocks()
})

describe('sync engine', () => {
  it('uploads all local boards when the cloud is empty', async () => {
    const { tabs } = await seedWorkspace()
    mockApi.pull.mockResolvedValue({
      tabs: [],
      deleted: [],
      workspace: null,
      serverTime: 1000,
    })
    mockApi.push.mockResolvedValue({
      applied: tabs.map((tab) => ({
        id: tab.id,
        rev: 1,
        updatedAt: 1001,
      })),
      serverTime: 1000,
    })

    const outcome = await syncOnce('token')

    expect(outcome.pushed).toBe(true)
    expect(mockApi.push).toHaveBeenCalledTimes(1)
    const body = mockApi.push.mock.calls[0][1]
    expect(body.tabs).toHaveLength(2)
    expect(body.workspace?.tabIds).toHaveLength(2)
    expect((await loadSyncState()).initialized).toBe(true)
  })

  it('pulls newer remote tabs and the workspace', async () => {
    const { tabs } = await seedWorkspace()
    await saveSyncState({
      ...createDefaultSyncState(),
      initialized: true,
      lastPulledAt: 500,
      workspaceSyncedAt: 500,
    })
    mockApi.pull.mockResolvedValue({
      tabs: [
        {
          id: 'remote-1',
          name: 'Remote',
          scene: '{}',
          createdAt: 1,
          updatedAt: 2000,
          rev: 1,
        },
      ],
      deleted: [],
      workspace: {
        tabIds: [tabs[0].id, 'remote-1'],
        activeTabId: tabs[0].id,
        theme: 'dark',
        updatedAt: 2000,
      },
      serverTime: 2000,
    })
    mockApi.push.mockResolvedValue({ applied: [], serverTime: 2000 })

    const outcome = await syncOnce('token')

    expect(outcome.pulled).toBe(true)
    expect((await loadTabMetas()).some((tab) => tab.id === 'remote-1')).toBe(
      true,
    )
    expect((await loadWorkspace())?.theme).toBe('dark')
  })

  it('pushes a dirty tab and aligns its local timestamp with the server', async () => {
    const { tabs } = await seedWorkspace()
    await saveSyncState({
      ...createDefaultSyncState(),
      initialized: true,
      lastPulledAt: 500,
      workspaceSyncedAt: 500,
    })
    await saveScene(tabs[0].id, '{"elements":[]}')

    mockApi.push.mockResolvedValue({
      applied: [{ id: tabs[0].id, rev: 2, updatedAt: 3000 }],
      serverTime: 3000,
    })
    mockApi.pull.mockResolvedValue({
      tabs: [],
      deleted: [],
      workspace: null,
      serverTime: 3000,
    })

    const outcome = await syncOnce('token')

    expect(outcome.pushed).toBe(true)
    expect(mockApi.push).toHaveBeenCalled()
    const meta = (await loadTabMetas()).find((tab) => tab.id === tabs[0].id)
    expect(meta?.updatedAt).toBe(3000)
    expect((await loadSyncState()).dirtyTabIds).toEqual([])
  })

  it('requires a choice when both sides already have boards', async () => {
    await seedWorkspace()
    const metas = await loadTabMetas()
    await saveScene(metas[0].id, '{"elements":[]}')
    await saveSyncState(createDefaultSyncState())

    mockApi.pull.mockResolvedValue({
      tabs: [
        {
          id: 'remote-1',
          name: 'Remote',
          scene: '{}',
          createdAt: 1,
          updatedAt: 2000,
          rev: 1,
        },
      ],
      deleted: [],
      workspace: null,
      serverTime: 2000,
    })

    await expect(syncOnce('token')).rejects.toBeInstanceOf(MergeRequiredError)
  })
})
