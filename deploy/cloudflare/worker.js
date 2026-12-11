/**
 * Same-origin API proxy for MatchDrawer.
 *
 * The browser calls `/api/*` on the app origin. This Worker forwards those
 * requests to the API server named by the `API_UPSTREAM` secret, so the API
 * hostname never appears in the frontend bundle.
 *
 * Set `API_UPSTREAM` to the API origin only, for example:
 *   https://api.example.com
 *
 * Requests and responses are streamed, so image-heavy boards are not limited
 * by a small buffered body size.
 */

const API_PREFIX = '/api/'

export default {
  async fetch(request, env) {
    const upstream = env.API_UPSTREAM
    if (!upstream) {
      return new Response('API_UPSTREAM is not configured', { status: 500 })
    }

    const url = new URL(request.url)
    if (url.pathname !== '/api' && !url.pathname.startsWith(API_PREFIX)) {
      return new Response('Not found', { status: 404 })
    }

    let upstreamOrigin
    try {
      upstreamOrigin = new URL(upstream).origin
    } catch {
      return new Response('API_UPSTREAM is not a valid URL', { status: 500 })
    }

    const target = new URL(url.pathname + url.search, upstreamOrigin)

    const headers = new Headers(request.headers)
    headers.delete('host')
    headers.set('X-Forwarded-Host', url.host)
    headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''))

    const clientIp = request.headers.get('CF-Connecting-IP')
    if (clientIp) headers.set('X-Forwarded-For', clientIp)

    const init = {
      method: request.method,
      headers,
      redirect: 'manual',
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body
    }

    const response = await fetch(target, init)

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
  },
}
