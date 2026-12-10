import {
  exportToBlob,
  exportToClipboard,
  exportToSvg,
} from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { downloadBlob } from './download'
import { sanitizeFilename } from './filename'

export type ExportFormat = 'png' | 'svg'

export type ExportOptions = {
  scale: number
  background: boolean
  darkMode: boolean
}

function exportAppState(api: ExcalidrawImperativeAPI, options: ExportOptions) {
  return {
    ...api.getAppState(),
    exportScale: options.scale,
    exportBackground: options.background,
    exportWithDarkMode: options.darkMode,
  }
}

export async function exportPng(
  api: ExcalidrawImperativeAPI,
  name: string,
  options: ExportOptions,
): Promise<void> {
  const blob = await exportToBlob({
    elements: api.getSceneElements(),
    appState: exportAppState(api, options),
    files: api.getFiles(),
    mimeType: 'image/png',
  })
  downloadBlob(blob, `${sanitizeFilename(name)}.png`)
}

export async function exportSvg(
  api: ExcalidrawImperativeAPI,
  name: string,
  options: ExportOptions,
): Promise<void> {
  const svg = await exportToSvg({
    elements: api.getSceneElements(),
    appState: exportAppState(api, options),
    files: api.getFiles(),
  })
  const markup = new XMLSerializer().serializeToString(svg)
  downloadBlob(
    new Blob([markup], { type: 'image/svg+xml' }),
    `${sanitizeFilename(name)}.svg`,
  )
}

export async function copyImage(
  api: ExcalidrawImperativeAPI,
  options: ExportOptions,
): Promise<void> {
  await exportToClipboard({
    elements: api.getSceneElements(),
    appState: exportAppState(api, options),
    files: api.getFiles(),
    type: 'png',
  })
}
