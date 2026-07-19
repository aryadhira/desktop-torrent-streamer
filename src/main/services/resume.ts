// Boot-time resume flow. Re-adds all non-completed torrents via their stored magnets
// (we re-use save_path; metadata + verified blocks auto-reload from disk via WebTorrent).

import { getEngine } from '../torrent/engine.js';
import { downloadsRepo } from '../db/repositories/downloads.repo.js';
import { getDb } from '../db/database.js';

export async function resumeAllDownloads(): Promise<void> {
  const db = getDb();
  const rows = downloadsRepo.listByStatus(db, 'downloading');
  const paused = downloadsRepo.listByStatus(db, 'paused');
  const engine = getEngine();

  for (const row of [...rows, ...paused]) {
    if (!row.save_path) continue;
    // Re-add: WebTorrent will use existing on-disk block state and verify via piece hashes.
    // We pass a placeholder magnet if none stored; downstream code should persist magnets
    // alongside the row when the user first streams.
    const magnet = row.info_hash;
    try {
      await engine.add(`magnet:?xt=urn:btih:${magnet}`, row.save_path, row.title);
      if (row.status === 'paused') engine.pause(magnet);
    } catch (err) {
      console.error(`[resume] failed to resume ${row.info_hash}`, err);
    }
  }
}