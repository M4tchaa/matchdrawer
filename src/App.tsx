import { useCallback, useState } from 'react'
import { ExcalidrawBoard } from './editor/ExcalidrawBoard'
import { useShortcuts } from './shortcuts/useShortcuts'
import { useTabs } from './storage/useTabs'
import { ConfirmDialog } from './tabs/ConfirmDialog'
import { TabBar } from './tabs/TabBar'
import { TabSwitcher } from './tabs/TabSwitcher'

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
    toggleTheme,
    handleSceneChange,
  } = useTabs()

  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  const pendingDeleteTab = tabs.find((tab) => tab.id === pendingDeleteId)

  const requestDelete = useCallback((id: string) => setPendingDeleteId(id), [])
  const cancelDelete = useCallback(() => setPendingDeleteId(null), [])
  const closeSwitcher = useCallback(() => setSwitcherOpen(false), [])
  const openSwitcher = useCallback(() => setSwitcherOpen(true), [])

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
    ready && !switcherOpen && pendingDeleteId === null,
  )

  return (
    <div className="app" data-theme={theme}>
      <header className="app-header">
        <span className="app-title">MatchDrawer</span>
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
      </header>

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

      {storageError && (
        <div className="storage-error" role="alert">
          <span>{storageError}</span>
          <button
            type="button"
            className="storage-error-dismiss"
            onClick={dismissStorageError}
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
    </div>
  )
}
