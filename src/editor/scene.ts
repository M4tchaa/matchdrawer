import { serializeAsJSON } from '@excalidraw/excalidraw'
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types'
import type { OrderedExcalidrawElement } from '@excalidraw/excalidraw/element/types'

/** Latest raw editor state, kept in memory until a debounced flush serializes it. */
export type SceneSnapshot = {
  elements: readonly OrderedExcalidrawElement[]
  appState: AppState
  files: BinaryFiles
}

export function serializeSnapshot(snapshot: SceneSnapshot): string {
  return serializeAsJSON(
    snapshot.elements,
    snapshot.appState,
    snapshot.files,
    'local',
  )
}
