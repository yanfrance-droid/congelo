// Tout ce que l'appli enregistre est-il dans les sauvegardes, et revient-il à la restauration ?
// Comparaison table par table, pour chaque chemin : automatique, manuelle, Nextcloud, copie sur l'appareil, copie d'avant mise à jour.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'congelo-sauv-'));
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.CONGELO_SECRET = 'secret-de-test-secret-de-test';

const { openDb, migrate, closeDb, getDb } = await import('../src/db.js');
const { initReglages } = await import('../src/service.js');
const { buildApp } = await import('../src/app.js');
const { initBackup, runBackup } = await import('../src/backup.js');
const { addMonths, todayParis } = await import('../../web/logic.js');

let app;
let nuage; // faux Nextcloud
const fichiers = new Map();
const call = async (method, url, payload) => {
  const res = await app.inject({ method, url, payload, headers: { 'x-device-id': 'S' } });
  assert.ok(res.statusCode < 300, `${method} ${url} : ${res.statusCode} ${res.body}`);
  return res.json();
};

/** Contenu de TOUTES les tables (une table ajoutée plus tard est donc vérifiée d'office), sauf ce qui change exprès : numéro de la base, date du dernier entretien. */
function photo(db = getDb()) {
  const out = {};
  for (const { name } of db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all()) {
    if (name === 'journal_sauvegardes') continue;
    out[name] = db.prepare(`SELECT * FROM ${name}`).all().filter((l) => !(name === 'reglages' && ['base_id', 'entretien_le'].includes(l.cle)));
  }
  return out;
}

