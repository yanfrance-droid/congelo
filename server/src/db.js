import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reclasser } from './classement.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

let db = null;
let dbPath = null;

/** Liste des migrations : [{ version, file }] triées. */
function migrations() {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.*\.sql$/.test(f))
    .map((f) => ({ version: parseInt(f, 10), file: path.join(MIGRATIONS_DIR, f) }))
    .sort((a, b) => a.version - b.version);
}

export function pendingMigrations(database) {
  const current = database.pragma('user_version', { simple: true });
  return migrations().filter((m) => m.version > current);
}

/** Suite en JavaScript d'une migration, dans la même transaction (ce que le SQL seul ne sait pas faire). */
const APRES = { 9: reclasser };

/** Applique les migrations manquantes, chacune dans une transaction. */
export function migrate(database, log = () => {}) {
  for (const m of pendingMigrations(database)) {
    const sql = fs.readFileSync(m.file, 'utf8');
    database.transaction(() => {
      database.exec(sql);
      APRES[m.version]?.(database);
      database.pragma(`user_version = ${m.version}`);
    })();
    log(`migration ${path.basename(m.file)} appliquée`);
  }
}

export function openDb(file) {
  dbPath = file;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

export function getDb() {
  return db;
}

export function getDbPath() {
  return dbPath;
}

export function closeDb() {
  if (db) db.close();
  db = null;
}
