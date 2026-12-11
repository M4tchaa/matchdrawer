// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./editor/scene', () => ({
  serializeSnapshot: (snapshot: { elements: unknown[] }) =>
    JSON.stringify({ type: 'excalidraw', elements: snapshot.elements }),
}))

// These modules pull in the Excalidraw bundle for exports; keep the shell
// tests focused on tabs and storage.
vi.mock('./files/excalidraw', () => ({
  readExcalidrawFile: vi.fn(async (file: File) => ({
    name: file.name,
    scene: '',
  })),
  saveExcalidrawFile: vi.fn(),
  serializeScene: vi.fn(() => '{"type":"excalidraw","elements":[]}'),
}))

vi.mock('./files/image', () => ({
  exportPng: vi.fn(async () => {}),
  exportSvg: vi.fn(async () => {}),
  copyImage: vi.fn(async () => {}),
}))

vi.mock('./editor/ExcalidrawBoard', async () => {
  const { useEffect } = await import('react')
  const fakeApi = {
    getSceneElements: () => [],
    getAppState: () => ({}),
    getFiles: () => ({}),
  }

  return {
    ExcalidrawBoard: ({
      scene,
      onSceneChange,
      onApiReady,
      gridModeEnabled,
      objectsSnapModeEnabled,
      zenModeEnabled,
      viewModeEnabled,
    }: {
      scene: string
      onSceneChange: (snapshot: {
        elements: unknown[]
        appState: object
        files: object
      }) => void
      onApiReady?: (api: typeof fakeApi) => void
      gridModeEnabled?: boolean
      objectsSnapModeEnabled?: boolean
      zenModeEnabled?: boolean
      viewModeEnabled?: boolean
    }) => {
      useEffect(() => {
        onApiReady?.(fakeApi)
      }, [onApiReady])

      return (
        <div
          data-testid="board"
          data-grid={gridModeEnabled}
          data-snap={objectsSnapModeEnabled}
          data-zen={zenModeEnabled}
          data-view-only={viewModeEnabled}
        >
          <span data-testid="scene">{scene}</span>
          <button
            type="button"
            onClick={() =>
              onSceneChange({
                elements: [{ id: 'rect-1' }],
                appState: {},
                files: {},
              })
            }
          >
            draw
          </button>
        </div>
      )
    },
  }
})

import App from './App'
import { exportPng } from './files/image'
import { db } from './storage/db'

async function resetDb() {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, db.sync, async () => {
    await db.tabs.clear()
    await db.scenes.clear()
    await db.kv.clear()
    await db.sync.clear()
  })
}

function waitForDebounce() {
  return new Promise((resolve) => setTimeout(resolve, 700))
}

beforeEach(async () => {
  await resetDb()
  localStorage.clear()
  vi.clearAllMocks()
})

afterEach(() => {
  cleanup()
})

describe('App persistence', () => {
  it('seeds two boards on first run', async () => {
    render(<App />)

    expect(await screen.findByRole('tab', { name: 'Untitled 1' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Untitled 2' })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('scene')).toBeTruthy())
  })

  it('saves after the debounce and restores the scene when switching back', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(screen.getByRole('button', { name: 'draw' }))
    await waitForDebounce()

    fireEvent.click(screen.getByRole('tab', { name: 'Untitled 2' }))
    await waitFor(() => expect(screen.getByTestId('scene').textContent).toBe(''))

    fireEvent.click(screen.getByRole('tab', { name: 'Untitled 1' }))
    await waitFor(() =>
      expect(screen.getByTestId('scene').textContent).toContain('rect-1'),
    )
  })

  it('restores the active board after a reload', async () => {
    const first = render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(screen.getByRole('button', { name: 'draw' }))
    await waitForDebounce()
    first.unmount()

    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })
    await waitFor(() =>
      expect(screen.getByTestId('scene').textContent).toContain('rect-1'),
    )
  })
})

