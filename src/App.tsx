import { useCallback, useEffect, useRef, useState } from 'react'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import { api as apiClient } from './api/client'
import { SignInDialog } from './auth/SignInDialog'
import { useAuth } from './auth/useAuth'
import { ExcalidrawBoard } from './editor/ExcalidrawBoard'
import { HelpDialog } from './editor/HelpDialog'
import { useSuppressEditorPromoShortcuts } from './editor/useSuppressEditorPromoShortcuts'
import { exportBackup, parseBackupFile } from './files/backup'
import { BackupConflictDialog } from './files/BackupConflictDialog'
import {
  readExcalidrawFile,
  saveExcalidrawFile,
  serializeScene,
} from './files/excalidraw'
import { ExportDialog } from './files/ExportDialog'
import {
  copyImage,
  exportPng,
  exportSvg,
  type ExportFormat,
  type ExportOptions,
} from './files/image'
import { formatBytes } from './format'
import { useInstallPrompt } from './pwa/useInstallPrompt'
import { useShortcuts } from './shortcuts/useShortcuts'
import { useStorageStatus } from './storage/useStorageStatus'
import { useTabs } from './storage/useTabs'
import { ShareDialog } from './share/ShareDialog'
import { encryptScene } from './share/crypto'
import { SyncMergeDialog } from './sync/SyncMergeDialog'
import { useSync } from './sync/useSync'
import { ConfirmDialog } from './tabs/ConfirmDialog'
import { TabBar } from './tabs/TabBar'
import { TabSwitcher } from './tabs/TabSwitcher'
import type { BackupFile, ConflictChoice, Workspace } from './types'
import { DropdownMenu, type DropdownItem } from './ui/DropdownMenu'

