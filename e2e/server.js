// Lance Congélo sur une base neuve, dans un dossier temporaire, pour les tests de bout en bout.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'congelo-e2e-'));
process.env.PORT ??= '3093';
process.env.DB_PATH = path.join(tmp, 'data', 'congelo.db');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.CONGELO_SECRET ??= 'secret-e2e-secret-e2e-secret-e2e';
process.env.LOG_LEVEL ??= 'warn';

const clean = () => fs.rmSync(tmp, { recursive: true, force: true });
process.on('exit', clean);

await import('../server/src/index.js');
