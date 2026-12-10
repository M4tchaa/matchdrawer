import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadGoogleIdentity } from './google'

type Props = {
  clientId: string
  onCancel: () => void
  onCredential: (credential: string) => Promise<void>
}

export function SignInDialog({ clientId, onCancel, onCredential }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    onCredentialRef.current = onCredential
  }, [onCredential])

  useEffect(() => {
    let cancelled = false

    void loadGoogleIdentity()
      .then(() => {
        if (cancelled || !window.google || !buttonRef.current) return
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response.credential) {
              setError('Google did not return a credential.')
              return
            }
            setBusy(true)
            setError(null)
            onCredentialRef
              .current(response.credential)
              .catch((signInError: unknown) => {
                setError(
                  signInError instanceof Error
                    ? signInError.message
                    : 'Sign-in failed.',
                )
              })
              .finally(() => setBusy(false))
          },
        })
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          width: 280,
        })
      })
      .catch((loadError: unknown) => {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not load Google sign-in.',
        )
      })

    return () => {
      cancelled = true
    }
  }, [clientId])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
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
        className="modal signin-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="signin-title"
      >
        <h2 id="signin-title" className="modal-title">
          Sign in to sync
        </h2>
        <p className="modal-message">
          Sync your boards across devices with your Google account. Local boards
          stay available offline.
        </p>
        <div ref={buttonRef} className="google-button" />
        {error && (
          <p className="signin-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          {busy && <span className="signin-busy">Signing in…</span>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
