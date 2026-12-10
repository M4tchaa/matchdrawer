import { ExcalidrawBoard } from './editor/ExcalidrawBoard'
import { useTabs } from './storage/useTabs'
import { TabBar } from './tabs/TabBar'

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
    toggleTheme,
    handleSceneChange,
  } = useTabs()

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
    </div>
  )
}
