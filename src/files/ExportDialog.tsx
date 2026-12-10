import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ExportFormat, ExportOptions } from './image'

type Props = {
  format: ExportFormat
  onCancel: () => void
  onExport: (options: ExportOptions) => void
}

export function ExportDialog({ format, onCancel, onExport }: Props) {
  const [scale, setScale] = useState(format === 'png' ? 2 : 1)
  const [background, setBackground] = useState(true)
  const [darkMode, setDarkMode] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if (event.key !== 'Tab') return

      const focusables = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, input, select',
        ) ?? [],
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return createPortal(
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
      >
        <h2 id="export-title" className="modal-title">
          Export {format.toUpperCase()}
        </h2>

        <label className="form-check">
          <input
            type="checkbox"
            checked={background}
            onChange={(event) => setBackground(event.target.checked)}
          />
          Include background
        </label>
        <label className="form-check">
          <input
            type="checkbox"
            checked={darkMode}
            onChange={(event) => setDarkMode(event.target.checked)}
          />
          Dark mode
        </label>
        <div className="form-row">
          <label className="form-label" htmlFor="export-scale">
            Scale
          </label>
          <select
            id="export-scale"
            className="form-select"
            value={scale}
            onChange={(event) => setScale(Number(event.target.value))}
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={3}>3×</option>
          </select>
        </div>

        <div className="modal-actions">
          <button
            ref={cancelRef}
            type="button"
            className="button"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={() => onExport({ scale, background, darkMode })}
          >
            Export
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
