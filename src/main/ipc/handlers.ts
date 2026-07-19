import { ipcMain, BrowserWindow } from 'electron';
import { IPC } from '@shared/ipc';
import type {
  ListParams,
  AppSettings,
  AddTorrentResult,
} from '@shared/types';
import { getSourceManager } from '../services/torrent-source-manager.js';
import { getEngine } from '../torrent/engine.js';
import { createStreamServer } from '../torrent/stream-server.js';
import { downloadsRepo } from '../db/repositories/downloads.repo.js';
import { settingsService } from '../services/settings.js';
import { settingsRepo } from '../db/repositories/settings.repo.js';
import { getDb } from '../db/database.js';
import { reportProgress, flushAll as flushPlayback } from '../services/playback-reporter.js';

export function registerIpcHandlers(): void {
  const sources = () => getSourceManager();
  const engine = () => getEngine();

  ipcMain.handle(IPC.ytsList, async (_e, params: ListParams) => {
    return sources().list(params ?? {});
  });

  ipcMain.handle(IPC.ytsDetail, async (_e, id: number) => {
    return sources().detail(id);
  });

  ipcMain.handle(IPC.torrentAdd, async (_e, magnet: string, title: string): Promise<AddTorrentResult> => {
    const settings = settingsService.getAll();
    const savePath = settings.download_dir || settingsService.get('download_dir');

    await engine().add(magnet, savePath, title);
    const infoHash = parseInfoHash(magnet);
    downloadsRepo.insert(getDb(), { info_hash: infoHash, title, save_path: savePath });
    const stream = await createStreamServer(infoHash);
    return {
      info_hash: infoHash,
      title,
      stream_url: { url: stream.url, port: new URL(stream.url).port ? Number(new URL(stream.url).port) : 0 },
    };
  });

  ipcMain.handle(IPC.torrentRemove, async (_e, infoHash: string, deleteFiles?: boolean) => {
    await engine().remove(infoHash, deleteFiles);
    downloadsRepo.remove(getDb(), infoHash);
  });

  ipcMain.handle(IPC.torrentPause, async (_e, infoHash: string) => {
    engine().pause(infoHash);
    downloadsRepo.updateStatus(getDb(), infoHash, 'paused');
  });

  ipcMain.handle(IPC.torrentResume, async (_e, infoHash: string) => {
    engine().resume(infoHash);
    downloadsRepo.updateStatus(getDb(), infoHash, 'downloading');
  });

  ipcMain.on(IPC.playbackReport, (_e, infoHash: string, positionSec: number, totalSec: number) => {
    reportProgress(infoHash, positionSec, totalSec);
  });

  ipcMain.handle(IPC.downloadsList, async () => downloadsRepo.list(getDb()));

  ipcMain.handle(IPC.settingsGet, async (_e, key: keyof AppSettings) =>
    settingsRepo.get(getDb(), key),
  );

  ipcMain.handle(IPC.settingsSet, async (_e, key: keyof AppSettings, value: string) => {
    settingsRepo.set(getDb(), key, String(value));
  });

  ipcMain.handle(IPC.pickDownloadDir, async () => settingsService.pickDownloadDir());

  // Progress event emitter — pushed from engine 'progress' to renderer.
  engine().on('progress', (tick) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send(IPC.torrentProgress, tick);
    }
    // Persist progress snapshot
    downloadsRepo.updateProgress(
      getDb(),
      tick.info_hash,
      tick.downloaded_bytes,
      tick.total_bytes,
    );
    if (tick.status === 'completed') {
      downloadsRepo.markCompleted(getDb(), tick.info_hash);
    }
  });

  // Flush pending playback reports before close
  process.on('beforeExit', () => flushPlayback());
}

function parseInfoHash(magnet: string): string {
  const match = magnet.match(/xt=urn:btih:([a-zA-Z0-9]+)/i);
  return match ? match[1].toLowerCase() : '';
}