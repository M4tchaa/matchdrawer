# Excalidraw Clone PRD

Dec 9, 2026 · @Matcha

## Goal

Build a personal, offline-first whiteboard with multiple tabs by embedding the open-source Excalidraw editor and adding the tab system, storage and app shell around it.

It is for one user. v1 runs fully in the browser with no server. Shareable links and accounts follow in phase 2.

The plan: use `@excalidraw/excalidraw` (pinned to 0.18.1 or newer) for the canvas, build the tab bar and storage ourselves, and keep only the 50 features picked from the checklist (8 dropped). Excalidraw is MIT-licensed, so personal use and modification are fine as long as its copyright notice stays. Pin 0.18.1+ because it patches the Mermaid XSS advisory (CVE-2025-54881).

## v1 scope

v1 delivers 48 of the 50 picked features, all working offline in the browser. The other two (shareable links, and accounts with a cloud workspace) need a server and move to phase 2.

- **Drawing tools:** select, rectangle/diamond/ellipse, arrow, line, freehand pencil, text, eraser, hand/pan, insert images.
- **Styling:** stroke and fill color, fill style, stroke width and style, hand-drawn look (roughness), edge rounding, opacity, fonts and text size, arrowhead types.
- **Editing:** undo/redo, copy/paste/duplicate, multi-select, group/ungroup, align/distribute, layer order, rotate/flip, lock elements.
- **Smart behavior:** arrows that stick to shapes, text inside shapes, zoom and pan, dark mode, elbow arrows, grid and snapping, Mermaid to diagram, laser pointer (local only, nothing is broadcast).
- **Organizing and views:** frames, zen mode, view-only mode.
- **Files and export:** export PNG/SVG, save and open `.excalidraw` files, copy as image, export options (background, dark mode, scale).
- **Tabs:** new/rename/delete, reorder, duplicate, autosave and restore, separate undo per tab, tab search, tab keyboard shortcuts. Specified in the next section.
- **App shell:** installable app that works offline, and phone/tablet touch support.

## Tabs

Each tab is one independent board; the app keeps a list of tabs and one active tab, and saves everything locally.

- **New:** a "+" button or Alt+N opens an empty board named "Untitled 1" (next free number).
- **Rename:** double-click the tab name; Enter saves, Esc cancels.
- **Delete:** from the tab menu, with a confirmation shown inside the app. Deleting the last tab creates a fresh empty one.
- **Reorder:** drag a tab left or right; the order is saved.
- **Duplicate:** from the tab menu; copies elements, images and view settings into a new tab named "\<name> copy".
- **Autosave and restore:** changes save after 500 ms without edits. Pending saves flush immediately when switching, renaming, deleting or duplicating a tab, before export/backup, and on `pagehide`. On reload the app restores every tab and the last active one. A failed write caused by a full quota shows an in-app warning and points to Backup.
- **Undo:** undo and redo apply only to the active tab. Switching tabs resets that history in v1 (see risks).
- **Search:** Ctrl+K opens a switcher that filters tabs by name. The tab bar also opens the switcher, so it still works if the browser claims Ctrl+K.
- **Shortcuts:** Alt+N new tab, Alt+W close tab, Alt+\[ and Alt+\] previous and next tab. Match on `event.code` instead of `event.key`, because macOS turns Option+letter into a glyph; also test that Alt does not trigger browser menus. Ctrl+T, Ctrl+W and Ctrl+Tab cannot be intercepted in a normal browser tab, so they are not used. (An installed standalone PWA can intercept more keys, but v1 does not rely on that.) Defaults live in one file and can be changed; every shortcut also has a visible button or menu item.
- **Accessibility:** the tab bar uses `tablist`/`tab` roles with arrow-key navigation; the switcher and delete dialog trap focus, restore focus on close, and close on Esc. Drag reordering also works from the tab menu.
- **Backup (suggested, not on the checklist):** export all tabs as one versioned `.json` file (names, order, active tab, serialized scenes and images) and import it back, because browser storage can be cleared. Import either replaces a tab with the same id or adds it as a copy; it never silently overwrites a newer local tab.

The data model, stored in IndexedDB with one record per tab plus one record for tab order and the active tab. `tabIds` is the single source of truth for order; there is no separate `order` field. Each tab stores the package's serialized scene rather than raw element arrays, so boards saved by an older version still open after an upgrade.

```ts
type Tab = {
  id: string;             // uuid
  name: string;
  createdAt: number;
  updatedAt: number;
  scene: string;          // serializeAsJSON(...) output: elements, appState, files
};

type Workspace = {
  version: number;        // storage schema, starts at 1
  tabIds: string[];       // order in the tab bar
  activeTabId: string;
};
```

