const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function hasColumn(db, tableName, columnName) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return columns.some((column) => column.name === columnName);
}

function ensureColumn(db, tableName, columnName, columnSql) {
  if (!hasColumn(db, tableName, columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnSql}`);
  }
}

function openStore(dbPath) {
  ensureDir(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS watcher_state (
      watcher_key TEXT PRIMARY KEY,
      last_cursor TEXT,
      last_seen_at TEXT,
      last_error TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      stellar_id TEXT UNIQUE,
      transaction_hash TEXT,
      from_account TEXT,
      to_account TEXT,
      amount TEXT,
      asset_code TEXT,
      memo TEXT,
      raw_json TEXT NOT NULL,
      relayed_to_micro INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureColumn(db, 'payment_events', 'public_id', 'public_id TEXT');

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_public_id ON payment_events(public_id);
  `);

  return db;
}

module.exports = { openStore };
