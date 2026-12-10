import { useCallback, useRef, useState } from 'react'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { ExcalidrawBoard } from './editor/ExcalidrawBoard'
import { exportBackup, parseBackupFile } from './files/backup'
import { BackupConflictDialog } from './files/BackupConflictDialog'
import { readExcalidrawFile, saveExcalidrawFile } from './files/excalidraw'
import { ExportDialog } from './files/ExportDialog'
import {
  copyImage,
  exportPng,
  exportSvg,
  type ExportFormat,
  type ExportOptions,
} from './files/image'
import { useShortcuts } from './shortcuts/useShortcuts'
import { useTabs } from './storage/useTabs'
import { ConfirmDialog } from './tabs/ConfirmDialog'
import { TabBar } from './tabs/TabBar'
import { TabSwitcher } from './tabs/TabSwitcher'
import type { BackupFile, ConflictChoice, Workspace } from './types'
import { DropdownMenu, type DropdownItem } from './ui/DropdownMenu'

export default function App() {
  const {
    ready,
    tabs,
    activeId,
    activeScene,
    theme,
    storageError,
    dismissStorageError,
    selectTab,
    createNewTab,
    renameTab,
    deleteTab,
    duplicateTab,
    reorderTabs,
    moveTab,
    switchRelative,
    flushActive,
    importScene,
    importBackup,
    toggleTheme,
    handleSceneChange,
  } = useTabs()

  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [exportFormat, setExportFormat] = useState<ExportFormat | null>(null)
  const [pendingImport, setPendingImport] = useState<{
    backup: BackupFile
    conflicts: Array<{ id: string; name: string }>
  } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  const apiRef = useRef<{ api: ExcalidrawImperativeAPI; tabId: string } | null>(
    null,
  )
  const openInputRef = useRef<HTMLInputElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)

  const activeTab = tabs.find((tab) => tab.id === activeId)
  const pendingDeleteTab = tabs.find((tab) => tab.id === pendingDeleteId)

  const requestDelete = useCallback((id: string) => setPendingDeleteId(id), [])
  const cancelDelete = useCallback(() => setPendingDeleteId(null), [])
  const closeSwitcher = useCallback(() => setSwitcherOpen(false), [])
  const openSwitcher = useCallback(() => setSwitcherOpen(true), [])
  const closeExportDialog = useCallback(() => setExportFormat(null), [])
  const cancelImport = useCallback(() => setPendingImport(null), [])
  const dismissFileError = useCallback(() => setFileError(null), [])

  const handleApiReady = useCallback(
    (api: ExcalidrawImperativeAPI) => {
      apiRef.current = { api, tabId: activeId }
    },
    [activeId],
  )

  const getApi = useCallback(() => {
    const current = apiRef.current
    return current && current.tabId === activeId ? current.api : null
  }, [activeId])

  const handleConfirmDelete = useCallback(() => {
    const id = pendingDeleteId
    setPendingDeleteId(null)
    if (id) void deleteTab(id)
  }, [deleteTab, pendingDeleteId])

  const handleSwitcherSelect = useCallback(
    (id: string) => {
      setSwitcherOpen(false)
      void selectTab(id)
    },
    [selectTab],
  )

  const handleOpenFile = useCallback(
    async (file: File) => {
      setFileError(null)
      try {
        const opened = await readExcalidrawFile(file)
        await importScene(opened.name, opened.scene)
      } catch (error) {
        setFileError(
          error instanceof Error ? error.message : 'Could not open that file.',
        )
      }
    },
    [importScene],
  )

  const handleSaveFile = useCallback(() => {
    setFileError(null)
    const api = getApi()
    if (!api || !activeTab) {
      setFileError('The board is still loading. Try again in a moment.')
      return
    }
    try {
      saveExcalidrawFile(api, activeTab.name)
    } catch (error) {
      console.error('[matchdrawer] save failed', error)
      setFileError('Could not save that board.')
    }
  }, [activeTab, getApi])

  const handleExport = useCallback(
    async (format: ExportFormat, options: ExportOptions) => {
      setFileError(null)
      const api = getApi()
      if (!api || !activeTab) {
        setFileError('The board is still loading. Try again in a moment.')
        return
      }
      try {
        if (format === 'png') await exportPng(api, activeTab.name, options)
        else await exportSvg(api, activeTab.name, options)
      } catch (error) {
        console.error('[matchdrawer] export failed', error)
        setFileError(`Could not export the ${format.toUpperCase()}.`)
      }
    },
    [activeTab, getApi],
  )

  const handleCopy = useCallback(async () => {
    setFileError(null)
    const api = getApi()
    if (!api) {
      setFileError('The board is still loading. Try again in a moment.')
      return
    }
    try {
      await copyImage(api, { scale: 2, background: true, darkMode: false })
    } catch (error) {
      console.error('[matchdrawer] copy failed', error)
      setFileError(
        'Could not copy the image. Your browser may not allow clipboard access.',
      )
    }
  }, [getApi])

  const handleBackupExport = useCallback(async () => {
    setFileError(null)
    try {
      await flushActive()
      const workspace: Workspace = {
        version: 1,
        tabIds: tabs.map((tab) => tab.id),
        activeTabId: activeId,
        theme,
      }
      await exportBackup(workspace)
    } catch (error) {
      console.error('[matchdrawer] backup export failed', error)
      setFileError('Could not export the backup.')
    }
  }, [activeId, flushActive, tabs, theme])

  const handleBackupFile = useCallback(
    async (file: File) => {
      setFileError(null)
      try {
        const backup = await parseBackupFile(file)
        const localIds = new Set(tabs.map((tab) => tab.id))
        const conflicts = backup.tabs
          .filter((tab) => localIds.has(tab.id))
          .map((tab) => ({ id: tab.id, name: tab.name }))
        if (conflicts.length > 0) {
          setPendingImport({ backup, conflicts })
        } else {
          await importBackup(backup, {})
        }
      } catch (error) {
        setFileError(
          error instanceof Error
            ? error.message
            : 'Could not import that backup.',
        )
      }
    },
    [importBackup, tabs],
  )

  const handleImportConfirm = useCallback(
    (choices: Record<string, ConflictChoice>) => {
      const pending = pendingImport
      setPendingImport(null)
      if (pending) void importBackup(pending.backup, choices)
    },
    [importBackup, pendingImport],
  )

  useShortcuts(
    {
      onNew: createNewTab,
      onClose: () => {
        if (activeId) requestDelete(activeId)
      },
      onPrev: () => switchRelative(-1),
      onNext: () => switchRelative(1),
      onOpenSwitcher: openSwitcher,
    },
    ready &&
      !switcherOpen &&
      pendingDeleteId === null &&
      exportFormat === null &&
      pendingImport === null,
  )

  const fileItems: DropdownItem[] = [
    {
      label: 'Open .excalidraw…',
      onSelect: () => openInputRef.current?.click(),
    },
    { label: 'Save .excalidraw', onSelect: handleSaveFile },
    {
      label: 'Export PNG…',
      separatorBefore: true,
      onSelect: () => setExportFormat('png'),
    },
    { label: 'Export SVG…', onSelect: () => setExportFormat('svg') },
    {
      label: 'Copy as image',
      onSelect: () => {
        void handleCopy()
      },
    },
    {
      label: 'Export all boards…',
      separatorBefore: true,
      onSelect: () => {
        void handleBackupExport()
      },
    },
    {
      label: 'Import backup…',
      onSelect: () => backupInputRef.current?.click(),
    },
  ]

  return (
    <div className="app" data-theme={theme}>
      <header className="app-header">
        <span className="app-title">MatchDrawer</span>
        <div className="app-actions">
          <DropdownMenu
            label="File"
            title="File and export actions"
            items={fileItems}
            disabled={!ready}
          />
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            disabled={!ready}
            title="Toggle theme"
            aria-label="Toggle dark mode"
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
        </div>
      </header>

      <input
        ref={openInputRef}
        data-testid="open-input"
        type="file"
        accept=".excalidraw,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void handleOpenFile(file)
        }}
      />
      <input
        ref={backupInputRef}
        data-testid="backup-input"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void handleBackupFile(file)
        }}
      />

      <TabBar
        tabs={tabs}
        activeId={activeId}
        disabled={!ready}
        onSelect={selectTab}
        onNew={createNewTab}
        onOpenSwitcher={openSwitcher}
        onRename={renameTab}
        onDuplicate={duplicateTab}
        onRequestDelete={requestDelete}
        onReorder={reorderTabs}
        onMove={moveTab}
      />

      {(storageError || fileError) && (
        <div className="storage-error" role="alert">
          <span>{storageError ?? fileError}</span>
          <button
            type="button"
            className="storage-error-dismiss"
            onClick={() => {
              dismissStorageError()
              dismissFileError()
            }}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      {!ready || activeScene === null ? (
        <div className="board-loading">{ready ? 'Loading board…' : 'Loading…'}</div>
      ) : (
        <ExcalidrawBoard
          key={activeId}
          scene={activeScene}
          theme={theme}
          onSceneChange={handleSceneChange}
          onApiReady={handleApiReady}
        />
      )}

      <TabSwitcher
        open={switcherOpen}
        tabs={tabs}
        activeId={activeId}
        onClose={closeSwitcher}
        onSelect={handleSwitcherSelect}
      />

      <ConfirmDialog
        open={pendingDeleteId !== null && Boolean(pendingDeleteTab)}
        title={`Delete “${pendingDeleteTab?.name ?? ''}”?`}
        message="This board and its contents will be removed. This cannot be undone."
        confirmLabel="Delete board"
        onConfirm={handleConfirmDelete}
        onCancel={cancelDelete}
      />

      {exportFormat !== null && (
        <ExportDialog
          format={exportFormat}
          onCancel={closeExportDialog}
          onExport={(options) => {
            const format = exportFormat
            setExportFormat(null)
            if (format) void handleExport(format, options)
          }}
        />
      )}

      {pendingImport !== null && (
        <BackupConflictDialog
          conflicts={pendingImport.conflicts}
          onCancel={cancelImport}
          onImport={handleImportConfirm}
        />
      )}
    </div>
  )
}
