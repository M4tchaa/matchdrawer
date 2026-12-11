import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  open: boolean
  onClose: () => void
}

const TOOL_SHORTCUTS = [
  ['Selection', 'V'],
  ['Rectangle', 'R'],
  ['Diamond', 'D'],
  ['Ellipse', 'O'],
  ['Arrow', 'A'],
  ['Line', 'L'],
  ['Draw', 'P'],
  ['Text', 'T'],
  ['Insert image', '9'],
  ['Eraser', 'E'],
  ['Frame tool', 'F'],
  ['Laser pointer', 'K'],
] as const

const BOARD_SHORTCUTS = [
  ['Switch boards', 'Ctrl K'],
  ['New board', 'Alt N'],
  ['Close board', 'Alt W'],
  ['Previous board', 'Alt ['],
  ['Next board', 'Alt ]'],
] as const

const EDIT_SHORTCUTS = [
  ['Undo', 'Ctrl Z'],
  ['Redo', 'Ctrl Shift Z'],
  ['Copy', 'Ctrl C'],
  ['Paste', 'Ctrl V'],
  ['Delete selection', 'Delete'],
] as const

function ShortcutRows({ rows }: { rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <div className="help-rows">
      {rows.map(([label, keys]) => (
        <div className="help-row" key={label}>
          <span>{label}</span>
          <span className="help-keys">
            {keys.split(' ').map((key) => (
              <kbd key={`${label}-${key}`}>{key}</kbd>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

export function HelpDialog({ open, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal help-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
      >
        <h2 id="help-title" className="modal-title">
          Help
        </h2>

        <div className="help-columns">
          <section className="help-section">
            <h3>Boards</h3>
            <ShortcutRows rows={BOARD_SHORTCUTS} />
          </section>
          <section className="help-section">
            <h3>Tools</h3>
            <ShortcutRows rows={TOOL_SHORTCUTS} />
          </section>
          <section className="help-section">
            <h3>Editing</h3>
            <ShortcutRows rows={EDIT_SHORTCUTS} />
          </section>
          <section className="help-section">
            <h3>Files</h3>
            <p>Use the burger menu or the File menu for:</p>
            <ul className="help-list">
              <li>Open board file…</li>
              <li>Save board file</li>
              <li>Export PNG… / Export SVG…</li>
              <li>Share board…</li>
            </ul>
          </section>
        </div>

        <section className="help-section help-links">
          <h3>Links</h3>
          <a
            href="https://github.com/M4tchaa/matchdrawer"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
          <a href="/LICENSE.txt" target="_blank" rel="noreferrer">
            Project license
          </a>
          <a
            href="/THIRD_PARTY_NOTICES.txt"
            target="_blank"
            rel="noreferrer"
          >
            Third-party notices
          </a>
        </section>

        <div className="modal-actions">
          <button
            ref={closeRef}
            type="button"
            className="button button--primary"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
