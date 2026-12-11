import fs from 'node:fs';
import path from 'node:path';
import { openDb, migrate, pendingMigrations, closeDb } from './db.js';
import { initReglages } from './service.js';
import { buildApp, VERSION } from './app.js';
import { initBackup, backupDir } from './backup.js';
import { nowParis } from '../../web/logic.js';

const PORT = Number(process.env.PORT || 3002);
const DB_PATH = process.env.DB_PATH || './data/congelo.db';

const app = buildApp();
const log = app.log;

const db = openDb(DB_PATH);

// Migrations : sauvegarde préalable si la base existe déjà.
const pending = pendingMigrations(db);
if (pending.length && db.pragma('user_version', { simple: true }) > 0) {
  const dir = backupDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `avant-migration_${nowParis().replace(/[:T]/g, '-')}.db`);
  await db.backup(file);
  log.info({ file }, 'sauvegarde avant migration');
}
migrate(db, (m) => log.info(m));
initReglages();

const next = initBackup(log, VERSION);
log.info({ prochaine: next?.toISOString() ?? null }, 'sauvegarde automatique programmée');

await app.listen({ port: PORT, host: '0.0.0.0' });
log.info({ version: VERSION, port: PORT }, 'Congélo démarré');

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    log.info('arrêt demandé');
    await app.close();
    closeDb();
    process.exit(0);
  });
}
