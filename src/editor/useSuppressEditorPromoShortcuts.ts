import { useEffect } from 'react'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Blocks the embedded editor's shortcuts for chrome we hide: help, open,
 * export dialog, find-on-canvas and the command palette.
 */
export function useSuppressEditorPromoShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return

      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const blocked =
        event.key === '?' ||
        (mod &&
          !event.altKey &&
          (key === 'o' ||
            key === 'f' ||
            key === '/' ||
            (event.shiftKey && (key === 'e' || key === 'p'))))

      if (!blocked) return
      event.preventDefault()
      event.stopPropagation()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
}
