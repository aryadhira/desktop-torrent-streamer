import type {
  ListParams,
  Movie,
  MovieDetail,
  DownloadRow,
  ProgressTick,
  PlaybackState,
  AppSettings,
  AddTorrentResult,
} from './types.js';

// ── Channel Names ──────────────────────────────────────────────────────

export const IPC = {
  // YTS
  ytsList:           'yts:list',           // (q: ListParams) => Movie[]
  ytsDetail:         'yts:detail',         // (id: number) => MovieDetail

  // Torrent
  torrentAdd:        'torrent:add',        // (magnet: string, title: string) => AddTorrentResult
  torrentRemove:     'torrent:remove',     // (infoHash: string, deleteFiles?: boolean) => void
  torrentPause:      'torrent:pause',      // (infoHash: string) => void
  torrentResume:     'torrent:resume',     // (infoHash: string) => void

  // Events (main -> renderer)
  torrentProgress:   'torrent:progress',   // ProgressTick

  // Playback
  playbackReport:    'playback:report',    // (infoHash: string, positionSec: number, totalSec: number) => void

  // Downloads
  downloadsList:     'downloads:list',     // () => DownloadRow[]

  // Settings
  settingsGet:       'settings:get',       // (key: keyof AppSettings) => any
  settingsSet:       'settings:set',       // (key: keyof AppSettings, value: any) => void
  pickDownloadDir:   'settings:pick-dir',  // () => string | null
} as const;

export type ChannelName = typeof IPC[keyof typeof IPC];

// ── Payload Types (for type-safe invoke/handle) ─────────────────────────

export type PayloadMap = {
  [IPC.ytsList]:        [ListParams];
  [IPC.ytsDetail]:      [number];
  [IPC.torrentAdd]:     [string, string];
  [IPC.torrentRemove]:  [string, boolean?];
  [IPC.torrentPause]:   [string];
  [IPC.torrentResume]:  [string];
  [IPC.playbackReport]: [string, number, number];
  [IPC.settingsGet]:    [keyof AppSettings];
  [IPC.settingsSet]:    [keyof AppSettings, any];
  [IPC.pickDownloadDir]: [];
};

// Return types for invoke
export type ReturnMap = {
  [IPC.ytsList]:        Movie[];
  [IPC.ytsDetail]:      MovieDetail | null;
  [IPC.torrentAdd]:     AddTorrentResult;
  [IPC.torrentRemove]:  void;
  [IPC.torrentPause]:   void;
  [IPC.torrentResume]:  void;
  [IPC.downloadsList]:  DownloadRow[];
  [IPC.settingsGet]:    any;
  [IPC.settingsSet]:    void;
  [IPC.pickDownloadDir]: string | null;
};

// ── Event types (renderer subscribes, no return) ────────────────────────

export type EventMap = {
  [IPC.torrentProgress]: ProgressTick;
};