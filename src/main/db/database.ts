import Database from 'better-sqlite3';
import { app } from 'electron';
import { join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { runMigrations } from './migrations.js';

let _db: Database.Database | null = null;

export function getDbPath(): string {
  const userData = app?.getPath('userData') ?? process.cwd();
  if (!existsSync(userData)) mkdirSync(userData, { recursive: true });
  return join(userData, 'torrent-streamer.db');
}

export function getDb(): Database.Database {
  if (_db) return _db;
  const path = getDbPath();
  _db = new Database(path);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');
  _db.pragma('synchronous = NORMAL');
  runMigrations(_db);
  return _db;
}

export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}

// For tests: inject an in-memory database
export function setDbForTesting(db: Database.Database): void {
  _db = db;
  runMigrations(_db);
}
