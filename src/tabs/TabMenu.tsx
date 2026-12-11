import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Tab } from '../types'

export type TabMenuState = {
  tab: Tab
  trigger: HTMLElement
  x: number
  y: number
}

type Props = {
  menu: TabMenuState
  canMoveLeft: boolean
  canMoveRight: boolean
  onClose: () => void
  onRename: () => void
  onDuplicate: () => void
  onMove: (delta: -1 | 1) => void
  onDelete: () => void
}

export function TabMenu({
  menu,
  canMoveLeft,
  canMoveRight,
  onClose,
  onRename,
  onDuplicate,
  onMove,
  onDelete,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  // Rename/Duplicate/Delete move focus to an input or a dialog; only restore
  // focus to the kebab when the menu closes without selecting one of those.
  const restoreFocusRef = useRef(true)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const trigger = menu.trigger
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
      ?.focus()

    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onCloseRef.current()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not(:disabled)',
        ) ?? [],
      )
      if (items.length === 0) return
      const currentIndex = items.indexOf(document.activeElement as HTMLElement)

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        items[(currentIndex + 1) % items.length].focus()
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        items[(currentIndex - 1 + items.length) % items.length].focus()
      } else if (event.key === 'Home') {
        event.preventDefault()
        items[0].focus()
      } else if (event.key === 'End') {
        event.preventDefault()
        items[items.length - 1].focus()
      }
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
      if (restoreFocusRef.current) trigger.focus()
    }
  }, [menu.trigger])

  return createPortal(
    <div
      ref={menuRef}
      className="tab-menu"
      role="menu"
      aria-label={`Actions for ${menu.tab.name}`}
      style={{ left: menu.x, top: menu.y }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          restoreFocusRef.current = false
          onRename()
        }}
      >
        Rename
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          restoreFocusRef.current = false
          onDuplicate()
        }}
      >
        Duplicate
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={!canMoveLeft}
        onClick={() => onMove(-1)}
      >
        Move left
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={!canMoveRight}
        onClick={() => onMove(1)}
      >
        Move right
      </button>
      <div className="tab-menu-separator" role="separator" />
      <button
        type="button"
        role="menuitem"
        className="tab-menu-danger"
        onClick={() => {
          restoreFocusRef.current = false
          onDelete()
        }}
      >
        Delete
      </button>
    </div>,
    document.body,
  )
}
