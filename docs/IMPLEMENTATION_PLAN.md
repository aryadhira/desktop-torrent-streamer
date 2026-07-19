# Implementation Plan: TorrentStream Desktop

> Companion document to `PRD.md`. Translates the product requirements into a concrete, executable build plan. Stack decisions confirmed with stakeholder.

**Status:** Approved for execution
**Date:** July 19, 2026
**Author:** Arya Dhira

---

## 1. Stack (Final)

| Layer | Choice |
| :--- | :--- |
| Shell | Electron 31+ |
| Build | `electron-vite` + TypeScript strict |
| Main process | `webtorrent-hybrid`, `better-sqlite3` (prebuilt), `ws` |
| Renderer | React 18 + Vite + Zustand + TanStack Query |
| Video player | Plyr |
| API source | yts.mx only (`/api/v2/list_movies.json`, `/api/v2/movie_details.json`) |
| Daemon behavior | Tray + hide-to-tray, single-instance lock |
| Packaging | `electron-builder` (win/mac/linux targets) |

---

## 2. Module Tree

```
src/
├── main/
│   ├── index.ts                  # lifecycle, BrowserWindow, tray, single-instance
│   ├── window.ts                 # window factory + secure web prefs
│   ├── tray.ts                   # tray menu, hide-to-tray
│   ├── torrent/
│   │   ├── engine.ts             # WebTorrent client, sequential piece strategy
│   │   ├── stream-server.ts      # HTTP 127.0.0.1:0, Range 206 support
│   │   └── piece-selector.ts     # playhead -> piece index priority logic
│   ├── db/
│   │   ├── database.ts           # better-sqlite3 init, WAL, migrations
│   │   ├── migrations.ts         # idempotent schema
│   │   └── repositories/
│   │       ├── downloads.repo.ts
│   │       └── playback.repo.ts
│   ├── services/
│   │   ├── yts-client.ts         # yts.mx only, in-memory LRU
│   │   ├── resume.ts             # boot-time verify + resume
│   │   └── settings.ts           # user prefs (download dir, limits)
│   └── ipc/
│       ├── channels.ts           # typed channel registry
│       └── handlers.ts           # invoke/handle + event emitters
├── preload/
│   └── index.ts                  # contextBridge: window.api
├── renderer/
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── Home.tsx              # YTS browse, sort, fuzzy search
│   │   ├── Detail.tsx            # metadata + "Stream Now"
│   │   ├── Player.tsx            # Plyr + progress reporter
│   │   ├── Downloads.tsx         # active queue, speeds/peers/ETA
│   │   └── Settings.tsx          # download dir, max DL/UL
│   ├── components/
│   │   ├── MovieCard.tsx
│   │   ├── ProgressRing.tsx
│   │   ├── PeerStats.tsx
│   │   └── SearchBar.tsx
│   ├── store/
│   │   ├── downloads.store.ts    # Zustand
│   │   ├── player.store.ts
│   │   └── ui.store.ts
│   └── api/
│       └── client.ts             # TanStack Query hooks over window.api
└── shared/
    ├── types.ts                  # Movie, TorrentMeta, DownloadState
    └── ipc.ts                    # channel + payload types
```

---

## 3. Sequential Piece Strategy

`piece-selector.ts`:

1. Stream server parses `Range: bytes=X-Y` from request.
2. Map byte offset → piece index via `torrent.pieceLength`.
3. `[playhead_piece, playhead_piece + 5]` → `torrent.select(idx, priority=2)`.
4. Stale pieces outside window → `torrent.deselect`.
5. Throttle: max one re-select per 250ms during scrubbing.
6. Pause playhead selection when player paused > 5s → free bandwidth to swarm.

---

## 4. Range Streaming Server

- Bind `http://127.0.0.1:0` (ephemeral high-range port).
- Route: `GET /stream/:infoHash`.
- Parse `Range` header → `{ start, end }`.
- `torrent.files[0].createReadStream({ start, end })` piped to response.
- `Content-Type` derived from file extension (`.mp4` / `.mkv`).
- Return `206 Partial Content` with `Content-Range`, `Accept-Ranges: bytes`.
- Out-of-bounds range → `416 Range Not Satisfiable`.
- Hard cap: range request aligned to piece boundaries for predictable prefetching.

---

