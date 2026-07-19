// WebTorrent engine wrapper with sequential piece prioritization.
// Manages active torrents, progress tick emission, and pause/resume control.

import WebTorrent from 'webtorrent';
import type { Torrent, TorrentFile } from 'webtorrent';
import { EventEmitter } from 'node:events';
import type { ProgressTick, DownloadStatus } from '@shared/types';
import {
  byteOffsetToPieceIndex,
  pieceWindow,
  diffWindows,
} from './piece-selector.js';

const PROGRESS_WINDOW = 5;        // pieces ahead of playhead prioritized
const THROTTLE_MS = 250;          // min interval between re-selections
const PROGRESS_INTERVAL_MS = 1000;
const SELECTION_PRIORITY = 2;

interface ActiveTorrent {
  torrent: Torrent;
  infoHash: string;
  title: string;
  savePath: string;
  status: DownloadStatus;
  currentWindow: number[];
  lastSelectionAt: number;
  mainFileName: string;
}

export class TorrentEngine extends EventEmitter {
  private client: WebTorrent;
  private active = new Map<string, ActiveTorrent>();
  private progressTimer: NodeJS.Timeout | null = null;
  private maxPeers = 50;

  constructor(opts: { maxPeers?: number } = {}) {
    super();
    this.client = new WebTorrent({
      maxConns: opts.maxPeers ?? 50,
      tracker: { rtcConfig: undefined },
    });
  }

  getClient(): WebTorrent { return this.client; }

  setMaxPeers(n: number): void {
    this.maxPeers = n;
    this.client.maxConns = n;
  }

  add(magnetURI: string, savePath: string, title: string): Promise<Torrent> {
    return new Promise((resolve, reject) => {
      const infoHash = this.extractInfoHash(magnetURI);

      if (this.active.has(infoHash)) {
        const existing = this.active.get(infoHash)!;
        return resolve(existing.torrent);
      }

      const timeout = setTimeout(() => {
        reject(new Error(`Torrent add timed out after 30s for hash: ${infoHash || 'unknown'}`));
      }, 30_000);

      this.client.add(magnetURI, { path: savePath }, (torrent: Torrent) => {
        clearTimeout(timeout);
        const hash = torrent.infoHash;
        const mainFile = this.pickLargestFile(torrent);
        this.active.set(hash, {
          torrent,
          infoHash: hash,
          title,
          savePath,
          status: 'downloading',
          currentWindow: [],
          lastSelectionAt: 0,
          mainFileName: mainFile?.name ?? title,
        });
        this.startProgressTimer();
        this.emit('added', hash);
        resolve(torrent);
      });

      const onError = (err: Error) => {
        clearTimeout(timeout);
        this.client.removeListener('error', onError);
        reject(err);
      };
      this.client.once('error', onError);
    });
  }

  remove(infoHash: string, deleteFiles = false): Promise<void> {
    return new Promise((resolve, reject) => {
      const active = this.active.get(infoHash);
      if (active) {
        active.currentWindow = [];
      }
      this.active.delete(infoHash);
      this.client.remove(infoHash, { destroyStore: deleteFiles }, () => {
        if (this.active.size === 0) this.stopProgressTimer();
        resolve();
      }).catch(reject);
    });
  }

  pause(infoHash: string): void {
    const active = this.active.get(infoHash);
    if (!active) return;
    active.torrent.pause();
    active.status = 'paused';
    for (const idx of active.currentWindow) {
      active.torrent.deselect(idx);
    }
    active.currentWindow = [];
  }

  resume(infoHash: string): void {
    const active = this.active.get(infoHash);
    if (!active) return;
    active.torrent.resume();
    active.status = 'downloading';
  }

  getMainFile(infoHash: string) {
    const active = this.active.get(infoHash);
    if (!active) return null;
    return this.pickLargestFile(active.torrent);
  }

  // Prioritize pieces at playhead. Throttled per-torrent.
  prioritizeAtByte(infoHash: string, byteOffset: number): void {
    const active = this.active.get(infoHash);
    if (!active || active.status !== 'downloading') return;

    const now = Date.now();
    if (now - active.lastSelectionAt < THROTTLE_MS) return;

    const torrent = active.torrent;
    const pieceLength = torrent.pieceLength;
    if (!pieceLength) return;

    const startPiece = byteOffsetToPieceIndex(byteOffset, pieceLength);
    const nextWindow = pieceWindow(startPiece, torrent.pieces.length, PROGRESS_WINDOW);
    const diff = diffWindows(nextWindow, active.currentWindow);

    for (const idx of diff.toSelect) torrent.select(idx, SELECTION_PRIORITY);
    for (const idx of diff.toDeselect) torrent.deselect(idx);

    active.currentWindow = nextWindow;
    active.lastSelectionAt = now;
  }

  getStatus(infoHash: string): DownloadStatus | undefined {
    return this.active.get(infoHash)?.status;
  }

  listActive(): string[] {
    return Array.from(this.active.keys());
  }

  destroy(): Promise<void> {
    this.stopProgressTimer();
    return new Promise((resolve) => {
      this.client.destroy(() => resolve());
    });
  }

  // ── Internal helpers ──────────────────────────────────────────

  private startProgressTimer(): void {
    if (this.progressTimer) return;
    this.progressTimer = setInterval(() => this.emitProgress(), PROGRESS_INTERVAL_MS);
  }

  private stopProgressTimer(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private emitProgress(): void {
    for (const [infoHash, active] of this.active.entries()) {
      const t = active.torrent;
      if (!t) continue;
      const tick: ProgressTick = {
        info_hash: infoHash,
        download_speed: t.downloadSpeed,
        upload_speed: t.uploadSpeed,
        progress: t.progress,
        num_peers: t.numPeers,
        total_bytes: t.length,
        downloaded_bytes: t.downloaded,
        time_remaining:
          t.downloadSpeed > 0 ? Math.ceil((t.length - t.downloaded) / t.downloadSpeed) : -1,
        status: t.done ? 'completed' : active.status,
      };
      this.emit('progress', tick);
    }
  }

  private pickLargestFile(torrent: Torrent): TorrentFile {
    return torrent.files.reduce((a: TorrentFile, b: TorrentFile) => ((a.length ?? 0) > (b.length ?? 0) ? a : b), torrent.files[0]);
  }

  private extractInfoHash(magnet: string): string {
    const match = magnet.match(/xt=urn:btih:([a-zA-Z0-9]+)/i);
    return match ? match[1].toLowerCase() : '';
  }
}

// Singleton instance for the main process
let _instance: TorrentEngine | null = null;

export function getEngine(): TorrentEngine {
  if (!_instance) _instance = new TorrentEngine();
  return _instance;
}

export function resetEngine(): void {
  if (_instance) {
    void _instance.destroy();
    _instance = null;
  }
}