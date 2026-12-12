// Sauvegardes : copie à chaud, contrôle d'intégrité, compression, local + Nextcloud (WebDAV), planification.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import { Cron } from 'croner';
import { getDb, getDbPath, openDb, closeDb, migrate } from './db.js';
import { getReglages, HttpError, entretien, entretienDu, infoBase, remiseAZero, nouvelleBaseId } from './service.js';
import { decrypt } from './crypto.js';
import { nowParis } from '../../web/logic.js';

const PREFIX = 'congelo_';
let job = null;
let running = false;
let log = console;
let version = '0.0.0';

export function backupDir() {
  return process.env.BACKUP_DIR || path.join(path.dirname(getDbPath()), '..', 'backups');
}

function journal(declenchement, destination, fichier, taille, resultat, message = null) {
  getDb().prepare(`INSERT INTO journal_sauvegardes (le, declenchement, destination, fichier, taille_octets, resultat, message)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(nowParis(), declenchement, destination, fichier, taille, resultat, message);
}

// ---------- Nextcloud (WebDAV) ----------

function ncConfig() {
  const r = getReglages();
  if (!r.nextcloud_url || !r.nextcloud_utilisateur || !r.nextcloud_mdp_chiffre) {
    throw new Error('Nextcloud incomplet : adresse, utilisateur et mot de passe d\'application requis.');
  }
  return {
    base: `${r.nextcloud_url}/remote.php/dav/files/${encodeURIComponent(r.nextcloud_utilisateur)}`,
    dossier: r.nextcloud_dossier || 'Congelo/Sauvegardes',
    auth: 'Basic ' + Buffer.from(`${r.nextcloud_utilisateur}:${decrypt(r.nextcloud_mdp_chiffre)}`).toString('base64'),
  };
}

/** Explication en clair d'un refus de Nextcloud (affichée sous le voyant rouge). */
export function ncExplication(status) {
  if (status === 401) {
    return "identifiant ou mot de passe refusé. Avec la double authentification, le mot de passe principal ne marche pas : "
      + "créez un mot de passe d'application (Nextcloud → Paramètres personnels → Sécurité) et collez-le ici";
  }
  if (status === 404) return "adresse ou nom d'utilisateur introuvable (vérifiez l'utilisateur : c'est l'identifiant de connexion Nextcloud)";
  if (status === 403) return 'accès interdit à ce dossier pour cet utilisateur';
  if (status === 507) return 'espace Nextcloud plein';
  return '';
}

async function dav(cfg, method, rel, { body, headers = {}, ok = [200, 201, 204, 207] } = {}) {
  const url = `${cfg.base}/${rel.split('/').map(encodeURIComponent).join('/')}`;
  let res;
  try {
    res = await fetch(url, { method, body, headers: { Authorization: cfg.auth, ...headers }, signal: AbortSignal.timeout(60000) });
  } catch (e) {
    const quoi = e?.name === 'TimeoutError' ? 'ne répond pas' : 'injoignable';
    throw new Error(`Nextcloud ${quoi} à cette adresse : vérifiez l'adresse (avec le port) et que Nextcloud est allumé.`);
  }
  if (!ok.includes(res.status)) {
    const hint = ncExplication(res.status);
    throw new Error(`Nextcloud a répondu ${res.status}${hint ? ` : ${hint}` : ''}.`);
  }
  return res;
}

async function ensureFolder(cfg) {
  let acc = '';
  for (const part of cfg.dossier.split('/').filter(Boolean)) {
    acc = acc ? `${acc}/${part}` : part;
    await dav(cfg, 'MKCOL', acc, { ok: [201, 405] }); // 405 = existe déjà
  }
}