describe('tab management', () => {
  it('renames a board by double-clicking its tab', async () => {
    render(<App />)
    const tab = await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.doubleClick(tab)
    const input = screen.getByRole('textbox', { name: 'Board name' })
    fireEvent.change(input, { target: { value: 'Sketches' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('tab', { name: 'Sketches' })).toBeTruthy()
  })

  it('renames a board from the tab menu', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(
      screen.getByRole('button', { name: 'Board actions for Untitled 1' }),
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))

    const input = await screen.findByRole('textbox', { name: 'Board name' })
    fireEvent.change(input, { target: { value: 'Menu rename' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('tab', { name: 'Menu rename' })).toBeTruthy()
  })

  it('duplicates a board and switches to the copy', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(
      screen.getByRole('button', { name: 'Board actions for Untitled 1' }),
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate' }))

    const copy = await screen.findByRole('tab', { name: 'Untitled 1 copy' })
    expect(copy.getAttribute('aria-selected')).toBe('true')
  })

  it('deletes a board after confirming', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(
      screen.getByRole('button', { name: 'Board actions for Untitled 2' }),
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    await waitFor(() =>
      expect(screen.queryByRole('tab', { name: 'Untitled 2' })).toBeNull(),
    )
  })

  it('reorders a board from the tab menu', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(
      screen.getByRole('button', { name: 'Board actions for Untitled 1' }),
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move right' }))

    await waitFor(() => {
      const names = screen.getAllByRole('tab').map((tab) => tab.textContent)
      expect(names).toEqual(['Untitled 2', 'Untitled 1'])
    })
  })

  it('creates and closes boards with keyboard shortcuts', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.keyDown(window, { key: 'n', code: 'KeyN', altKey: true })
    expect(await screen.findByRole('tab', { name: 'Untitled 3' })).toBeTruthy()

    fireEvent.keyDown(window, { key: 'w', code: 'KeyW', altKey: true })
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete board' }))

    await waitFor(() =>
      expect(screen.queryByRole('tab', { name: 'Untitled 3' })).toBeNull(),
    )
  })

  it('switches boards with Ctrl+K', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true })
    const input = await screen.findByPlaceholderText('Switch board…')
    fireEvent.change(input, { target: { value: 'Untitled 2' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: 'Untitled 2' }).getAttribute('aria-selected'),
      ).toBe('true'),
    )
  })
})

describe('files', () => {
  it('opens the export dialog and exports PNG', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(screen.getByRole('button', { name: 'File' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Export PNG…' }))

    const dialog = await screen.findByRole('dialog', { name: 'Export PNG' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Export' }))

    await waitFor(() => expect(exportPng).toHaveBeenCalled())
  })

  it('imports a backup and asks about conflicting boards', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    const [local] = await db.tabs.toArray()
    const backup = {
      app: 'matchdrawer-backup',
      version: 1,
      workspace: {
        version: 1,
        tabIds: [],
        activeTabId: local.id,
        theme: 'light',
      },
      tabs: [
        {
          id: local.id,
          name: 'Conflicting',
          createdAt: 1,
          updatedAt: 2,
          scene: '',
        },
        {
          id: 'imported-id',
          name: 'Imported',
          createdAt: 1,
          updatedAt: 2,
          scene: '',
        },
      ],
    }
    const file = new File([JSON.stringify(backup)], 'backup.json', {
      type: 'application/json',
    })

    fireEvent.change(screen.getByTestId('backup-input'), {
      target: { files: [file] },
    })

    const dialog = await screen.findByRole('dialog', {
      name: 'Some boards already exist',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }))

    expect(await screen.findByRole('tab', { name: 'Imported' })).toBeTruthy()
    expect(
      await screen.findByRole('tab', { name: 'Conflicting (imported)' }),
    ).toBeTruthy()
  })
})

describe('views', () => {
  it('toggles grid and view-only from the View menu', async () => {
    render(<App />)
    await screen.findByRole('tab', { name: 'Untitled 1' })

    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Grid' }))
    await waitFor(() =>
      expect(screen.getByTestId('board').getAttribute('data-grid')).toBe('true'),
    )

    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    fireEvent.click(
      await screen.findByRole('menuitemcheckbox', { name: 'View-only' }),
    )
    await waitFor(() =>
      expect(screen.getByTestId('board').getAttribute('data-view-only')).toBe(
        'true',
      ),
    )
  })
})
