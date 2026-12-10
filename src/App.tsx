import { useCallback, useState } from 'react'
import { ExcalidrawBoard } from './editor/ExcalidrawBoard'
import { TabBar } from './tabs/TabBar'
import type { Tab, Theme } from './types'

function newTab(name: string): Tab {
  const now = Date.now()
  return { id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, scene: '' }
}

function createInitialTabs(): Tab[] {
  return [newTab('Untitled 1'), newTab('Untitled 2')]
}

/** Next free "Untitled N" number, based on existing tab names. */
function nextUntitledNumber(tabs: Tab[]): number {
  let max = 0
  for (const tab of tabs) {
    const match = /^Untitled (\d+)$/.exec(tab.name)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return max + 1
}

const initialTabs = createInitialTabs()

export default function App() {
  const [tabs, setTabs] = useState<Tab[]>(initialTabs)
  const [activeId, setActiveId] = useState<string>(initialTabs[0].id)
  const [theme, setTheme] = useState<Theme>('light')

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0]

  const handleNew = useCallback(() => {
    const tab = newTab(`Untitled ${nextUntitledNumber(tabs)}`)
    setTabs((prev) => [...prev, tab])
    setActiveId(tab.id)
  }, [tabs])

  const handleSceneChange = useCallback((id: string, scene: string) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === id ? { ...tab, scene, updatedAt: Date.now() } : tab)),
    )
  }, [])

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  return (
    <div className="app" data-theme={theme}>
      <header className="app-header">
        <span className="app-title">MatchDrawer</span>
        <button
          type="button"
          className="icon-button"
          onClick={handleToggleTheme}
          title="Toggle theme"
          aria-label="Toggle dark mode"
        >
          {theme === 'light' ? '🌙' : '☀️'}
        </button>
      </header>

      <TabBar tabs={tabs} activeId={activeTab.id} onSelect={setActiveId} onNew={handleNew} />

      <ExcalidrawBoard
        key={activeTab.id}
        scene={activeTab.scene}
        theme={theme}
        onSceneChange={(scene) => handleSceneChange(activeTab.id, scene)}
      />
    </div>
  )
}