async function ncList(cfg) {
  const res = await dav(cfg, 'PROPFIND', cfg.dossier, { headers: { Depth: '1' }, ok: [207, 404] });
  if (res.status === 404) return [];
  const xml = await res.text();
  const out = [];
  for (const m of xml.matchAll(/<d:response>([\s\S]*?)<\/d:response>/gi)) {
    const href = decodeURIComponent((m[1].match(/<d:href>([^<]+)<\/d:href>/i) || [])[1] || '');
    const name = href.split('/').filter(Boolean).pop();
    if (!name || !name.startsWith(PREFIX) || !name.endsWith('.db.gz')) continue;
    const size = Number((m[1].match(/<d:getcontentlength>(\d+)<\/d:getcontentlength>/i) || [])[1] || 0);
    out.push({ fichier: name, taille_octets: size });
  }
  return out.sort((a, b) => b.fichier.localeCompare(a.fichier));
}

export async function testerNextcloud() {
  const cfg = ncConfig();
  await dav(cfg, 'PROPFIND', '', { headers: { Depth: '0' }, ok: [207] });
  await ensureFolder(cfg);
  return { ok: true, message: `Connexion réussie, dossier « ${cfg.dossier} » prêt.` };
}

// ---------- Fichiers locaux ----------

function listLocal() {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.startsWith(PREFIX) && f.endsWith('.db.gz'))
    .map((f) => {
      const metaPath = path.join(dir, f.replace(/\.db\.gz$/, '.json'));
      let meta = null;
      try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch { /* pas de manifeste */ }
      return { fichier: f, taille_octets: fs.statSync(path.join(dir, f)).size, meta };
    })
    .sort((a, b) => b.fichier.localeCompare(a.fichier));
}

/** Copies faites par scripts/update.sh avant chaque mise à jour (base brute + éventuel journal WAL), dans le même dossier. */
const MAJ_RE = /^avant-maj_congelo\.db\.(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)-(\d\d)$/;
function listMaj() {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => MAJ_RE.test(f))
    .map((f) => {
      const [, d, h, m] = f.match(MAJ_RE);
      return { fichier: f, taille_octets: fs.statSync(path.join(dir, f)).size, le: `${d}T${h}:${m}` };
    })
    .sort((a, b) => b.fichier.localeCompare(a.fichier));
}

function stamp() {
  return nowParis().slice(0, 16).replace('T', '_').replace(':', '-');
}

