import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type DropdownItem = {
  label: string
  onSelect: () => void
  disabled?: boolean
  danger?: boolean
  separatorBefore?: boolean
  /** Present for toggle items; renders a checkmark and a checkbox role. */
  checked?: boolean
}

type Props = {
  label: string
  title?: string
  items: DropdownItem[]
  disabled?: boolean
}

export function DropdownMenu({ label, title, items, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const menu = menuRef.current
    const button = buttonRef.current

    menu
      ?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')
      ?.focus()

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (menu?.contains(target) || button?.contains(target)) return
      setOpen(false)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }

      const menuItems = Array.from(
        menu?.querySelectorAll<HTMLElement>(
          '[role^="menuitem"]:not(:disabled)',
        ) ?? [],
      )
      if (menuItems.length === 0) return
      const index = menuItems.indexOf(document.activeElement as HTMLElement)

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        menuItems[(index + 1) % menuItems.length].focus()
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        menuItems[(index - 1 + menuItems.length) % menuItems.length].focus()
      } else if (event.key === 'Home') {
        event.preventDefault()
        menuItems[0].focus()
      } else if (event.key === 'End') {
        event.preventDefault()
        menuItems[menuItems.length - 1].focus()
      }
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
      button?.focus()
    }
  }, [open])

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({
      x: Math.max(8, Math.min(rect.right - 200, window.innerWidth - 208)),
      y: rect.bottom + 4,
    })
    setOpen(true)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="header-button"
        title={title ?? label}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
      >
        {label}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="tab-menu"
            role="menu"
            aria-label={label}
            style={{ left: position.x, top: position.y }}
          >
            {items.map((item, index) => (
              <Fragment key={`${item.label}-${index}`}>
                {item.separatorBefore && (
                  <div className="tab-menu-separator" role="separator" />
                )}
                <button
                  type="button"
                  role={
                    item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'
                  }
                  aria-checked={item.checked}
                  disabled={item.disabled}
                  className={item.danger ? 'tab-menu-danger' : undefined}
                  onClick={() => {
                    setOpen(false)
                    item.onSelect()
                  }}
                >
                  <span className="menu-check" aria-hidden="true">
                    {item.checked ? '✓' : ''}
                  </span>
                  {item.label}
                </button>
              </Fragment>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
