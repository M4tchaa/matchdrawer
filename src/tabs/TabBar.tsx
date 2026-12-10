import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Tab } from '../types'
import { TabMenu, type TabMenuState } from './TabMenu'

type Props = {
  tabs: Tab[]
  activeId: string
  disabled?: boolean
  onSelect: (id: string) => void
  onNew: () => void
  onOpenSwitcher: () => void
  onRename: (id: string, name: string) => void
  onDuplicate: (id: string) => void
  onRequestDelete: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onMove: (id: string, delta: -1 | 1) => void
}

type SortableTabProps = {
  tab: Tab
  active: boolean
  disabled?: boolean
  editing: boolean
  onSelect: (id: string) => void
  onStartRename: () => void
  onCommitRename: (name: string) => void
  onCancelRename: () => void
  onOpenMenu: (trigger: HTMLElement) => void
}

function TabNameInput({
  initial,
  onDone,
}: {
  initial: string
  onDone: (value: string | null) => void
}) {
  const [value, setValue] = useState(initial)
  const cancelledRef = useRef(false)

  return (
    <input
      className="tab-rename"
      aria-label="Board name"
      autoFocus
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          onDone(value)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          cancelledRef.current = true
          onDone(null)
        }
      }}
      onBlur={() => {
        if (!cancelledRef.current) onDone(value)
      }}
    />
  )
}

function SortableTab({
  tab,
  active,
  disabled,
  editing,
  onSelect,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onOpenMenu,
}: SortableTabProps) {
  const { setNodeRef, transform, transition, isDragging, listeners } = useSortable({
    id: tab.id,
    disabled: disabled || editing,
  })

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : undefined,
    zIndex: isDragging ? 2 : undefined,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`tab-wrap${active ? ' tab-wrap--active' : ''}`}
    >
      {editing ? (
        <TabNameInput
          initial={tab.name}
          onDone={(value) => {
            if (value === null) onCancelRename()
            else onCommitRename(value)
          }}
        />
      ) : (
        <button
          type="button"
          id={`tab-${tab.id}`}
          role="tab"
          aria-selected={active}
          aria-controls="board-panel"
          tabIndex={active ? 0 : -1}
          className="tab"
          disabled={disabled}
          onClick={() => onSelect(tab.id)}
          onDoubleClick={onStartRename}
          {...listeners}
        >
          {tab.name}
        </button>
      )}
      <button
        type="button"
        className="tab-menu-button"
        aria-label={`Board actions for ${tab.name}`}
        aria-haspopup="menu"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation()
          onOpenMenu(event.currentTarget)
        }}
      >
        ⋮
      </button>
    </div>
  )
}

export function TabBar({
  tabs,
  activeId,
  disabled,
  onSelect,
  onNew,
  onOpenSwitcher,
  onRename,
  onDuplicate,
  onRequestDelete,
  onReorder,
  onMove,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [menu, setMenu] = useState<TabMenuState | null>(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  const closeMenu = useCallback(() => setMenu(null), [])

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = tabs.findIndex((tab) => tab.id === active.id)
    const newIndex = tabs.findIndex((tab) => tab.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    onReorder(arrayMove(tabs, oldIndex, newIndex).map((tab) => tab.id))
  }

  const handleMenuOpen = (tab: Tab, trigger: HTMLElement) => {
    const rect = trigger.getBoundingClientRect()
    setMenu({
      tab,
      trigger,
      x: Math.max(8, Math.min(rect.left, window.innerWidth - 200)),
      y: rect.bottom + 4,
    })
  }

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (editingId || tabs.length === 0) return
    const index = tabs.findIndex((tab) => tab.id === activeId)
    let nextIndex = -1

    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else return

    event.preventDefault()
    const target = tabs[nextIndex]
    onSelect(target.id)
    requestAnimationFrame(() => {
      document.getElementById(`tab-${target.id}`)?.focus()
    })
  }

  const menuIndex = menu ? tabs.findIndex((tab) => tab.id === menu.tab.id) : -1

  return (
    <div className="tabbar">
      <div
        className="tabbar-scroll"
        role="tablist"
        aria-label="Boards"
        onKeyDown={handleTabKeyDown}
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={tabs.map((tab) => tab.id)}
            strategy={horizontalListSortingStrategy}
          >
            {tabs.map((tab) => (
              <SortableTab
                key={tab.id}
                tab={tab}
                active={tab.id === activeId}
                disabled={disabled}
                editing={editingId === tab.id}
                onSelect={onSelect}
                onStartRename={() => setEditingId(tab.id)}
                onCommitRename={(name) => {
                  setEditingId(null)
                  onRename(tab.id, name)
                }}
                onCancelRename={() => setEditingId(null)}
                onOpenMenu={(trigger) => handleMenuOpen(tab, trigger)}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      <button
        type="button"
        className="tabbar-button"
        aria-label="Search boards (Ctrl+K)"
        title="Search boards (Ctrl+K)"
        disabled={disabled}
        onClick={onOpenSwitcher}
      >
        ⌕
      </button>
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

      {menu && menuIndex >= 0 && (
        <TabMenu
          menu={menu}
          canMoveLeft={menuIndex > 0}
          canMoveRight={menuIndex < tabs.length - 1}
          onClose={closeMenu}
          onRename={() => {
            closeMenu()
            setEditingId(menu.tab.id)
          }}
          onDuplicate={() => {
            closeMenu()
            onDuplicate(menu.tab.id)
          }}
          onMove={(delta) => {
            closeMenu()
            onMove(menu.tab.id, delta)
          }}
          onDelete={() => {
            closeMenu()
            onRequestDelete(menu.tab.id)
          }}
        />
      )}
    </div>
  )
}
