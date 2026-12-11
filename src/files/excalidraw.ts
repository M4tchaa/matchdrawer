import {
  MIME_TYPES,
  loadSceneOrLibraryFromBlob,
  serializeAsJSON,
} from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { downloadBlob } from './download'
import { sanitizeFilename } from './filename'

export function serializeScene(api: ExcalidrawImperativeAPI): string {
  return serializeAsJSON(
    api.getSceneElements(),
    api.getAppState(),
    api.getFiles(),
    'local',
  )
}

export function saveExcalidrawFile(
  api: ExcalidrawImperativeAPI,
  name: string,
): void {
  const json = serializeScene(api)
  downloadBlob(
    new Blob([json], { type: MIME_TYPES.excalidraw }),
    `${sanitizeFilename(name)}.excalidraw`,
  )
}

export type OpenedScene = {
  name: string
  scene: string
}

export async function readExcalidrawFile(file: File): Promise<OpenedScene> {
  let result: Awaited<ReturnType<typeof loadSceneOrLibraryFromBlob>>
  try {
    result = await loadSceneOrLibraryFromBlob(file, null, null)
  } catch {
    throw new Error('That file is not a valid MatchDrawer board.')
  }

  if (result.type !== MIME_TYPES.excalidraw) {
    throw new Error('That file is not a MatchDrawer board.')
  }

  return {
    name: file.name.replace(/\.excalidraw$/i, '').trim() || 'Imported board',
    scene: serializeAsJSON(
      result.data.elements,
      result.data.appState,
      result.data.files,
      'local',
    ),
  }
}
