import type { Tab } from '../types'

type Props = {
  tabs: Tab[]
  activeId: string
  disabled?: boolean
  onSelect: (id: string) => void
  onNew: () => void
}

export function TabBar({ tabs, activeId, disabled, onSelect, onNew }: Props) {
  return (
    <div className="tabbar" role="tablist" aria-label="Boards">
      <div className="tabbar-scroll">
        {tabs.map((tab) => {
          const selected = tab.id === activeId
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`tab${selected ? ' tab--active' : ''}`}
              disabled={disabled}
              onClick={() => onSelect(tab.id)}
            >
              {tab.name}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        className="tab tab--new"
        aria-label="New board"
        title="New board (Alt+N)"
        disabled={disabled}
        onClick={onNew}
      >
        +
      </button>
    </div>
  )
}
