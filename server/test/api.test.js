import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'congelo-'));
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.CONGELO_SECRET = 'secret-de-test-secret-de-test';

const { openDb, migrate, closeDb, getDb } = await import('../src/db.js');
const { initReglages } = await import('../src/service.js');
const { buildApp } = await import('../src/app.js');
const { initBackup } = await import('../src/backup.js');
const logic = await import('../../web/logic.js');

let app;
const H = (dev = 'A') => ({ 'x-device-id': dev });
const call = async (method, url, payload, dev) => {
  const res = await app.inject({ method, url, payload, headers: H(dev) });
  return { status: res.statusCode, body: res.headers['content-type']?.includes('json') ? res.json() : res.body };
};
const state = async (dev) => (await call('GET', '/api/state', undefined, dev)).body;
const isoMonthsAgo = (n) => logic.addMonths(logic.todayParis(), -n);

before(async () => {
  openDb(path.join(tmp, 'data', 'congelo.db'));
  migrate(getDb());
  initReglages();
  app = buildApp({ logger: false });
  initBackup({ error() {}, info() {} }, 'test');
  await app.ready();
});
after(async () => { await app.close(); closeDb(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('logique : date limite, statut, texte', () => {
  assert.equal(logic.dateLimite('2026-01-31', 1), '2026-03-03'); // même règle que SQLite
  assert.equal(logic.dateLimite('2026-07-01', 6, 1), '2027-02-01');
  assert.equal(logic.statut(-1), 'depasse');
  assert.equal(logic.statut(0), 'bientot');
  assert.equal(logic.statut(30, 30), 'bientot');
  assert.equal(logic.statut(31, 30), 'ok');
  assert.equal(logic.texteRestant(-5), 'dépassé de 5 j');
  assert.equal(logic.texteRestant(12), 'reste 12 j');
});

test('health renvoie la version', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.db, 'ok');
});

test('ajout en 2 touches : date du jour, fusion des quantités', async () => {
  await call('POST', '/api/items', { produit: 'haricots verts', categorie_id: 1 });
  await call('POST', '/api/items', { produit: 'Haricots verts', categorie_id: 1 });
  const s = await state();
  const h = s.stock.find((i) => i.produit === 'Haricots verts');
  assert.equal(h.quantite, 2);
  assert.equal(h.congele_le, logic.todayParis());
  assert.equal(h.statut, 'ok');
  assert.ok(s.habituels[1].includes('Haricots verts'));
});

test('date future refusée, catégorie inconnue refusée', async () => {
  assert.equal((await call('POST', '/api/items', { produit: 'X', categorie_id: 1, congele_le: '2999-01-01' })).status, 400);
  assert.equal((await call('POST', '/api/items', { produit: 'X', categorie_id: 9 })).status, 400);
});

test('sortie, archive, annuler / rétablir par appareil', async () => {
  const id = (await call('POST', '/api/items', { produit: 'Saumon', categorie_id: 4, quantite: 3 }, 'B')).body.id;
  await call('POST', `/api/items/${id}/sortie`, {}, 'B');
  let s = await state('B');
  assert.equal(s.stock.find((i) => i.id === id).quantite, 2);
  assert.equal((await call('GET', '/api/archives')).body.filter((a) => a.produit === 'Saumon').length, 1);

  // L'appareil A ne peut pas annuler l'action de B.
  assert.equal((await state('A')).undo.undoLabel, 'Ajout Haricots verts');

  await call('POST', '/api/undo', undefined, 'B');
  s = await state('B');
  assert.equal(s.stock.find((i) => i.id === id).quantite, 3);
  assert.equal((await call('GET', '/api/archives')).body.filter((a) => a.produit === 'Saumon').length, 0);
  const annulee = getDb().prepare(`SELECT statut FROM archives WHERE produit = 'Saumon'`).get();
  assert.equal(annulee.statut, 'annulé'); // jamais supprimée

  await call('POST', '/api/redo', undefined, 'B');
  s = await state('B');
  assert.equal(s.stock.find((i) => i.id === id).quantite, 2);
  assert.equal(s.undo.canRedo, false);
});

test('conflit : annulation refusée si un autre appareil a modifié', async () => {
  const id = (await call('POST', '/api/items', { produit: 'Crevettes', categorie_id: 4, quantite: 2 }, 'C')).body.id;
  await call('POST', `/api/items/${id}/sortie`, {}, 'D');
  assert.equal((await call('POST', '/api/undo', undefined, 'C')).status, 409);
});

test('alertes : dépassé, Jeté, +1 mois, tout traiter', async () => {
  const a = (await call('POST', '/api/items', { produit: 'Soupe', categorie_id: 2, congele_le: isoMonthsAgo(5) })).body.id;
  const b = (await call('POST', '/api/items', { produit: 'Gratin', categorie_id: 2, congele_le: isoMonthsAgo(4) })).body.id;
  const c = (await call('POST', '/api/items', { produit: 'Curry', categorie_id: 2, congele_le: isoMonthsAgo(4) })).body.id;
  let s = await state();
  assert.equal(s.stock.find((i) => i.id === a).statut, 'depasse');

  await call('POST', `/api/items/${a}/sortie`, { quantite: 'tout', motif: 'jeté' });
  assert.equal((await call('GET', '/api/archives?motif=jeté')).body[0].produit, 'Soupe');

  await call('POST', `/api/items/${b}/prolonger`, {});
  s = await state();
  assert.equal(s.stock.find((i) => i.id === b).prolongation_mois, 1);

  await call('POST', '/api/sorties', { ids: [b, c], motif: 'consommé' });
  s = await state();
  assert.ok(!s.stock.some((i) => [b, c].includes(i.id)));
});

test('restaurer une sortie avec sa date d\'origine', async () => {
  const d = isoMonthsAgo(2);
  const id = (await call('POST', '/api/items', { produit: 'Rôti', categorie_id: 3, congele_le: d })).body.id;
  await call('POST', `/api/items/${id}/sortie`, {});
  const arch = (await call('GET', '/api/archives')).body.find((x) => x.produit === 'Rôti');
  await call('POST', `/api/archives/${arch.id}/restaurer`, {});
  const s = await state();
  assert.equal(s.stock.find((i) => i.produit === 'Rôti').congele_le, d);
  assert.equal(getDb().prepare('SELECT statut FROM archives WHERE id = ?').get(arch.id).statut, 'restauré');
  assert.equal((await call('POST', `/api/archives/${arch.id}/restaurer`, {})).status, 400);
});

test('inventaire complet : présent, quantité, absent, tout est bon, oublié, terminer', async () => {
  await call('POST', '/api/inventaire/demarrer', {});
  let s = await state();
  assert.ok(s.inventaire.enCours);
  const items = s.stock;
  const [p, q, abs] = items;
  await call('POST', '/api/inventaire/verifier', { item_id: p.id, action: 'present' });
  await call('POST', '/api/inventaire/verifier', { item_id: q.id, action: 'quantite', quantite: q.quantite + 1 });
  await call('POST', '/api/inventaire/verifier', { item_id: abs.id, action: 'absent' });
  await call('POST', '/api/items', { produit: 'Moules', categorie_id: 4, inventaire: true, congele_le: isoMonthsAgo(1) });
  for (const c of s.categories) await call('POST', '/api/inventaire/categorie-ok', { categorie_id: c.id });
  s = await state();
  assert.equal(s.inventaire.progression.faits, s.inventaire.progression.total);
  const fin = (await call('POST', '/api/inventaire/terminer', {})).body;
  assert.equal(fin.resume.absents, 1);
  assert.equal(fin.resume.corriges, 1);
  assert.equal(fin.resume.ajoutes, 1);
  assert.equal(fin.nonVerifies, 0);
  assert.ok(fin.ecarts.some((e) => e.produit === abs.produit));
  // les écarts ne comptent pas dans les KPI
  const kpi = getDb().prepare('SELECT SUM(consommes + jetes) AS n FROM kpi_sorties_par_mois').get().n;
  const sorties = getDb().prepare(`SELECT SUM(quantite) AS n FROM archives WHERE statut = 'sorti' AND motif != 'écart inventaire'`).get().n;
  assert.equal(kpi, sorties);
});

test('réglages : durées, seuil, mot de passe jamais renvoyé', async () => {
  const r = await call('PUT', '/api/reglages', { seuil_alerte_jours: 15, durees: { 2: 4 }, sauvegarde: { nextcloud_mdp: 'motdepasse', sauvegarde_heure: '04:30' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.prochaine);
  const g = (await call('GET', '/api/reglages')).body;
  assert.equal(g.seuil_alerte_jours, '15');
  assert.equal(g.nextcloud_mdp_enregistre, true);
  assert.ok(!JSON.stringify(g).includes('motdepasse'));
  assert.ok(!('nextcloud_mdp_chiffre' in g));
  assert.equal(g.categories.find((c) => c.id === 2).duree_mois, 4);
  assert.equal((await call('PUT', '/api/reglages', { sauvegarde: { sauvegarde_heure: '25:00' } })).status, 400);
});

test('export CSV : BOM, séparateur point-virgule', async () => {
  const r = await app.inject({ method: 'GET', url: '/api/export/stock.csv' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.startsWith('﻿Catégorie;Produit;Quantité'));
});

test('sauvegarde locale puis restauration', async () => {
  const before = (await state()).stock.length;
  const b = (await call('POST', '/api/sauvegardes/maintenant', {})).body;
  assert.equal(b.local, 'ok');
  const list = (await call('GET', '/api/sauvegardes')).body;
  assert.equal(list.local[0].fichier, b.fichier);
  assert.ok(list.local[0].meta.sha256);
  await call('POST', '/api/items', { produit: 'Après sauvegarde', categorie_id: 1 });
  assert.equal((await state()).stock.length, before + 1);
  const r = await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: b.fichier });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await state()).stock.length, before);
  // l'état d'avant restauration a été sauvegardé
  assert.equal((await call('GET', '/api/sauvegardes')).body.local.length, 2);
});
