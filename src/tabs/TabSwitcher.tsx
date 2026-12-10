import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import type { Tab } from '../types'

type Props = {
  open: boolean
  tabs: Tab[]
  activeId: string
  onClose: () => void
  onSelect: (id: string) => void
}

function SwitcherDialog({
  tabs,
  activeId,
  onClose,
  onSelect,
}: Omit<Props, 'open'>) {
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(() => {
    const index = tabs.findIndex((tab) => tab.id === activeId)
    return index >= 0 ? index : 0
  })
  const inputRef = useRef<HTMLInputElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle
      ? tabs.filter((tab) => tab.name.toLowerCase().includes(needle))
      : tabs
  }, [query, tabs])

  const safeHighlight =
    filtered.length === 0 ? 0 : Math.min(highlight, filtered.length - 1)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => {
      window.clearTimeout(timer)
      previous?.focus?.()
    }
  }, [])

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlight((current) =>
        filtered.length ? (current + 1) % filtered.length : 0,
      )
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlight((current) =>
        filtered.length ? (current - 1 + filtered.length) % filtered.length : 0,
      )
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const tab = filtered[safeHighlight]
      if (tab) {
        onSelect(tab.id)
        onCloseRef.current()
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onCloseRef.current()
    } else if (event.key === 'Tab') {
      // Keep focus in the switcher while it is open.
      event.preventDefault()
      inputRef.current?.focus()
    }
  }

  const choose = (tab: Tab) => {
    onSelect(tab.id)
    onCloseRef.current()
  }

  return createPortal(
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current()
      }}
    >
      <div
        className="switcher"
        role="dialog"
        aria-modal="true"
        aria-label="Switch board"
      >
        <input
          ref={inputRef}
          className="switcher-input"
          role="combobox"
          aria-expanded="true"
          aria-controls="switcher-list"
          aria-autocomplete="list"
          aria-activedescendant={
            filtered[safeHighlight]
              ? `switcher-${filtered[safeHighlight].id}`
              : undefined
          }
          placeholder="Switch board…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setHighlight(0)
          }}
          onKeyDown={handleKeyDown}
        />
        <ul
          id="switcher-list"
          className="switcher-list"
          role="listbox"
          aria-label="Boards"
        >
          {filtered.length === 0 && (
            <li className="switcher-empty">No boards match.</li>
          )}
          {filtered.map((tab, index) => (
            <li
              key={tab.id}
              id={`switcher-${tab.id}`}
              role="option"
              aria-selected={index === safeHighlight}
              className={`switcher-item${
                index === safeHighlight ? ' switcher-item--active' : ''
              }`}
              onMouseDown={(event) => {
                event.preventDefault()
                choose(tab)
              }}
              onMouseEnter={() => setHighlight(index)}
            >
              {tab.name}
            </li>
          ))}
        </ul>
        <div className="switcher-hint">
          ↑↓ to navigate · Enter to open · Esc to close
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function TabSwitcher({ open, ...props }: Props) {
  if (!open) return null
  return (
    <SwitcherDialog
      tabs={props.tabs}
      activeId={props.activeId}
      onClose={props.onClose}
      onSelect={props.onSelect}
    />
  )
}
