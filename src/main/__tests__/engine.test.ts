import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../db/migrations.js';
import { downloadsRepo } from '../db/repositories/downloads.repo.js';
import { playbackRepo } from '../db/repositories/playback.repo.js';
import { byteOffsetToPieceIndex, pieceWindow, diffWindows } from '../torrent/piece-selector.js';

function createTestDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('journal_mode = WAL');
  runMigrations(db);
  return db;
}

describe('piece selector', () => {
  it('byteOffsetToPieceIndex: simple mapping', () => {
    expect(byteOffsetToPieceIndex(0, 1024)).toBe(0);
    expect(byteOffsetToPieceIndex(1024, 1024)).toBe(1);
    expect(byteOffsetToPieceIndex(1023, 1024)).toBe(0);
    expect(byteOffsetToPieceIndex(2048, 1024)).toBe(2);
  });

  it('byteOffsetToPieceIndex: rejects invalid args', () => {
    expect(() => byteOffsetToPieceIndex(-1, 1024)).toThrow();
    expect(() => byteOffsetToPieceIndex(0, 0)).toThrow();
  });

  it('pieceWindow: clamp to bounds', () => {
    expect(pieceWindow(0, 10, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(pieceWindow(8, 10, 5)).toEqual([8, 9]);
    expect(pieceWindow(-5, 10, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(pieceWindow(0, 10, 0)).toEqual([]);
  });

  it('diffWindows: returns correct select/deselect', () => {
    const next = [3, 4, 5];
    const prev = [4, 5, 6];
    const { toSelect, toDeselect } = diffWindows(next, prev);
    expect(toSelect).toEqual([3]);
    expect(toDeselect).toEqual([6]);
  });
});

describe('resume flow simulation', () => {
  let db: Database.Database;
  beforeEach(() => { db = createTestDb(); });

  it('lists downloading+paused rows for resume', () => {
    downloadsRepo.insert(db, { info_hash: 'a', title: 'A', save_path: '/a' });
    downloadsRepo.updateStatus(db, 'a', 'completed');
    downloadsRepo.insert(db, { info_hash: 'b', title: 'B', save_path: '/b' });
    downloadsRepo.insert(db, { info_hash: 'c', title: 'C', save_path: '/c' });
    downloadsRepo.updateStatus(db, 'c', 'paused');

    const active = [
      ...downloadsRepo.listByStatus(db, 'downloading'),
      ...downloadsRepo.listByStatus(db, 'paused'),
    ];
    expect(active.length).toBe(2);
    expect(active.map(r => r.info_hash).sort()).toEqual(['b', 'c']);
  });

  it('playback restore round-trip', () => {
    playbackRepo.upsert(db, 'x', 123.45, 7200);
    const stored = playbackRepo.get(db, 'x');
    expect(stored?.last_position_seconds).toBe(123.45);
    expect(stored?.total_duration_seconds).toBe(7200);
  });
});