/** Crée l'archive compressée + manifeste dans un dossier temporaire du dossier de sauvegarde. */
async function createSnapshot() {
  const dir = backupDir();
  fs.mkdirSync(dir, { recursive: true });
  let base = `${PREFIX}${stamp()}`;
  let n = 1;
  while (fs.existsSync(path.join(dir, `${base}.db.gz`))) base = `${PREFIX}${stamp()}-${++n}`;
  const tmpDb = path.join(dir, `.${base}.db.tmp`);
  await getDb().backup(tmpDb);
  const check = new Database(tmpDb, { readonly: true });
  try {
    const integrity = check.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') throw new Error(`Contrôle d'intégrité échoué : ${integrity}`);
    const meta = {
      version,
      date: nowParis(),
      produits_au_congelateur: check.prepare('SELECT COUNT(*) AS n FROM congelateur').get().n,
      archives: check.prepare('SELECT COUNT(*) AS n FROM archives').get().n,
      courses: compterCourses(check),
    };
    const gz = zlib.gzipSync(fs.readFileSync(tmpDb), { level: 9 });
    meta.sha256 = crypto.createHash('sha256').update(gz).digest('hex');
    return { base, gz, meta };
  } finally {
    check.close();
    fs.rmSync(tmpDb, { force: true });
  }
}

function prune(list, keep, remove) {
  for (const old of list.slice(keep)) remove(old.fichier);
}

/** Sauvegarde complète. declenchement : automatique | manuel | avant_restauration | demarrage. */
export async function runBackup(declenchement = 'manuel', { forceLocal = false } = {}) {
  if (running) throw new HttpError(409, 'Une sauvegarde est déjà en cours.');
  running = true;
  const r = getReglages();
  const result = { local: null, nextcloud: null };
  try {
    const snap = await createSnapshot();
    const file = `${snap.base}.db.gz`;

    if (r.local_actif === '1' || forceLocal) {
      try {
        const dir = backupDir();
        fs.writeFileSync(path.join(dir, file), snap.gz);
        fs.writeFileSync(path.join(dir, `${snap.base}.json`), JSON.stringify(snap.meta, null, 2));
        journal(declenchement, 'local', file, snap.gz.length, 'ok');
        prune(listLocal().filter((x) => !x.fichier.includes('-import')), Number(r.local_conservation || 14), (f) => {
          fs.rmSync(path.join(dir, f), { force: true });
          fs.rmSync(path.join(dir, f.replace(/\.db\.gz$/, '.json')), { force: true });
        });
        result.local = 'ok';
      } catch (e) {
        journal(declenchement, 'local', file, null, 'echec', e.message);
        result.local = e.message;
        log.error({ err: e.message }, 'sauvegarde locale en échec');
      }
    }

    if (r.nextcloud_actif === '1' && declenchement !== 'avant_restauration') {
      result.nextcloud = await sendNextcloud(snap, file, declenchement, Number(r.nextcloud_conservation || 30));
    }
    return { ok: result.local !== null || result.nextcloud !== null, fichier: file, ...result };
  } finally {
    running = false;
  }
}

async function sendNextcloud(snap, file, declenchement, keep, attempt = 1) {
  try {
    const cfg = ncConfig();
    await ensureFolder(cfg);
    await dav(cfg, 'PUT', `${cfg.dossier}/${file}`, { body: snap.gz, headers: { 'Content-Type': 'application/gzip' } });
    await dav(cfg, 'PUT', `${cfg.dossier}/${snap.base}.json`, { body: JSON.stringify(snap.meta, null, 2), headers: { 'Content-Type': 'application/json' } });
    const remote = await ncList(cfg);
    const sent = remote.find((x) => x.fichier === file);
    if (!sent || (sent.taille_octets && sent.taille_octets !== snap.gz.length)) throw new Error('Taille reçue par Nextcloud incorrecte.');
    journal(declenchement, 'nextcloud', file, snap.gz.length, 'ok');
    for (const old of remote.slice(keep)) {
      await dav(cfg, 'DELETE', `${cfg.dossier}/${old.fichier}`, { ok: [204, 404] });
      await dav(cfg, 'DELETE', `${cfg.dossier}/${old.fichier.replace(/\.db\.gz$/, '.json')}`, { ok: [204, 404] });
    }
    return 'ok';
  } catch (e) {
    log.error({ err: e.message, attempt }, 'envoi Nextcloud en échec');
    if (declenchement === 'automatique' && attempt < 3) {
      setTimeout(() => sendNextcloud(snap, file, declenchement, keep, attempt + 1).catch(() => {}), 10 * 60 * 1000).unref();
      return `${e.message} (nouvel essai dans 10 min)`;
    }
    journal(declenchement, 'nextcloud', file, null, 'echec', e.message);
    return e.message;
  }
}

/**
 * Voyant d'une destination : 'ok' (vert), 'echec' (rouge), 'attente' (gris : rien encore), 'inactif'.
 * Nextcloud : la connexion est vérifiée en direct à chaque ouverture des Réglages ; la dernière
 * sauvegarde envoyée compte aussi (un échec reste rouge jusqu'à la prochaine réussite).
 */
function voyant(destination, actif, connexionErreur = null) {
  if (!actif) return { etat: 'inactif', message: 'désactivée' };
  const last = getDb().prepare(`SELECT * FROM journal_sauvegardes WHERE destination = ? AND declenchement != 'restauration'
    ORDER BY id DESC LIMIT 1`).get(destination);
  if (connexionErreur) return { etat: 'echec', message: connexionErreur, le: last?.le ?? null };
  if (last?.resultat === 'echec') {
    const indice = destination === 'nextcloud' ? ' La connexion marche maintenant : touchez « Sauvegarder maintenant » pour repasser au vert.' : '';
    return { etat: 'echec', message: `dernière sauvegarde en échec : ${last.message ?? 'erreur inconnue'}${indice}`, le: last.le };
  }
  if (last?.resultat === 'ok') return { etat: 'ok', message: destination === 'nextcloud' ? 'connexion OK, sauvegarde réussie' : 'sauvegarde réussie', le: last.le };
  return { etat: destination === 'nextcloud' ? 'ok' : 'attente', message: destination === 'nextcloud' ? 'connexion OK, pas encore de sauvegarde envoyée' : 'pas encore de sauvegarde', le: null };
}

export async function listBackups() {
  let nextcloud = [];
  let nextcloudErreur = null;
  const r = getReglages();
  if (r.nextcloud_actif === '1') {
    try { nextcloud = await ncList(ncConfig()); } catch (e) { nextcloudErreur = e.message; }
  }
  const journalRows = getDb().prepare(`SELECT * FROM journal_sauvegardes ORDER BY id DESC LIMIT 50`).all();
  const voyants = { local: voyant('local', r.local_actif === '1'), nextcloud: voyant('nextcloud', r.nextcloud_actif === '1', nextcloudErreur) };
  return { local: listLocal(), maj: listMaj(), nextcloud, nextcloudErreur, voyants, journal: journalRows, prochaine: job?.nextRun()?.toISOString() ?? null, base: infoBase() };
}

// ---------- Copie sur l'ordinateur (téléchargement / import) ----------

/** Copie à chaud de la base, compressée, pour l'enregistrer sur un ordinateur ou un téléphone. Rien n'est gardé sur le serveur. */
export async function copiePourOrdinateur() {
  try {
    const snap = await createSnapshot();
    journal('telechargement', 'ordinateur', `${snap.base}.db.gz`, snap.gz.length, 'ok');
    return { fichier: `${snap.base}.db.gz`, gz: snap.gz };
  } catch (e) {
    journal('telechargement', 'ordinateur', null, null, 'echec', e.message);
    throw e;
  }
}

/** Articles de la liste de courses (à acheter ou dans le caddie) ; null pour une base d'avant la liste. */
function compterCourses(base) {
  const existe = base.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'courses'`).get();
  return existe ? base.prepare(`SELECT COUNT(*) AS n FROM courses WHERE etat IN ('a_acheter', 'caddie')`).get().n : null;
}

