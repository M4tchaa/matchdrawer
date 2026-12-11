import { useEffect, useState } from 'react'
import { Excalidraw, restore } from '@excalidraw/excalidraw'
import { ApiError, api } from '../api/client'
import { useSuppressEditorPromoShortcuts } from '../editor/useSuppressEditorPromoShortcuts'
import { decryptScene } from './crypto'

type Props = {
  shareId: string
}

type ViewerState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ReturnType<typeof restore> }

export function ShareViewer({ shareId }: Props) {
  useSuppressEditorPromoShortcuts()

  const [state, setState] = useState<ViewerState>(() =>
    typeof window !== 'undefined' && !window.location.hash.slice(1)
      ? {
          status: 'error',
          message: 'This link is missing its decryption key.',
        }
      : { status: 'loading' },
  )

  useEffect(() => {
    document.title = 'Shared board · MatchDrawer'
  }, [])

  useEffect(() => {
    let cancelled = false
    const key = window.location.hash.slice(1)
    if (!key) return

    void (async () => {
      try {
        const share = await api.getShare(shareId)
        const scene = await decryptScene(share.ciphertext, key)
        const data = restore(JSON.parse(scene), null, null)
        if (!cancelled) setState({ status: 'ready', data })
      } catch (error) {
        if (cancelled) return
        const message =
          error instanceof ApiError && error.status === 404
            ? 'This share link is invalid or has expired.'
            : 'Could not open this shared board. The key may be wrong.'
        setState({ status: 'error', message })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [shareId])

  return (
    <div className="share-viewer">
      <header className="share-header">
        <span className="share-title">Shared board</span>
        <a className="share-home" href="/">
          Open MatchDrawer
        </a>
      </header>
      <div className="share-body">
        {state.status === 'loading' && (
          <div className="share-message">Decrypting board…</div>
        )}
        {state.status === 'error' && (
          <div className="share-message share-error" role="alert">
            {state.message}
          </div>
        )}
        {state.status === 'ready' && (
          <Excalidraw
            initialData={state.data}
            viewModeEnabled
            aiEnabled={false}
            theme="light"
          />
        )}
      </div>
    </div>
  )
}
