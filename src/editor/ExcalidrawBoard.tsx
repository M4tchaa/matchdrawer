import { useState } from 'react'
import { Excalidraw, restore } from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import type { SceneSnapshot } from './scene'
import type { Theme } from '../types'

type Props = {
  scene: string
  theme: Theme
  onSceneChange: (snapshot: SceneSnapshot) => void
  onApiReady?: (api: ExcalidrawImperativeAPI) => void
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
  onApiReady,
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
        excalidrawAPI={onApiReady}
        onChange={(elements, appState, files) => {
          onSceneChange({ elements, appState, files })
        }}
      />
    </div>
  )
}
