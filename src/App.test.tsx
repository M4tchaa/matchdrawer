// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./editor/scene', () => ({
  serializeSnapshot: (snapshot: { elements: unknown[] }) =>
    JSON.stringify({ type: 'excalidraw', elements: snapshot.elements }),
}))

vi.mock('./editor/ExcalidrawBoard', () => ({
  ExcalidrawBoard: ({
    scene,
    onSceneChange,
  }: {
    scene: string
    onSceneChange: (snapshot: {
      elements: unknown[]
      appState: object
      files: object
    }) => void
  }) => (
    <div>
      <span data-testid="scene">{scene}</span>
      <button
        type="button"
        onClick={() =>
          onSceneChange({ elements: [{ id: 'rect-1' }], appState: {}, files: {} })
        }
      >
        draw
      </button>
    </div>
  ),
}))

import App from './App'
import { db } from './storage/db'

async function resetDb() {
  await db.transaction('rw', db.tabs, db.scenes, db.kv, async () => {
    await db.tabs.clear()
    await db.scenes.clear()
    await db.kv.clear()
  })
}

function waitForDebounce() {
  return new Promise((resolve) => setTimeout(resolve, 700))
}

beforeEach(async () => {
  await resetDb()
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
