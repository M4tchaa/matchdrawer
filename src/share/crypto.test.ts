import { describe, expect, it } from 'vitest'
import { decryptScene, encryptScene } from './crypto'

describe('share crypto', () => {
  it('round-trips a scene', async () => {
    const scene = JSON.stringify({
      type: 'excalidraw',
      elements: [{ id: 'rect-1', type: 'rectangle' }],
    })

    const { ciphertext, key } = await encryptScene(scene)

    expect(ciphertext).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(key).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await decryptScene(ciphertext, key)).toBe(scene)
  })

  it('fails with a different key', async () => {
    const { ciphertext } = await encryptScene('secret board')
    const { key: otherKey } = await encryptScene('different board')

    await expect(decryptScene(ciphertext, otherKey)).rejects.toBeTruthy()
  })

  it('rejects malformed ciphertext', async () => {
    await expect(decryptScene('not-valid', 'a'.repeat(43))).rejects.toBeTruthy()
  })
})
