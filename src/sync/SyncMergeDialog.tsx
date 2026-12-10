import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  localCount: number
  cloudCount: number
  busy: boolean
  onUpload: () => void
  onDownload: () => void
  onCancel: () => void
}

export function SyncMergeDialog({
  localCount,
  cloudCount,
  busy,
  onUpload,
  onDownload,
  onCancel,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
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
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sync-merge-title"
        aria-describedby="sync-merge-message"
      >
        <h2 id="sync-merge-title" className="modal-title">
          Boards on both sides
        </h2>
        <p id="sync-merge-message" className="modal-message">
          This device has {localCount} board{localCount === 1 ? '' : 's'}; the
          cloud has {cloudCount}. Choose which side to keep. The other side will
          be replaced, so export a backup first if you are unsure.
        </p>
        <div className="modal-actions">
          <button
            ref={cancelRef}
            type="button"
            className="button"
            onClick={onCancel}
            disabled={busy}
          >
            Decide later
          </button>
          <button
            type="button"
            className="button"
            onClick={onDownload}
            disabled={busy}
          >
            Use cloud
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={onUpload}
            disabled={busy}
          >
            Upload this device
          </button>
        </div>
        {busy && <p className="signin-busy">Syncing…</p>}
      </div>
    </div>,
    document.body,
  )
}