const env = import.meta.env as Record<string, string | undefined>
const GOOGLE_CLIENT_ID = env.VITE_GOOGLE_CLIENT_ID ?? ''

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
    refreshFromStorage,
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
  const [gridMode, setGridMode] = useState(
    () => localStorage.getItem('matchdrawer.grid') === '1',
  )
  const [snapMode, setSnapMode] = useState(
    () => localStorage.getItem('matchdrawer.snap') === '1',
  )
  const [zenMode, setZenMode] = useState(false)
  const [viewOnly, setViewOnly] = useState(false)
  const storage = useStorageStatus()
  const { canInstall, promptInstall } = useInstallPrompt()
  const auth = useAuth()
  const [signInOpen, setSignInOpen] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const sync = useSync({
    token: auth.session?.token ?? null,
    flushActive,
    refreshFromStorage,
    onAuthExpired: auth.expire,
  })

  useSuppressEditorPromoShortcuts()

  useEffect(() => {
    localStorage.setItem('matchdrawer.grid', gridMode ? '1' : '0')
  }, [gridMode])
  useEffect(() => {
    localStorage.setItem('matchdrawer.snap', snapMode ? '1' : '0')
  }, [snapMode])

  const apiRef = useRef<{ api: ExcalidrawImperativeAPI; tabId: string } | null>(
    null,
  )
  const openInputRef = useRef<HTMLInputElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)

  const activeTab = tabs.find((tab) => tab.id === activeId)
  const pendingDeleteTab = tabs.find((tab) => tab.id === pendingDeleteId)

  const syncLabel =
    sync.status === 'syncing'
      ? 'Syncing…'
      : sync.status === 'offline'
        ? 'Sync: offline'
        : sync.status === 'error'
          ? 'Sync error'
          : sync.paused
            ? 'Sync paused'
            : sync.lastSyncedAt
              ? `Synced ${new Date(sync.lastSyncedAt).toLocaleTimeString()}`
              : 'Sync ready'

  const requestDelete = useCallback((id: string) => setPendingDeleteId(id), [])
  const cancelDelete = useCallback(() => setPendingDeleteId(null), [])
  const closeSwitcher = useCallback(() => setSwitcherOpen(false), [])
  const openSwitcher = useCallback(() => setSwitcherOpen(true), [])
  const closeExportDialog = useCallback(() => setExportFormat(null), [])
  const cancelImport = useCallback(() => setPendingImport(null), [])
  const dismissFileError = useCallback(() => setFileError(null), [])
  const closeSignIn = useCallback(() => setSignInOpen(false), [])
  const closeShareDialog = useCallback(() => setShareUrl(null), [])
  const closeHelp = useCallback(() => setHelpOpen(false), [])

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

  const toggleGrid = useCallback(() => {
    const next = !gridMode
    setGridMode(next)
    if (next) setSnapMode(false)
    getApi()?.updateScene?.({
      appState: {
        gridModeEnabled: next,
        objectsSnapModeEnabled: next ? false : snapMode,
      },
      captureUpdate: 'NEVER',
    })
  }, [getApi, gridMode, snapMode])

  const toggleSnap = useCallback(() => {
    const next = !snapMode
    setSnapMode(next)
    if (next) setGridMode(false)
    getApi()?.updateScene?.({
      appState: {
        objectsSnapModeEnabled: next,
        gridModeEnabled: next ? false : gridMode,
      },
      captureUpdate: 'NEVER',
    })
  }, [getApi, gridMode, snapMode])

  const toggleZen = useCallback(() => {
    setZenMode((current) => !current)
  }, [])
  const toggleViewOnly = useCallback(() => {
    setViewOnly((current) => !current)
  }, [])
  const activateLaser = useCallback(() => {
    getApi()?.setActiveTool?.({ type: 'laser' })
  }, [getApi])

  const activateFrame = useCallback(() => {
    getApi()?.setActiveTool?.({ type: 'frame' })
  }, [getApi])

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

  const handleShare = useCallback(async () => {
    setFileError(null)
    const excalidraw = getApi()
    const session = auth.session

    if (!excalidraw || !activeTab) {
      setFileError('The board is still loading. Try again in a moment.')
      return
    }
    if (!session) {
      setFileError('Sign in to share a board.')
      return
    }

    try {
      const scene = serializeScene(excalidraw)
      const { ciphertext, key } = await encryptScene(scene)
      const share = await apiClient.createShare(session.token, {
        ciphertext,
        mime: 'application/vnd.excalidraw+json',
      })
      setShareUrl(`${window.location.origin}/share/${share.id}#${key}`)
    } catch (error) {
      console.error('[matchdrawer] share failed', error)
      setFileError('Could not create the share link.')
    }
  }, [activeTab, auth.session, getApi])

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
      label: 'Open board file…',
      onSelect: () => openInputRef.current?.click(),
    },
    { label: 'Save board file', onSelect: handleSaveFile },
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
      label: 'Share board…',
      disabled: auth.status !== 'signed-in',
      onSelect: () => {
        void handleShare()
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

  const viewItems: DropdownItem[] = [
    { label: 'Grid', checked: gridMode, onSelect: toggleGrid },
    { label: 'Snap to objects', checked: snapMode, onSelect: toggleSnap },
    {
      label: 'Zen mode',
      checked: zenMode,
      separatorBefore: true,
      onSelect: toggleZen,
    },
    { label: 'View-only', checked: viewOnly, onSelect: toggleViewOnly },
    {
      label: 'Frame tool',
      separatorBefore: true,
      disabled: viewOnly,
      onSelect: activateFrame,
    },
    {
      label: 'Laser pointer',
      disabled: viewOnly,
      onSelect: activateLaser,
    },
  ]

  return (
    <div className={`app${zenMode ? ' app--zen' : ''}`} data-theme={theme}>
      <header className="app-header">
        <span className="app-title">MatchDrawer</span>
        <div className="app-actions">
          {viewOnly && <span className="view-badge">View only</span>}
          {storage && (
            <span
              className="storage-usage"
              title={`${formatBytes(storage.usage)} used of ${formatBytes(
                storage.quota,
              )}${storage.persisted ? ' · persistent storage granted' : ''}`}
              aria-label={`Storage used: ${formatBytes(storage.usage)}`}
            >
              {formatBytes(storage.usage)}
            </span>
          )}
          {canInstall && (
            <button
              type="button"
              className="header-button"
              title="Install MatchDrawer"
              onClick={() => void promptInstall()}
            >
              Install
            </button>
          )}
          <DropdownMenu
            label="File"
            title="File and export actions"
            items={fileItems}
            disabled={!ready}
          />
          <DropdownMenu
            label="View"
            title="View options"
            items={viewItems}
            disabled={!ready}
          />
          {auth.status === 'signed-in' ? (
            <DropdownMenu
              label="Account"
              title={auth.user?.email ?? 'Account'}
              items={[
                {
                  label: auth.user?.email ?? 'Signed in',
                  disabled: true,
                  onSelect: () => {},
                },
                { label: syncLabel, disabled: true, onSelect: () => {} },
                {
                  label: 'Sync now',
                  disabled: sync.status === 'syncing',
                  onSelect: () => {
                    void sync.syncNow()
                  },
                },
                {
                  label: 'Sign out',
                  separatorBefore: true,
                  onSelect: () => {
                    void auth.signOut()
                  },
                },
              ]}
            />
          ) : auth.status === 'signed-out' ? (
            <button
              type="button"
              className="header-button"
              disabled={!GOOGLE_CLIENT_ID}
              title={
                GOOGLE_CLIENT_ID
                  ? 'Sign in with Google'
                  : 'Google sign-in is not configured'
              }
              onClick={() => setSignInOpen(true)}
            >
              Sign in
            </button>
          ) : null}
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

      {zenMode && (
        <button type="button" className="zen-exit" onClick={toggleZen}>
          Exit zen
        </button>
      )}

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

      {auth.status === 'signed-in' && sync.error && (
        <div className="storage-error" role="alert">
          <span>{sync.error}</span>
          <button
            type="button"
            className="storage-error-dismiss"
            onClick={sync.dismissError}
            aria-label="Dismiss sync error"
          >
            ×
          </button>
        </div>
      )}

      {auth.status === 'signed-in' && sync.notice && (
        <div className="sync-notice" role="status">
          <span>{sync.notice}</span>
          <button
            type="button"
            className="storage-error-dismiss"
            onClick={sync.dismissNotice}
            aria-label="Dismiss sync notice"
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
          menuActions={{
            openFile: () => openInputRef.current?.click(),
            saveFile: handleSaveFile,
            exportPng: () => setExportFormat('png'),
            exportSvg: () => setExportFormat('svg'),
            share: () => {
              void handleShare()
            },
            canShare: auth.status === 'signed-in',
            help: () => setHelpOpen(true),
          }}
          gridModeEnabled={gridMode}
          objectsSnapModeEnabled={snapMode}
          zenModeEnabled={zenMode}
          viewModeEnabled={viewOnly}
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

      {signInOpen && GOOGLE_CLIENT_ID && (
        <SignInDialog
          clientId={GOOGLE_CLIENT_ID}
          onCancel={closeSignIn}
          onCredential={async (credential) => {
            await auth.signIn(credential)
            setSignInOpen(false)
          }}
        />
      )}

      {shareUrl && (
        <ShareDialog url={shareUrl} onClose={closeShareDialog} />
      )}

      <HelpDialog open={helpOpen} onClose={closeHelp} />

      {auth.status === 'signed-in' && sync.merge && (
        <SyncMergeDialog
          localCount={sync.merge.localCount}
          cloudCount={sync.merge.cloudCount}
          busy={sync.status === 'syncing'}
          onUpload={() => {
            void sync.resolveMerge('upload')
          }}
          onDownload={() => {
            void sync.resolveMerge('download')
          }}
          onCancel={sync.cancelMerge}
        />
      )}
    </div>
  )
}
