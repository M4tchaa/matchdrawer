import { useState } from 'react'
import { Excalidraw, restore, serializeAsJSON } from '@excalidraw/excalidraw'
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types'
import type { OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types'
import type { Theme } from '../types'

type Props = {
  scene: string
  theme: Theme
  onSceneChange: (scene: string) => void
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

export function ExcalidrawBoard({ scene, theme, onSceneChange }: Props) {
  // Capture the initial scene only on mount. The component is remounted per
  // tab (via key), so this is always the active tab's scene at open time.
  const [initialData] = useState(() => parseScene(scene))

  return (
    <div className="board">
      <Excalidraw
        initialData={initialData}
        theme={theme}
        aiEnabled={false}
        onChange={(
          elements: readonly OrderedExcalidrawElement[],
          appState: AppState,
          files: BinaryFiles,
        ) => {
          onSceneChange(serializeAsJSON(elements, appState, files, 'local'))
        }}
      />
    </div>
  )
}