before(async () => {
  openDb(path.join(tmp, 'data', 'congelo.db'));
  migrate(getDb());
  initReglages();
  app = buildApp({ logger: false });
  initBackup({ error() {}, info() {} }, 'test');
  await app.ready();
  nuage = http.createServer((req, res) => {
    const nom = decodeURIComponent(req.url);
    const corps = [];
    req.on('data', (c) => corps.push(c)).on('end', () => {
      if (req.method === 'MKCOL') return res.writeHead(201).end();
      if (req.method === 'PUT') { fichiers.set(nom, Buffer.concat(corps)); return res.writeHead(201).end(); }
      if (req.method === 'DELETE') { fichiers.delete(nom); return res.writeHead(204).end(); }
      if (req.method === 'GET') return fichiers.has(nom) ? res.writeHead(200).end(fichiers.get(nom)) : res.writeHead(404).end();
      res.writeHead(207).end(`<d:multistatus>${[...fichiers].map(([f, b]) => `<d:response><d:href>${encodeURI(f)}</d:href><d:getcontentlength>${b.length}</d:getcontentlength></d:response>`).join('')}</d:multistatus>`);
    });
  });
  await new Promise((ok) => nuage.listen(0, '127.0.0.1', ok));
});
after(async () => {
  nuage.close();
  await app.close();
  closeDb();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('tout est sauvegardé et restauré : automatique, manuelle, Nextcloud, copie sur l\'appareil', async () => {
  // Un exemple de chaque nouveauté.
  await call('PUT', '/api/reglages', { sauvegarde: { local_actif: true, nextcloud_actif: true, nextcloud_url: `http://127.0.0.1:${nuage.address().port}`, nextcloud_utilisateur: 'test', nextcloud_mdp: 'mot-de-passe-test' } });
  const today = todayParis();
  const frites = (await call('POST', '/api/items', { produit: 'Frites', categorie_id: 1, poids_g: 500, quantite: 2, congelateur_id: 2, congele_le: addMonths(today, -1) })).id;
  await call('POST', '/api/items', { produit: 'Colin', categorie_id: 4, surgele_mois: 18 });
  await call('POST', '/api/items', { produit: 'Brioche', categorie_id: 7, duree_mois: 2 });
  await call('POST', '/api/items', { produit: 'Comté râpé', categorie_id: 8 });
  await call('POST', '/api/items', { produit: 'Machin', categorie_id: 6 });
  await call('POST', `/api/items/${frites}/sortie`, { grammes: 200 });
  await call('POST', `/api/items/${frites}/sortie`, { motif: 'jeté' });
  const pain = (await call('POST', '/api/courses', { produit: 'Pain' })).id;
  const truc = (await call('POST', '/api/courses', { produit: 'Bidule', quantite: 3 })).id;
  await call('POST', '/api/courses', { produit: 'Lessive' });
  await call('PATCH', `/api/courses/${truc}`, { rayon: 'hygiene' });
  await call('PATCH', `/api/courses/${pain}`, { caddie: true });
  await call('POST', '/api/courses/terminer', { ranger: [pain] });

  const attendu = photo();
  const nb = (t, f) => attendu[t].filter(f).length;
  assert.ok(nb('congelateur', (i) => i.surgele_mois === 18), 'acheté surgelé');
  assert.ok(nb('archives', (a) => a.partie === 1), 'paquet entamé');
  assert.ok(nb('courses', (c) => c.rayon === 'hygiene' && c.quantite === 3), 'rubrique corrigée');
  assert.ok(nb('courses', (c) => c.etat === 'achete' && c.range_au_congelateur === 1), 'mémoire des courses');
  assert.ok(nb('reglages', (r) => r.cle === 'durees_perso' && r.valeur.includes('"7|brioche":2')), 'durée choisie');
  assert.equal(nb('categories', () => true), 8);

  const auto = await runBackup('automatique');
  const manuelle = await call('POST', '/api/sauvegardes/maintenant', {});
  assert.deepEqual([auto.local, auto.nextcloud, manuelle.local, manuelle.nextcloud], ['ok', 'ok', 'ok', 'ok']);
  const copie = await app.inject({ method: 'GET', url: '/api/sauvegardes/copie', headers: { 'x-device-id': 'S' } });
  const importee = (await app.inject({ method: 'POST', url: '/api/sauvegardes/importer', payload: copie.rawPayload,
    headers: { 'content-type': 'application/octet-stream', 'x-nom-fichier': 'copie.db.gz' } })).json();
  const chemins = { 'automatique, locale': ['local', auto.fichier], 'automatique, Nextcloud': ['nextcloud', auto.fichier],
    'manuelle, locale': ['local', manuelle.fichier], 'manuelle, Nextcloud': ['nextcloud', manuelle.fichier], 'copie importée': ['local', importee.fichier] };
  for (const [nom, [source, fichier]] of Object.entries(chemins)) {
    // On abîme tout, puis on restaure.
    await call('POST', '/api/items', { produit: 'Après la sauvegarde', categorie_id: 7 });
    getDb().exec(`DELETE FROM courses; UPDATE congelateur SET surgele_mois = NULL, categorie_id = 6; UPDATE archives SET partie = NULL; DELETE FROM reglages WHERE cle = 'durees_perso'; UPDATE categories SET duree_mois = 1`);
    assert.notDeepEqual(photo(), attendu);
    await call('POST', '/api/sauvegardes/restaurer', { source, fichier });
    assert.deepEqual(photo(), attendu, nom);
  }
});

/** Base d'une ancienne version : les migrations jusqu'à `version`, puis des données de l'époque. */
function ancienneBase(fichier, version, sql) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  const db = new Database(fichier);
  for (const f of fs.readdirSync(dir).filter((x) => parseInt(x, 10) <= version).sort()) db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  db.pragma(`user_version = ${version}`);
  db.exec(sql);
  db.close();
  return fs.readFileSync(fichier);
}

const DONNEES_040 = `
  UPDATE categories SET duree_mois = 5 WHERE id = 6;
  INSERT INTO reglages (cle, valeur) VALUES ('durees_perso', '{"6|beurre":7,"3|poulet":10,"6|bidule":2}');
  INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, ajoute_le) VALUES
    ('Beurre', 6, 2, '2026-11-01', '2026-11-01'), ('Pain de campagne', 6, 1, '2026-11-02', '2026-11-02'), ('Herbes', 6, 1, '2026-11-03', '2026-11-03'),
    ('Glaçons', 6, 1, '2026-11-04', '2026-11-04'), ('Bidule', 6, 1, '2026-11-05', '2026-11-05'), ('Poulet', 3, 1, '2026-11-06', '2026-11-06');
  INSERT INTO archives (produit, categorie_id, quantite, congele_le, sorti_le) VALUES ('Gruyère râpé', 6, 1, '2026-10-01', '2026-11-02T10:00:00'), ('Chose', 6, 1, '2026-10-01', '2026-11-02T10:00:00');
  INSERT INTO courses (produit, categorie_id, rayon, quantite, etat, ajoute_le, termine_le, garder) VALUES
    ('Lait', NULL, 'autres', 2, 'a_acheter', '2026-12-01T10:00:00', NULL, 1), ('Jambon', NULL, 'autres', 1, 'caddie', '2026-12-01T10:00:00', NULL, 0),
    ('Café', NULL, 'boissons', 1, 'a_acheter', '2026-12-01T10:00:00', NULL, 0), ('Sirop maison', NULL, 'boissons', 1, 'a_acheter', '2026-12-01T10:00:00', NULL, 0),
    ('Litière', NULL, 'animaux', 1, 'a_acheter', '2026-12-01T10:00:00', NULL, 0), ('Beurre', 6, NULL, 1, 'achete', '2026-11-01T10:00:00', '2026-11-01T11:00:00', 0),
    ('Frites', 1, NULL, 3, 'retire', '2026-11-01T10:00:00', '2026-11-01T11:00:00', 0), ('Zigoto', NULL, 'autres', 1, 'a_acheter', '2026-12-01T10:00:00', NULL, 0);`;

function verifier040() {
  const db = getDb();
  assert.equal(db.pragma('user_version', { simple: true }), 9);
  const cat = Object.fromEntries(db.prepare('SELECT produit, categorie_id FROM congelateur').all().map((r) => [r.produit, r.categorie_id]));
  assert.deepEqual(cat, { Beurre: 8, 'Pain de campagne': 7, Herbes: 1, Glaçons: 5, Bidule: 6, Poulet: 3 }, 'rien n\'est perdu, le reconnu est classé');
  assert.deepEqual(db.prepare('SELECT produit, categorie_id FROM archives ORDER BY id').all().map((r) => r.categorie_id), [8, 6]);
  assert.deepEqual(db.prepare('SELECT id, nom, duree_mois FROM categories WHERE id >= 6 ORDER BY id').all().map((c) => [c.nom, c.duree_mois]),
    [['À classer', 5], ['Pains et pâtes', 5], ['Beurre et fromage', 5]], 'la durée réglée par le foyer est gardée');
  assert.deepEqual(JSON.parse(db.prepare(`SELECT valeur FROM reglages WHERE cle = 'durees_perso'`).get().valeur), { '8|beurre': 7, '3|poulet': 10, '6|bidule': 2 });
  assert.deepEqual(db.prepare('SELECT produit, rayon, categorie_id, quantite, etat, garder FROM courses ORDER BY id').all().map((c) => Object.values(c)), [
    ['Lait', 'cremerie', null, 2, 'a_acheter', 1], ['Jambon', 'viandes', 3, 1, 'caddie', 0],
    ['Café', 'petit_dej', null, 1, 'a_acheter', 0], ['Sirop maison', 'boissons', null, 1, 'a_acheter', 0],
    ['Litière', 'animaux', null, 1, 'a_acheter', 0], ['Beurre', 'cremerie', 8, 1, 'achete', 0],
    ['Frites', 'surgeles', 1, 3, 'retire', 0], ['Zigoto', 'a_classer', null, 1, 'a_acheter', 0]]);
}

test('une sauvegarde de la version 0.4.0 est convertie et reclassée à la restauration (importée, ou d\'avant mise à jour)', async () => {
  const brut = ancienneBase(path.join(tmp, 'v040.db'), 6, DONNEES_040);
  const imp = await app.inject({ method: 'POST', url: '/api/sauvegardes/importer', payload: zlib.gzipSync(brut), headers: { 'content-type': 'application/octet-stream', 'x-nom-fichier': 'v040.db.gz' } });
  assert.equal(imp.statusCode, 200, imp.body);
  await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: imp.json().fichier });
  verifier040();
  const s = await call('GET', '/api/state');
  assert.equal(s.stock.length, 6);
  assert.equal(s.stock.find((i) => i.produit === 'Beurre').duree_mois, 7, 'durée choisie retrouvée dans la nouvelle catégorie');

  const maj = 'avant-maj_congelo.db.2026-12-01_10-00-00';
  fs.writeFileSync(path.join(process.env.BACKUP_DIR, maj), brut);
  await call('POST', '/api/sauvegardes/restaurer', { source: 'maj', fichier: maj });
  verifier040();
});

test('mise à jour d\'une base de chaque version passée : aucune ligne perdue', () => {
  for (let v = 1; v <= 8; v++) {
    const f = path.join(tmp, `depuis-${v}.db`);
    ancienneBase(f, v, `INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, ajoute_le) VALUES ('Soupe', 2, 2, '2026-11-01', '2026-11-01');
      INSERT INTO archives (produit, categorie_id, quantite, congele_le, sorti_le) VALUES ('Pizza', 2, 1, '2026-10-01', '2026-11-02T10:00:00');
      ${v >= 5 ? `INSERT INTO courses (produit, categorie_id, ajoute_le) VALUES ('Riz', NULL, '2026-12-01T10:00:00');` : ''}`);
    const db = new Database(f);
    migrate(db);
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
    assert.equal(db.pragma('foreign_key_check').length, 0);
    assert.deepEqual([db.prepare('SELECT SUM(quantite) AS n FROM congelateur').get().n, db.prepare('SELECT COUNT(*) AS n FROM archives').get().n], [2, 1], `depuis ${v}`);
    if (v >= 5) assert.equal(db.prepare('SELECT rayon FROM courses').get().rayon, 'epicerie');
    db.close();
  }
});
