import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ConflictChoice } from '../types'

type Conflict = {
  id: string
  name: string
}

type Props = {
  conflicts: Conflict[]
  onCancel: () => void
  onImport: (choices: Record<string, ConflictChoice>) => void
}

export function BackupConflictDialog({ conflicts, onCancel, onImport }: Props) {
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>(() =>
    Object.fromEntries(conflicts.map((conflict) => [conflict.id, 'copy'])),
  )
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
        className="modal modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-conflict-title"
      >
        <h2 id="import-conflict-title" className="modal-title">
          Some boards already exist
        </h2>
        <p className="modal-message">
          Choose what to do with each conflicting board. The other boards in the
          backup will be added.
        </p>

        <div className="conflict-list">
          {conflicts.map((conflict) => (
            <div key={conflict.id} className="conflict-row">
              <span className="conflict-name">{conflict.name}</span>
              <select
                className="form-select"
                aria-label={`Import action for ${conflict.name}`}
                value={choices[conflict.id]}
                onChange={(event) =>
                  setChoices((current) => ({
                    ...current,
                    [conflict.id]: event.target.value as ConflictChoice,
                  }))
                }
              >
                <option value="copy">Add copy</option>
                <option value="replace">Replace</option>
                <option value="skip">Skip</option>
              </select>
            </div>
          ))}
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
            onClick={() => onImport(choices)}
          >
            Import
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
