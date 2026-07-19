import type Database from 'better-sqlite3';
import { getDb } from '../database.js';
import type { AppSettings } from '@shared/types';

const DEFAULTS: AppSettings = {
  download_dir: '',
  max_download_speed: 0,
  max_upload_speed: 0,
  max_peers: 50,
  theme: 'system',
};

const NUMERIC_KEYS: ReadonlySet<keyof AppSettings> = new Set([
  'max_download_speed',
  'max_upload_speed',
  'max_peers',
]);

function coerce(key: keyof AppSettings, raw: string): string | number {
  return NUMERIC_KEYS.has(key) ? Number(raw) : raw;
}

export const settingsRepo = {
  get(db: Database.Database, key: keyof AppSettings): string | undefined {
    return db.prepare<[string], { value: string }>('SELECT value FROM settings WHERE key = ?')
      .get(key as string)?.value;
  },

  set(db: Database.Database, key: keyof AppSettings, value: string): void {
    db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(key as string, value);
  },

  getAll(db: Database.Database): AppSettings {
    const rows = db.prepare<[], { key: keyof AppSettings; value: string }>(
      'SELECT key, value FROM settings',
    ).all();
    const out: AppSettings = { ...DEFAULTS };
    for (const { key, value } of rows) {
      if (key in out) {
        (out as Record<keyof AppSettings, string | number>)[key] = coerce(key, value) as never;
      }
    }
    return out;
  },

  initDefaults(db: Database.Database): void {
    for (const [key, value] of Object.entries(DEFAULTS)) {
      db.prepare(
        `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`,
      ).run(key, String(value));
    }
  },
};

let _cached: AppSettings | null = null;

export function getSetting<K extends keyof AppSettings>(key: K): AppSettings[K] {
  if (!_cached) _cached = settingsRepo.getAll(getDb());
  return _cached[key];
}

export function setSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
): void {
  const db = getDb();
  settingsRepo.set(db, key, String(value));
  if (!_cached) _cached = settingsRepo.getAll(db);
  _cached[key] = value;
}

export function getAllSettings(): AppSettings {
  if (!_cached) _cached = settingsRepo.getAll(getDb());
  return _cached;
}

export function ensureDefaults(): void {
  settingsRepo.initDefaults(getDb());
}