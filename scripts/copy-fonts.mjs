// Copies Excalidraw's self-hosted fonts into public/ so the app works offline.
// The editor resolves font URLs as `EXCALIDRAW_ASSET_PATH + "fonts/<family>/<file>"`,
// so the fonts directory must land at public/fonts and EXCALIDRAW_ASSET_PATH must be "/".
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'node_modules', '@excalidraw', 'excalidraw', 'dist', 'prod', 'fonts')
const target = join(root, 'public', 'fonts')

if (!existsSync(source)) {
  console.error(`[copy-fonts] source not found: ${source}`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
cpSync(source, target, { recursive: true })
console.log(`[copy-fonts] copied ${source} -> ${target}`)
