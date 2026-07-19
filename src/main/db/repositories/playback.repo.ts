import type Database from 'better-sqlite3';
import { getDb } from '../database.js';
import type { PlaybackState } from '@shared/types';

export const playbackRepo = {
  get(db: Database.Database, infoHash: string): PlaybackState | undefined {
    return db
      .prepare<[string], PlaybackState>(
        `SELECT info_hash, last_position_seconds, total_duration_seconds, updated_at
         FROM playback_history WHERE info_hash = ?`,
      )
      .get(infoHash) as PlaybackState | undefined;
  },

  upsert(
    db: Database.Database,
    infoHash: string,
    lastPositionSeconds: number,
    totalDurationSeconds: number,
  ): void {
    const now = Date.now();
    db.prepare(
      `INSERT INTO playback_history
         (info_hash, last_position_seconds, total_duration_seconds, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(info_hash) DO UPDATE SET
         last_position_seconds = excluded.last_position_seconds,
         total_duration_seconds = excluded.total_duration_seconds,
         updated_at = excluded.updated_at`,
    ).run(infoHash, lastPositionSeconds, totalDurationSeconds, now);
  },

  remove(db: Database.Database, infoHash: string): void {
    db.prepare('DELETE FROM playback_history WHERE info_hash = ?').run(infoHash);
  },

  list(db: Database.Database): PlaybackState[] {
    return db
      .prepare<[], PlaybackState>(
        `SELECT info_hash, last_position_seconds, total_duration_seconds, updated_at
         FROM playback_history ORDER BY updated_at DESC`,
      )
      .all() as PlaybackState[];
  },
};

// Convenience wrappers using default DB
export function get(infoHash: string): PlaybackState | undefined {
  return playbackRepo.get(getDb(), infoHash);
}

export function save(
  infoHash: string,
  lastPositionSeconds: number,
  totalDurationSeconds: number,
): void {
  playbackRepo.upsert(getDb(), infoHash, lastPositionSeconds, totalDurationSeconds);
}

export function remove(infoHash: string): void {
  playbackRepo.remove(getDb(), infoHash);
}