const SQLITE_ENTETE = Buffer.from('SQLite format 3\0');
const IMPORT_MAX = 500 * 1024 * 1024;

/**
 * Importe une copie venue d'un ordinateur (.db.gz ou .db) : elle est vérifiée puis rangée avec les
 * sauvegardes locales. Rien n'est remplacé : on la restaure ensuite comme les autres (avec confirmation).
 */
export function importerCopie(contenu, nomOrigine = '') {
  const refus = (m) => { journal('import', 'ordinateur', String(nomOrigine).slice(0, 80) || null, null, 'echec', m); return new HttpError(400, m); };
  if (!Buffer.isBuffer(contenu) || contenu.length === 0) throw refus('Fichier vide.');
  let brut;
  if (contenu.subarray(0, 16).equals(SQLITE_ENTETE)) brut = contenu;
  else {
    try { brut = zlib.gunzipSync(contenu, { maxOutputLength: IMPORT_MAX }); } catch { throw refus("Ce fichier n'est pas une sauvegarde Congélo (ni .db.gz, ni .db)."); }
  }
  if (!brut.subarray(0, 16).equals(SQLITE_ENTETE)) throw refus("Ce fichier n'est pas une sauvegarde Congélo.");
  const dir = backupDir();
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.import-${process.pid}-${Date.now()}.db.tmp`);
  let meta;
  try {
    fs.writeFileSync(tmp, brut);
    const check = new Database(tmp, { readonly: true });
    try {
      if (check.pragma('integrity_check', { simple: true }) !== 'ok') throw refus('Sauvegarde abîmée (contrôle d\'intégrité).');
      const tables = new Set(check.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all().map((t) => t.name));
      if (!tables.has('congelateur') || !tables.has('archives')) throw refus("Ce fichier n'est pas une sauvegarde Congélo (tables absentes).");
      meta = {
        version: null, date: nowParis(), importe: true, nom_origine: String(nomOrigine).slice(0, 120) || null,
        produits_au_congelateur: check.prepare('SELECT COUNT(*) AS n FROM congelateur').get().n,
        archives: check.prepare('SELECT COUNT(*) AS n FROM archives').get().n,
        courses: compterCourses(check),
      };
    } finally {
      check.close();
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw refus(`Fichier illisible : ${e.message}`);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  let base = `${PREFIX}${stamp()}-import`;
  let n = 1;
  while (fs.existsSync(path.join(dir, `${base}.db.gz`))) base = `${PREFIX}${stamp()}-import${++n}`;
  const gz = contenu.subarray(0, 16).equals(SQLITE_ENTETE) ? zlib.gzipSync(brut, { level: 9 }) : contenu;
  meta.sha256 = crypto.createHash('sha256').update(gz).digest('hex');
  fs.writeFileSync(path.join(dir, `${base}.db.gz`), gz);
  fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify(meta, null, 2));
  journal('import', 'ordinateur', `${base}.db.gz`, gz.length, 'ok', meta.nom_origine);
  return { ok: true, fichier: `${base}.db.gz`, produits_au_congelateur: meta.produits_au_congelateur, archives: meta.archives };
}

/** Restaure une sauvegarde : sauvegarde l'état actuel, vérifie, remplace la base, rouvre. */
export async function restoreBackup({ source, fichier }) {
  const estMaj = source === 'maj';
  if (estMaj ? !MAJ_RE.test(String(fichier)) : !/^congelo_[\w-]+\.db\.gz$/.test(String(fichier))) throw new HttpError(400, 'Nom de fichier invalide.');
  let gz;
  let expectedSha = null;
  if (estMaj) {
    if (!fs.existsSync(path.join(backupDir(), fichier))) throw new HttpError(404, 'Sauvegarde introuvable.');
  } else if (source === 'local') {
    const p = path.join(backupDir(), fichier);
    if (!fs.existsSync(p)) throw new HttpError(404, 'Sauvegarde introuvable.');
    gz = fs.readFileSync(p);
    try { expectedSha = JSON.parse(fs.readFileSync(p.replace(/\.db\.gz$/, '.json'), 'utf8')).sha256; } catch { /* sans manifeste */ }
  } else if (source === 'nextcloud') {
    const cfg = ncConfig();
    gz = Buffer.from(await (await dav(cfg, 'GET', `${cfg.dossier}/${fichier}`, { ok: [200] })).arrayBuffer());
    try {
      expectedSha = JSON.parse(await (await dav(cfg, 'GET', `${cfg.dossier}/${fichier.replace(/\.db\.gz$/, '.json')}`, { ok: [200] })).text()).sha256;
    } catch { /* sans manifeste */ }
  } else {
    throw new HttpError(400, 'Source inconnue.');
  }
  if (expectedSha && crypto.createHash('sha256').update(gz).digest('hex') !== expectedSha) {
    throw new HttpError(400, 'Empreinte SHA-256 incorrecte : fichier abîmé, restauration annulée.');
  }
  const dbPath = getDbPath();
  const candidate = `${dbPath}.restore`;
  try {
    if (estMaj) {
      // Copie brute : la base et, s'il existe, son journal WAL copié au même moment (appliqué à l'ouverture).
      const stampMaj = fichier.slice('avant-maj_congelo.db.'.length);
      fs.copyFileSync(path.join(backupDir(), fichier), candidate);
      const wal = path.join(backupDir(), `avant-maj_congelo.db-wal.${stampMaj}`);
      if (fs.existsSync(wal)) fs.copyFileSync(wal, `${candidate}-wal`);
    } else {
      fs.writeFileSync(candidate, zlib.gunzipSync(gz));
    }
    const check = new Database(candidate);
    try {
      if (check.pragma('integrity_check', { simple: true }) !== 'ok') throw new HttpError(400, 'Sauvegarde abîmée (intégrité).');
      migrate(check);
    } finally {
      check.close();
    }
    // Sans copie de l'état actuel, la restauration ne pourrait pas être défaite : on s'arrête.
    const avant = await runBackup('avant_restauration', { forceLocal: true });
    if (avant.local !== 'ok') {
      throw new HttpError(500, `Impossible de sauvegarder l'état actuel (${avant.local}) : restauration annulée, rien n'a changé.`);
    }
  } catch (e) {
    for (const ext of ['', '-wal', '-shm']) fs.rmSync(candidate + ext, { force: true });
    throw e;
  }
  closeDb();
  for (const ext of ['-wal', '-shm']) fs.rmSync(dbPath + ext, { force: true });
  fs.renameSync(candidate, dbPath);
  openDb(dbPath);
  nouvelleBaseId(); // les coches de courses gardées hors réseau visaient l'ancienne base : elles seront refusées
  getDb().prepare(`INSERT INTO journal_sauvegardes (le, declenchement, destination, fichier, resultat)
    VALUES (?, 'restauration', ?, ?, 'ok')`).run(nowParis(), source, fichier);
  schedule();
  const quand = estMaj
    ? fichier.replace(MAJ_RE, (x, d, h, m) => `${d.split('-').reverse().join('/')} à ${h}:${m} (avant mise à jour)`)
    : fichier.slice(8, 24).replace('_', ' à ').replace(/-(\d\d)$/, ':$1');
  return { ok: true, message: `Sauvegarde du ${quand} restaurée.` };
}

/**
 * Entretien hebdomadaire, juste après une sauvegarde automatique réussie :
 * ce qui est nettoyé existe donc encore dans la sauvegarde. Ne bloque jamais l'appli.
 */
export function entretienApresSauvegarde(r, now = new Date()) {
  if (r?.local !== 'ok' && r?.nextcloud !== 'ok') return null;
  if (!entretienDu(now)) return null;
  try {
    const res = entretien(now);
    log.info({ ...res }, 'entretien de la base terminé');
    return res;
  } catch (e) {
    log.error({ err: e.message }, 'entretien de la base en échec');
    return null;
  }
}

/** Remise à zéro : sauvegarde locale obligatoire avant ; sans elle, rien n'est effacé. */
export async function razApresSauvegarde({ confirmation } = {}) {
  if (confirmation !== 'RAZ') throw new HttpError(400, 'Confirmation manquante : rien n\'a été effacé.');
  const avant = await runBackup('avant_raz', { forceLocal: true });
  if (avant.local !== 'ok') {
    throw new HttpError(500, `Impossible de sauvegarder l'état actuel (${avant.local}) : remise à zéro annulée, rien n'a été effacé.`);
  }
  const n = remiseAZero();
  log.info({ ...n, sauvegarde: avant.fichier }, 'remise à zéro');
  return { ok: true, ...n, sauvegarde: avant.fichier,
    message: `Appli remise à zéro (${n.produits} produits, ${n.archives} lignes d'historique effacés). Sauvegarde faite avant : restaurable depuis les réglages.` };
}

/** (Re)programme la sauvegarde automatique selon les réglages. */
export function schedule() {
  if (job) job.stop();
  job = null;
  const r = getReglages();
  if (r.sauvegarde_auto !== '1') return null;
  const [h, m] = (r.sauvegarde_heure || '03:00').split(':').map(Number);
  const dow = r.sauvegarde_frequence === 'semaine' ? Number(r.sauvegarde_jour || 1) % 7 : '*';
  job = new Cron(`${m} ${h} * * ${dow}`, { timezone: 'Europe/Paris', protect: true, unref: true }, () => {
    runBackup('automatique')
      .then((r) => entretienApresSauvegarde(r))
      .catch((e) => log.error({ err: e.message }, 'sauvegarde automatique en échec'));
  });
  return job.nextRun();
}

export function initBackup(logger, appVersion) {
  log = logger;
  version = appVersion;
  return schedule();
}
