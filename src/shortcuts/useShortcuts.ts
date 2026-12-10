import { useEffect, useRef } from 'react'

export type ShortcutHandlers = {
  onNew: () => void
  onClose: () => void
  onPrev: () => void
  onNext: () => void
  onOpenSwitcher: () => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Global tab shortcuts. Matches on `event.code` so macOS Option+letter glyphs
 * do not break them, and never fires while typing in an input.
 */
export function useShortcuts(handlers: ShortcutHandlers, enabled: boolean) {
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  }, [handlers])

  useEffect(() => {
    if (!enabled) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (isEditableTarget(event.target)) return

      const mod = event.ctrlKey || event.metaKey
      if (mod && !event.altKey && !event.shiftKey && event.code === 'KeyK') {
        event.preventDefault()
        handlersRef.current.onOpenSwitcher()
        return
      }

      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

      switch (event.code) {
        case 'KeyN':
          event.preventDefault()
          handlersRef.current.onNew()
          break
        case 'KeyW':
          event.preventDefault()
          handlersRef.current.onClose()
          break
        case 'BracketLeft':
          event.preventDefault()
          handlersRef.current.onPrev()
          break
        case 'BracketRight':
          event.preventDefault()
          handlersRef.current.onNext()
          break
        default:
          break
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