## 5. Data Schema (Final)

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS downloads (
  info_hash TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  save_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'downloading'
    CHECK(status IN ('downloading','paused','completed','error')),
  total_bytes INTEGER NOT NULL DEFAULT 0,
  downloaded_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS playback_history (
  info_hash TEXT PRIMARY KEY,
  last_position_seconds REAL NOT NULL DEFAULT 0,
  total_duration_seconds REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
```

- Idempotent `migrate.ts` runner executes on app boot.
- `better-sqlite3` backed by prebuilt binaries (no node-gyp rebuild required).

---

## 6. IPC Contract (Typed)

```ts
// shared/ipc.ts
export const IPC = {
  ytsList:           'yts:list',            // (q: ListParams) => Movie[]
  ytsDetail:         'yts:detail',          // (id: number) => MovieDetail
  torrentAdd:        'torrent:add',         // (magnet, title) => { infoHash, streamUrl }
  torrentRemove:     'torrent:remove',      // (infoHash, deleteFiles?) => void
  torrentPause:      'torrent:pause',
  torrentResume:     'torrent:resume',
  torrentProgress:   'torrent:progress',    // event: ProgressTick (main -> renderer)
  playbackReport:    'playback:report',     // (infoHash, positionSec, totalSec) => void
  downloadsList:     'downloads:list',      // () => DownloadRow[]
  settingsGet:       'settings:get',
  settingsSet:       'settings:set',
  pickDownloadDir:   'settings:pick-dir',
} as const;
```

- All channels typed via shared TS types.
- Progress events emitted via `webContents.send` (renderer subscribes, no return value).
- Preload exposes a single `window.api` object through `contextBridge`, scoped to whitelisted channels only.

---

## 7. Resume & Interruption Flow

1. `main/index.ts` invokes `resume.run()` on `app.whenReady()`.
2. Query `downloads WHERE status IN ('downloading','paused')`.
3. For each row: `client.add(magnet, { path: save_path, announce })`.
4. WebTorrent auto-verifies existing pieces via on-disk hashmap — no re-download of verified blocks.
5. Playback restore: when `Player` mounts, fetch `last_position_seconds` for `info_hash`, seek after `loadedmetadata` event.

**SIGINT / close handling:**

- `window.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } })` — hide-to-tray.
- `app.on('before-quit')` → set `quitting = true`, flush pending playback position, destroy torrents, close DB handles.
- SIGINT (Linux/macOS) → same `before-quit` path for graceful teardown.

---

## 8. Tray & Background Daemon

- `Tray` with menu items: **Show / Pause All / Resume All / Quit**.
- Minimize main window → hide-to-tray (download daemon continues).
- Single-instance lock enforced via `app.requestSingleInstanceLock()`.
- Daemon lifetime decoupled from window visibility per PRD §3.3.

---

## 9. Build & Package

- **Dev:** `electron-vite dev` — HMR for renderer, auto-rebuild main/preload.
- **Release:** `electron-builder`
  - Windows: nsis + portable
  - macOS: dmg (universal binary for Intel + Apple Silicon)
  - Linux: AppImage + deb
- `better-sqlite3` resolves prebuilt binaries via `prebuild-install` in `postinstall`; no C++ toolchain required for end users.

---

## 10. Execution Order (Phased)

1. Repo init: `package.json`, `electron-vite.config.ts`, `tsconfig.json`, ESLint, Prettier.
2. Shared types + IPC contract.
3. DB layer: init, migrations, repositories + unit tests.
4. WebTorrent engine + sequential piece selector.
5. Range HTTP stream server + tests.
6. YTS client + LRU cache.
7. Main IPC handlers + preload bridge.
8. Tray + window management.
9. Renderer shell: routing, store, TanStack Query bootstrap.
10. Pages: Home → Detail → Player → Downloads → Settings.
11. Resume flow + settings persistence.
12. Packaging scripts + CI matrix.

---

## 11. Verification Gates

| Gate | Method |
| :--- | :--- |
| DB layer | Repo CRUD + confirm WAL mode active |
| Range server | `206` / `416` paths covered via unit tests |
| Piece selector | Byte offset → correct piece index; throttle honored |
| YTS client | Mocked HTTP returns expected `Movie` shape |
| E2E (manual) | Stream public-domain magnet → scrub → kill app → relaunch → assert resume + playback position restoration |
| Seek latency | Per PRD §4 — piece reconfiguration must drop buffer stalls < 3.5s during playhead jump |

---

## 12. Open Risks & Mitigations

| Risk | Mitigation |
| :--- | :--- |
| `webtorrent-hybrid` native binding churn on new Electron | Pin Electron major; test on upgrade before bump |
| `.mkv` codec support in Plyr/H5 video | Fall back to muxing via ffmpeg-static if H.265/AC-3 surfaces; flag unsupported tracks |
| YTS rate limiting | LRU cache on list/detail; respect `X-Rate-Limit` if exposed |
| better-sqlite3 ABI mismatch after Electron upgrade | Use `@electron/rebuild` as dev-only fallback if prebuilt unavail |
| Tray behavior inconsistency across OS | Conditional platform branches in `tray.ts`; skip tray on headless Linux distros |

---

*End of implementation plan.*
