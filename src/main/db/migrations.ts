import type Database from 'better-sqlite3';

const MIGRATIONS: { id: number; up: string }[] = [
  {
    id: 1,
    up: `
      CREATE TABLE IF NOT EXISTS downloads (
        info_hash TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        save_path TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'downloading'
          CHECK(status IN ('downloading','paused','completed','error')),
        total_bytes INTEGER NOT NULL DEFAULT 0,
        downloaded_bytes INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS playback_history (
        info_hash TEXT PRIMARY KEY,
        last_position_seconds REAL NOT NULL DEFAULT 0,
        total_duration_seconds REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
    `,
  },
];

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare<[], { id: number }>('SELECT id FROM _migrations').all().map((r) => r.id),
  );

  const insertMigration = db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)');
  const now = Date.now();

  for (const m of MIGRATIONS) {
    if (applied.has(m.id)) continue;
    db.transaction(() => {
      db.exec(m.up);
      insertMigration.run(m.id, now);
    })();
  }
}