Write each scene with `serializeAsJSON` and read it with `restore()`. Update the workspace record and the tab record in one IndexedDB transaction (Dexie, or `idb-keyval`'s store if the extra simplicity is worth the risk) so a failed write cannot leave a tab half-saved. Bump `Workspace.version` when the stored record shape changes, write a migration, and never drop an unreadable tab silently. Import runtime helpers from the package root and types from `@excalidraw/excalidraw/types`.

## Phase 2: sync and sharing

Phase 2 adds the two picked features that need a server: shareable links, and accounts with a cloud workspace. Local storage stays the source of truth, so phase 2 only adds sync and never replaces how boards are stored.

Assumptions to confirm: accounts are for you only, to sync your own devices, and sharing means a read-only link to one tab.

- **Cloud workspace:** after login, each tab is copied to the server and pulled onto your other devices. The server assigns a revision/timestamp to each write. When two devices edit the same tab, the newer server revision wins and the app shows a "changed on another device" notice instead of merging. Do not compare device clocks.
- **Shareable link:** the tab's `.excalidraw` JSON is encrypted in the browser and stored as a blob. The key stays in the URL fragment, so the server never sees the content, and the link opens a read-only viewer. Excalidraw's own share links work this way.

Backend options, all with a free tier (check current limits before choosing):

| Option | Covers | Trade-off |
| --- | --- | --- |
| Supabase | Login, tab sync (Postgres) and share blobs (Storage) in one service | Most complete; one more account to manage |
| Firebase | Login, Firestore sync and Storage | Similar coverage; data model is less relational |
| Cloudflare Workers + R2 | Share blobs and a small sync API | Cheapest to run; you write the login and sync yourself |

Recommendation: Supabase, because one service covers login, sync and link storage.

## Not building

Eight checklist items are dropped: shape libraries, find in canvas, command palette, links on elements, embeds, live collaboration, AI text-to-diagram and comments.

Where the package lets us hide their buttons, hide them. Where it does not, leave the buttons alone and build nothing on top of them. Set `aiEnabled={false}`. Also check that a dropped feature does not leave a background network request; the shape library is the main one to watch.

## Tech approach

Embed the Excalidraw package in a small React app; do not fork the repository.

- **App:** React 19, Vite and TypeScript; ES modules only.
- **Editor:** `@excalidraw/excalidraw` pinned (0.18.1+), with `@excalidraw/excalidraw/index.css` imported. Runtime helpers come from the package root; types come from `@excalidraw/excalidraw/types`.
- **Build:** Excalidraw 0.18.x needs an ES2022 target for its locale modules. Set both `build.target` and `optimizeDeps.esbuildOptions.target` to `es2022` in `vite.config.ts` or the build fails. Expect npm peer warnings from Excalidraw's Radix dependencies under React 19; use pnpm/Yarn or package `overrides`, and pin exact versions.
- **Storage:** IndexedDB through Dexie (preferred for transactions and schema versioning) or `idb-keyval`. `localStorage` is too small once images are stored. Store each tab's serialized scene as a string.
- **Tab reordering:** `@dnd-kit/sortable`, with a touch activation delay so dragging does not fight the canvas.
- **Installable and offline:** `vite-plugin-pwa` for the manifest and service worker. Precache the editor's lazy JS chunks and self-hosted fonts, and raise Workbox's `maximumFileSizeToCacheInBytes` above its 2 MB default because some font files are larger.
- **State:** React state or Zustand for the tab list. Excalidraw owns the drawing itself.
- **Testing:** Vitest for storage roundtrips, `restore()` compatibility and backup import; Playwright for new/switch/delete/reorder and reload-restore flows.
- **Hidden features:** set `aiEnabled={false}` and hide what `UIOptions` exposes. The library button is not clearly hideable and may fetch remote libraries; check it in the milestone 0 spike.

How tabs connect to the editor: load the tab from IndexedDB, then render `<Excalidraw key={activeTabId} initialData={restore(tab.scene)} onChange={debouncedSave} excalidrawAPI={setApi} theme={theme} aiEnabled={false} />`. `initialData` also accepts a promise, so loading need not block the mount. Switching tabs remounts the editor with the restored scene, which keeps boards fully separate. Save `scrollX`/`scrollY` in `appState` and leave `scrollToContent` off so each tab reopens where you left it.

Who provides what:

| Feature group | Source |
| --- | --- |
| Drawing tools, styling, editing, arrows and text in shapes, zoom, dark mode, grid, elbow arrows, Mermaid conversion, frames, laser pointer, zen and view-only modes, export, `.excalidraw` files | The package. Confirm each one in the installed version. |
| Tab bar, tab storage, autosave and restore, switcher, shortcuts, backup | Custom code |
| Installable offline app | `vite-plugin-pwa` plus self-hosted fonts |
| Touch support | The package. We only test and fix the tab bar on small screens. |

Offline caveat: the package loads its fonts from a CDN by default, and the font folder is about 13 MB (9 families, 234 files) in 0.18.1. Copy `node_modules/@excalidraw/excalidraw/dist/prod/fonts` into the public assets during install/build, set `window.EXCALIDRAW_ASSET_PATH` in an inline script in `index.html` before the app module loads (for example `/`), and make the service worker precache the fonts. Ship only the font families you actually expose if 13 MB is too much for the first offline load. Locales are bundled; Mermaid loads diagram parsers lazily, so confirm those chunks are precached too.

## Risks and open questions

The biggest risk is losing boards when browser storage is cleared; the plan below covers it and the other known risks.

| Risk | Plan |
| --- | --- |
| Browser storage is cleared and boards are lost | Backup export of all tabs. Ask the browser for persistent storage with `navigator.storage.persist()`. |
| Undo history resets when you switch tabs, because switching remounts the editor | Accept it in v1. If it bothers you, keep the last three tabs mounted but hidden so their undo survives. |
| Large images fill storage | Store images per tab and show storage use in the app. |
| A package update changes its API | Pin the version and upgrade on purpose. |
| Some picked features may be missing or not hideable in the embedded package (elbow arrows, Mermaid, hiding library and command palette buttons) | Spike each one right after installing (milestone 0). Laser pointer and Mermaid are bundled in 0.18.1; verify elbow arrows and the hideable buttons. Keep or drop based on what the installed version does. |
| Browser-reserved shortcuts cannot be captured | Use the Alt-based defaults listed in the tabs section, always with visible button equivalents. Test each OS; an installed standalone PWA can capture more keys than a browser tab. |
| IndexedDB write fails or the storage quota is exceeded | Catch `QuotaExceededError`, keep the in-memory scene, warn in-app, and point to Backup/export. Show `navigator.storage.estimate()` usage. |
| Excalidraw's locale modules break the Vite build | Set the ES2022 target in `vite.config.ts`. |
| Self-hosted fonts are missing offline or skipped by Workbox's 2 MB file limit | Precache them, raise `maximumFileSizeToCacheInBytes`, and test with the network disabled. |
| Alt-based shortcuts misbehave on macOS or collide with browser menus | Match `event.code`, test each OS, and keep the Ctrl+K fallback plus visible buttons. |
| React 19 peer conflicts from Excalidraw's Radix dependencies | Use pnpm/Yarn or package `overrides`, and pin exact versions. |
| Phase 2: edits on two devices conflict | Server-assigned revision wins, with a notice. No merging and no reliance on device clocks. |

Open questions:

1. Are accounts only for syncing your own devices, or should other people get accounts too?
2. Is a read-only link enough for sharing, or should others be able to edit a shared tab?
3. Is a reset of undo history when switching tabs acceptable, or do you want it kept?
4. Where will the app be hosted (static host and base path)? This sets the PWA scope and `EXCALIDRAW_ASSET_PATH`.
5. Should dark mode be global or saved per tab?
6. On backup import, should an existing tab with the same id be replaced, skipped, or added as a copy?

## Agent brief

Paste this into a coding agent together with the sections above.

```text
Build a personal, offline-first, multi-tab whiteboard using the open-source Excalidraw editor. Follow the PRD sections Goal, v1 scope, Tabs and Tech approach.

Stack: React + Vite + TypeScript, @excalidraw/excalidraw (embed it, do not fork, pin 0.18.1+), IndexedDB via Dexie (or idb-keyval), @dnd-kit/sortable, vite-plugin-pwa.

Work in milestones and stop after each one so I can test it:
0. Spike: install the pinned package, verify `excalidrawAPI`, `onChange` and `initialData` in the installed version, check elbow arrows, laser pointer and Mermaid offline, test hiding the library/command-palette/AI buttons, and prove the Vite ES2022 build.
1. Scaffold the app and render Excalidraw full screen with two tabs and a tab bar. Switching tabs remounts the editor (key = tab id) with that tab's restored scene.
2. Autosave to IndexedDB (debounced 500 ms, one record per tab plus one workspace record for tab order and active tab). Restore everything on reload.
3. Tab management: new, rename (double-click), delete (in-app confirmation), reorder (drag), duplicate, tab switcher (Ctrl+K), shortcuts (Alt+N, Alt+W, Alt+[ and Alt+]).
4. Files: open and save .excalidraw per tab, export PNG and SVG, and a backup that exports and imports all tabs as one JSON file.
5. Views and polish: dark mode, grid, zen and view-only modes, laser pointer, small-screen layout for the tab bar.
6. PWA: manifest, service worker, self-hosted Excalidraw fonts (precache them and raise Workbox's file-size limit) so it works offline with the network disabled.

Rules:
- No server code in this phase. Local storage only.
- Pin the Excalidraw version (0.18.1 or newer) and set the Vite ES2022 target.
- Store serialized scenes and restore them on load; flush pending saves on tab switch and `pagehide`.
- Add the Vitest/Playwright coverage described in Tech approach as each milestone lands.
- Test the installed app with the network disabled.
- Do not copy Excalidraw branding or Excalidraw Plus assets. Keep the license notice.
- If something cannot be done with the package's public API, say so and propose an alternative instead of forking.
- Do not build: shape libraries, find in canvas, command palette, links on elements, embeds, live collaboration, AI text-to-diagram, comments. Hide their buttons only if the package allows it.
```
