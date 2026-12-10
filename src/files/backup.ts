import { loadScene, loadTabMetas } from '../storage/repository'
import type { BackupFile, BackupTab, Tab, Workspace } from '../types'
import { dateStamp, downloadBlob } from './download'

export async function exportBackup(workspace: Workspace): Promise<void> {
  const metas = await loadTabMetas()
  const byId = new Map(metas.map((tab) => [tab.id, tab]))
  const ordered = workspace.tabIds
    .map((id) => byId.get(id))
    .filter((tab): tab is Tab => Boolean(tab))

  const tabs: BackupTab[] = await Promise.all(
    ordered.map(async (tab) => ({ ...tab, scene: await loadScene(tab.id) })),
  )

  const payload: BackupFile = {
    app: 'matchdrawer-backup',
    version: 1,
    workspace,
    tabs,
  }

  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `matchdrawer-backup-${dateStamp()}.json`,
  )
}

export function parseBackupData(value: unknown): BackupFile {
  if (!isBackupFile(value)) {
    throw new Error('That file is not a MatchDrawer backup.')
  }
  return value
}

export async function parseBackupFile(file: File): Promise<BackupFile> {
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That backup is not valid JSON.')
  }
  return parseBackupData(parsed)
}

function isBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  if (data.app !== 'matchdrawer-backup' || data.version !== 1) return false
  if (!Array.isArray(data.tabs)) return false

  return data.tabs.every((item) => {
    if (!item || typeof item !== 'object') return false
    const tab = item as Record<string, unknown>
    return (
      typeof tab.id === 'string' &&
      typeof tab.name === 'string' &&
      typeof tab.createdAt === 'number' &&
      typeof tab.updatedAt === 'number' &&
      typeof tab.scene === 'string'
    )
  })
}
