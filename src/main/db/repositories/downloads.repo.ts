import type Database from 'better-sqlite3';
import { getDb } from '../database.js';
import type { DownloadRow, DownloadStatus } from '@shared/types';

const selectRow = (db: Database.Database, infoHash: string): DownloadRow | undefined =>
  db
    .prepare<[string], DownloadRow>(
      `SELECT info_hash, title, save_path, status, total_bytes,
              downloaded_bytes, created_at, updated_at
       FROM downloads WHERE info_hash = ?`,
    )
    .get(infoHash) as DownloadRow | undefined;

// Use .bind(db) callers below

export const downloadsRepo = {
  list(db: Database.Database = getDb()): DownloadRow[] {
    return db
      .prepare<[], DownloadRow>(
        `SELECT info_hash, title, save_path, status, total_bytes,
                downloaded_bytes, created_at, updated_at
         FROM downloads ORDER BY created_at DESC`,
      )
      .all() as DownloadRow[];
  },

  listByStatus(db: Database.Database, status: DownloadStatus): DownloadRow[] {
    return db
      .prepare<[DownloadStatus], DownloadRow>(
        `SELECT info_hash, title, save_path, status, total_bytes,
                downloaded_bytes, created_at, updated_at
         FROM downloads WHERE status = ? ORDER BY created_at DESC`,
      )
      .all(status) as DownloadRow[];
  },

  get(db: Database.Database, infoHash: string): DownloadRow | undefined {
    return selectRow(db, infoHash);
  },

  insert(
    db: Database.Database,
    row: Omit<DownloadRow, 'created_at' | 'updated_at' | 'status' | 'downloaded_bytes' | 'total_bytes'> &
      Partial<Pick<DownloadRow, 'status' | 'downloaded_bytes' | 'total_bytes'>>,
  ): void {
    const now = Date.now();
    db.prepare(
      `INSERT INTO downloads
         (info_hash, title, save_path, status, total_bytes, downloaded_bytes, created_at, updated_at)
       VALUES (@info_hash, @title, @save_path, @status, @total_bytes, @downloaded_bytes, @created_at, @updated_at)`,
    ).run({
      info_hash: row.info_hash,
      title: row.title,
      save_path: row.save_path,
      status: row.status ?? 'downloading',
      total_bytes: row.total_bytes ?? 0,
      downloaded_bytes: row.downloaded_bytes ?? 0,
      created_at: now,
      updated_at: now,
    });
  },

  updateStatus(
    db: Database.Database,
    infoHash: string,
    status: DownloadStatus,
  ): void {
    db.prepare(
      `UPDATE downloads SET status = ?, updated_at = ? WHERE info_hash = ?`,
    ).run(status, Date.now(), infoHash);
  },

  updateProgress(
    db: Database.Database,
    infoHash: string,
    downloadedBytes: number,
    totalBytes: number,
  ): void {
    db.prepare(
      `UPDATE downloads
       SET downloaded_bytes = ?, total_bytes = ?, updated_at = ?
       WHERE info_hash = ?`,
    ).run(downloadedBytes, totalBytes, Date.now(), infoHash);
  },

  remove(db: Database.Database, infoHash: string): void {
    db.prepare('DELETE FROM downloads WHERE info_hash = ?').run(infoHash);
  },

  markCompleted(db: Database.Database, infoHash: string): void {
    db.prepare(
      `UPDATE downloads
       SET status = 'completed', downloaded_bytes = total_bytes, updated_at = ?
       WHERE info_hash = ?`,
    ).run(Date.now(), infoHash);
  },
};

// Default-handle: use shared internal db instance
export function listAll(): DownloadRow[] {
  return downloadsRepo.list();
}

export function insert(
  row: Parameters<typeof downloadsRepo.insert>[1],
): void {
  downloadsRepo.insert(getDb(), row);
}

export function setStatus(infoHash: string, status: DownloadStatus): void {
  downloadsRepo.updateStatus(getDb(), infoHash, status);
}

export function setProgress(
  infoHash: string,
  downloadedBytes: number,
  totalBytes: number,
): void {
  downloadsRepo.updateProgress(getDb(), infoHash, downloadedBytes, totalBytes);
}

export function setCompleted(infoHash: string): void {
  downloadsRepo.markCompleted(getDb(), infoHash);
}

export function remove(infoHash: string): void {
  downloadsRepo.remove(getDb(), infoHash);
}

export function get(infoHash: string): DownloadRow | undefined {
  return downloadsRepo.get(getDb(), infoHash);
}