const GIS_SRC = 'https://accounts.google.com/gsi/client'

let loading: Promise<void> | null = null

/**
 * Loads the Google Identity Services script on demand. Requires network access;
 * the rest of the app remains usable offline without signing in.
 */
export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google sign-in is only available in a browser'))
  }
  if (window.google?.accounts?.id) return Promise.resolve()
  if (loading) return loading

  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      loading = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(script)
  })

  return loading
}
