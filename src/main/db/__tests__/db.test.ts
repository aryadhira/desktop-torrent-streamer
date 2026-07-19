import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../migrations.js';
import { downloadsRepo } from '../repositories/downloads.repo.js';
import { playbackRepo } from '../repositories/playback.repo.js';
import { settingsRepo } from '../repositories/settings.repo.js';

function createTestDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}

describe('downloads repo', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => db.close());

  it('inserts and retrieves a download row', () => {
    downloadsRepo.insert(db, {
      info_hash: 'abc123',
      title: 'Test Movie',
      save_path: '/tmp/test',
    });
    const row = downloadsRepo.get(db, 'abc123');
    expect(row).toBeDefined();
    expect(row!.title).toBe('Test Movie');
    expect(row!.status).toBe('downloading');
  });

  it('updates status', () => {
    downloadsRepo.insert(db, {
      info_hash: 'abc123',
      title: 'Test Movie',
      save_path: '/tmp/test',
    });
    downloadsRepo.updateStatus(db, 'abc123', 'paused');
    const row = downloadsRepo.get(db, 'abc123');
    expect(row!.status).toBe('paused');
  });

  it('updates progress', () => {
    downloadsRepo.insert(db, {
      info_hash: 'abc123',
      title: 'Test Movie',
      save_path: '/tmp/test',
    });
    downloadsRepo.updateProgress(db, 'abc123', 500, 1000);
    const row = downloadsRepo.get(db, 'abc123');
    expect(row!.downloaded_bytes).toBe(500);
    expect(row!.total_bytes).toBe(1000);
  });

  it('removes a row', () => {
    downloadsRepo.insert(db, {
      info_hash: 'abc123',
      title: 'X',
      save_path: '/x',
    });
    downloadsRepo.remove(db, 'abc123');
    expect(downloadsRepo.get(db, 'abc123')).toBeUndefined();
  });
});

describe('playback repo', () => {
  let db: Database.Database;

  beforeEach(() => { db = createTestDb(); });
  afterEach(() => db.close());

  it('upserts and retrieves playback state', () => {
    playbackRepo.upsert(db, 'hash1', 42.5, 3600);
    const state = playbackRepo.get(db, 'hash1');
    expect(state).toBeDefined();
    expect(state!.last_position_seconds).toBe(42.5);
    expect(state!.total_duration_seconds).toBe(3600);
  });

  it('removes playback state', () => {
    playbackRepo.upsert(db, 'hash1', 10, 100);
    playbackRepo.remove(db, 'hash1');
    expect(playbackRepo.get(db, 'hash1')).toBeUndefined();
  });
});

describe('settings repo', () => {
  let db: Database.Database;

  beforeEach(() => { db = createTestDb(); });
  afterEach(() => db.close());

  it('returns undefined for missing key', () => {
    expect(settingsRepo.get(db, 'download_dir')).toBeUndefined();
  });

  it('sets and gets a value', () => {
    settingsRepo.set(db, 'download_dir', '/home/user/dl');
    expect(settingsRepo.get(db, 'download_dir')).toBe('/home/user/dl');
  });

  it('gets all with defaults', () => {
    settingsRepo.set(db, 'download_dir', '/dl');
    const all = settingsRepo.getAll(db);
    expect(all.download_dir).toBe('/dl');
    expect(all.theme).toBe('system');
  });

  it('initDefaults seeds defaults', () => {
    settingsRepo.initDefaults(db);
    const all = settingsRepo.getAll(db);
    expect(all.download_dir).toBe('');
    expect(all.max_peers).toBe(50);
  });
});