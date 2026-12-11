const VERSION = 1
const IV_BYTES = 12
const KEY_BYTES = 32

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function requireSubtle(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Encryption needs a secure context (HTTPS)')
  }
  return crypto.subtle
}

/**
 * Encrypts a serialized board with a fresh AES-GCM key.
 * The returned key belongs in the URL fragment, never on the server.
 */
export async function encryptScene(
  scene: string,
): Promise<{ ciphertext: string; key: string }> {
  const subtle = requireSubtle()
  const key = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
  const rawKey = new Uint8Array(await subtle.exportKey('raw', key))
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const data = new TextEncoder().encode(scene)
  const encrypted = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv }, key, data),
  )

  const payload = new Uint8Array(1 + IV_BYTES + encrypted.length)
  payload[0] = VERSION
  payload.set(iv, 1)
  payload.set(encrypted, 1 + IV_BYTES)

  return {
    ciphertext: bytesToBase64Url(payload),
    key: bytesToBase64Url(rawKey),
  }
}

export async function decryptScene(
  ciphertext: string,
  key: string,
): Promise<string> {
  const subtle = requireSubtle()
  const payload = base64UrlToBytes(ciphertext)
  if (payload.length <= 1 + IV_BYTES || payload[0] !== VERSION) {
    throw new Error('Unsupported share format')
  }

  const rawKey = base64UrlToBytes(key)
  if (rawKey.length !== KEY_BYTES) {
    throw new Error('Invalid share key')
  }

  const iv = payload.slice(1, 1 + IV_BYTES)
  const data = payload.slice(1 + IV_BYTES)
  const cryptoKey = await subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  )
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    data,
  )
  return new TextDecoder().decode(decrypted)
}
