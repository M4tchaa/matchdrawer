# MatchDrawer

A personal, offline-first, multi-tab whiteboard. MatchDrawer wraps the
open-source [Excalidraw](https://github.com/excalidraw/excalidraw) editor with
its own tab system, local persistence, cloud sync and encrypted read-only share
links.

## Features

- Multiple tabs with rename, reorder, duplicate and delete
- Local-first IndexedDB storage and autosave
- Optional Google sign-in and multi-device sync
- Encrypted read-only share links (`/share/:id#key`)
- PNG/SVG export, clipboard copy and full backup/restore
- Installable PWA that works offline

## Stack

- React, Vite, TypeScript
- `@excalidraw/excalidraw` 0.18.1 (embedded, not forked)
- IndexedDB via Dexie
- NestJS + Drizzle ORM + PostgreSQL in `server/`
- PWA via `vite-plugin-pwa`

## Local development

```bash
pnpm install
pnpm dev
```

The API lives in `server/`; see [server/README.md](server/README.md).

## Deployment

- Frontend: Vercel (`app.example.com`)
- API: `your-vps` (`api.example.com`), pm2 + nginx
- Database: PostgreSQL on the VPS

## License and credits

MatchDrawer is released under the [MIT License](LICENSE). The app also serves
the license at `/LICENSE.txt`.

This project embeds the open-source **Excalidraw** editor, licensed under the
**MIT License**.

Copyright (c) 2020 Excalidraw

The full MIT text and the bundled font attributions are in
[public/THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).

Excalidraw and its logo are trademarks of the Excalidraw project. MatchDrawer is
an independent personal project and is not affiliated with or endorsed by
Excalidraw.
