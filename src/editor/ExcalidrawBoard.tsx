import { useState } from 'react'
import { Excalidraw, MainMenu, restore } from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { SceneSnapshot } from './scene'
import type { Theme } from '../types'

export type BoardMenuActions = {
  openFile: () => void
  saveFile: () => void
  exportPng: () => void
  exportSvg: () => void
  share: () => void
  canShare: boolean
  help: () => void
}

const GITHUB_URL = 'https://github.com/M4tchaa/matchdrawer'

type Props = {
  scene: string
  theme: Theme
  onSceneChange: (snapshot: SceneSnapshot) => void
  menuActions: BoardMenuActions
  onApiReady?: (api: ExcalidrawImperativeAPI) => void
  gridModeEnabled?: boolean
  objectsSnapModeEnabled?: boolean
  zenModeEnabled?: boolean
  viewModeEnabled?: boolean
}

/** Parse and restore a serialized scene. Returns null for an empty/invalid scene. */
function parseScene(scene: string) {
  if (!scene) return null
  try {
    return restore(JSON.parse(scene), null, null)
  } catch (error) {
    console.error('[matchdrawer] failed to restore scene', error)
    return null
  }
}

export function ExcalidrawBoard({
  scene,
  theme,
  onSceneChange,
  menuActions,
  onApiReady,
  gridModeEnabled,
  objectsSnapModeEnabled,
  zenModeEnabled,
  viewModeEnabled,
}: Props) {
  // Capture the initial scene only on mount. The component is remounted per
  // tab (via key), so this is always the active tab's scene at open time.
  const [initialData] = useState(() => parseScene(scene))

  return (
    <div
      id="board-panel"
      className="board"
      role="tabpanel"
      aria-label="Board"
    >
      <Excalidraw
        initialData={initialData}
        theme={theme}
        aiEnabled={false}
        gridModeEnabled={gridModeEnabled}
        objectsSnapModeEnabled={objectsSnapModeEnabled}
        zenModeEnabled={zenModeEnabled}
        viewModeEnabled={viewModeEnabled}
        excalidrawAPI={onApiReady}
        onChange={(elements, appState, files) => {
          onSceneChange({ elements, appState, files })
        }}
      >
        <MainMenu>
          <MainMenu.Item onSelect={menuActions.openFile}>
            Open board file…
          </MainMenu.Item>
          <MainMenu.Item onSelect={menuActions.saveFile}>
            Save board file
          </MainMenu.Item>
          <MainMenu.Item onSelect={menuActions.exportPng}>
            Export PNG…
          </MainMenu.Item>
          <MainMenu.Item onSelect={menuActions.exportSvg}>
            Export SVG…
          </MainMenu.Item>
          <MainMenu.Item
            onSelect={menuActions.share}
            disabled={!menuActions.canShare}
          >
            Share board…
          </MainMenu.Item>
          <MainMenu.Separator />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
          <MainMenu.Item onSelect={menuActions.help}>Help</MainMenu.Item>
          <MainMenu.Separator />
          <MainMenu.ItemLink
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </MainMenu.ItemLink>
        </MainMenu>
      </Excalidraw>
    </div>
  )
}
