// Type declarations for window.api exposed by preload.
import type { ListParams, Movie, MovieDetail, DownloadRow, ProgressTick, AddTorrentResult, AppSettings } from '@shared/types';

declare global {
  interface Window {
    api: {
      ytsList: (params?: ListParams) => Promise<Movie[]>;
      ytsDetail: (id: number) => Promise<MovieDetail> | null;
      torrentAdd: (magnet: string, title: string) => Promise<AddTorrentResult>;
      torrentRemove: (infoHash: string, deleteFiles?: boolean) => Promise<void>;
      torrentPause: (infoHash: string) => Promise<void>;
      torrentResume: (infoHash: string) => Promise<void>;
      onTorrentProgress: (cb: (tick: ProgressTick) => void) => () => void;
      reportPlayback: (infoHash: string, positionSec: number, totalSec: number) => void;
      downloadsList: () => Promise<DownloadRow[]>;
      settingsGet: (key: keyof AppSettings) => Promise<any>;
      settingsSet: (key: keyof AppSettings, value: string) => Promise<void>;
      pickDownloadDir: () => Promise<string | null>;
    };
  }
}

export {};
