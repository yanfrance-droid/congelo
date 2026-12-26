import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'congelo-'));
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.CONGELO_SECRET = 'secret-de-test-secret-de-test';

const { openDb, migrate, closeDb, getDb, getDbPath } = await import('../src/db.js');
const { initReglages } = await import('../src/service.js');
const { buildApp } = await import('../src/app.js');
const { initBackup } = await import('../src/backup.js');
const logic = await import('../../web/logic.js');
const rayons = await import('../../web/rayons.js');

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
  assert.equal(logic.statut(0), 'depasse', 'date atteinte : urgent (D-040)');
  assert.equal(logic.statut(1), 'bientot');
  assert.equal(logic.statut(30, 30), 'bientot');
  assert.equal(logic.statut(31, 30), 'ok');
  assert.equal(logic.texteRestant(-5), '5 jours de retard');
  assert.equal(logic.texteRestant(-1), '1 jour de retard');
  assert.equal(logic.texteRestant(0), "à manger aujourd'hui");
  assert.equal(logic.texteRestant(12), 'encore 12 jours');
  assert.equal(logic.texteRestant(95), 'encore 3 mois');
  assert.equal(logic.paquets(1), '1 paquet');
  assert.equal(logic.paquets(3), '3 paquets');
  assert.equal(logic.dureeTexte(150), '5 mois');
  assert.equal(logic.poidsTexte(500), '500\u00a0g');
  assert.equal(logic.poidsTexte(1000), '1\u00a0kg');
  assert.equal(logic.poidsTexte(1500), '1,5\u00a0kg');
  assert.equal(logic.paquetsPoids(2, 500), '2 paquets de 500\u00a0g');
  assert.equal(logic.paquetsPoids(1, null), '1 paquet');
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

test('date impossible refusée (31 février, mois 13), même au bon format', async () => {
  for (const d of ['2026-02-31', '2025-02-29', '2026-04-31', '2026-13-01', '2026-00-10']) {
    assert.equal((await call('POST', '/api/items', { produit: 'Date fausse', categorie_id: 1, congele_le: d }, 'D')).status, 400, d);
  }
  assert.equal((await call('POST', '/api/items', { produit: 'Date bissextile', categorie_id: 1, congele_le: '2024-02-29' }, 'D')).status, 200);
  const it = (await state('D')).stock.find((i) => i.produit === 'Date bissextile');
  assert.equal((await call('PATCH', `/api/items/${it.id}`, { congele_le: '2026-02-30' }, 'D')).status, 400);
  await call('POST', `/api/items/${it.id}/sortie`, { quantite: 'tout' }, 'D');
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
  assert.ok(r.body.startsWith('﻿Congélateur;Catégorie;Produit;Poids du paquet (g);Quantité'));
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

test('conflit : annuler une sortie déjà restaurée sur un autre appareil est refusé (pas de doublon)', async () => {
  const id = (await call('POST', '/api/items', { produit: 'Lasagnes', categorie_id: 2 }, 'E')).body.id;
  // Un ajout ultérieur : la restauration ne pourra pas reprendre le même identifiant.
  await call('POST', '/api/items', { produit: 'Blanquette', categorie_id: 2 }, 'F');
  await call('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, 'E');
  const arch = (await call('GET', '/api/archives')).body.find((a) => a.produit === 'Lasagnes');
  assert.equal((await call('POST', `/api/archives/${arch.id}/restaurer`, {}, 'F')).status, 200);
  assert.equal((await call('POST', '/api/undo', undefined, 'E')).status, 409);
  const total = (await state()).stock.filter((i) => i.produit === 'Lasagnes').reduce((s, i) => s + i.quantite, 0);
  assert.equal(total, 1);
  assert.equal(getDb().prepare('SELECT statut FROM archives WHERE id = ?').get(arch.id).statut, 'restauré');
});

test('Nextcloud : changer l\'adresse ou l\'utilisateur efface le mot de passe enregistré', async () => {
  const enregistre = async () => (await call('GET', '/api/reglages')).body.nextcloud_mdp_enregistre;
  await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: 'http://nc.local:8080', nextcloud_utilisateur: 'bob', nextcloud_mdp: 'secret1' } });
  assert.equal(await enregistre(), true);
  // Mêmes valeurs (barre finale près) : le mot de passe reste.
  let r = await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: 'http://nc.local:8080/', nextcloud_utilisateur: 'bob' } });
  assert.equal(r.body.mdp_efface, undefined);
  assert.equal(await enregistre(), true);
  // Autre adresse sans nouveau mot de passe : effacé.
  r = await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: 'http://autre-serveur.example' } });
  assert.equal(r.body.mdp_efface, true);
  assert.equal(await enregistre(), false);
  // Annuler remet l'adresse ET le mot de passe ensemble.
  await call('POST', '/api/undo');
  const g = (await call('GET', '/api/reglages')).body;
  assert.equal(g.nextcloud_url, 'http://nc.local:8080');
  assert.equal(g.nextcloud_mdp_enregistre, true);
  // Autre utilisateur : effacé aussi ; avec un nouveau mot de passe : enregistré.
  assert.equal((await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_utilisateur: 'alice' } })).body.mdp_efface, true);
  await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: 'http://nc2.local', nextcloud_mdp: 'secret2' } });
  assert.equal(await enregistre(), true);
});

test('annuler / rétablir un réglage reprogramme la sauvegarde automatique', async () => {
  const heure = async () => {
    const p = (await call('GET', '/api/sauvegardes')).body.prochaine;
    return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(p));
  };
  await call('PUT', '/api/reglages', { sauvegarde: { sauvegarde_auto: true, nextcloud_actif: false, sauvegarde_frequence: 'jour', sauvegarde_heure: '04:30' } }, 'G');
  await call('PUT', '/api/reglages', { sauvegarde: { sauvegarde_heure: '05:15' } }, 'G');
  assert.equal(await heure(), '05:15');
  assert.equal((await call('POST', '/api/undo', undefined, 'G')).status, 200);
  assert.equal(await heure(), '04:30');
  assert.equal((await call('POST', '/api/redo', undefined, 'G')).status, 200);
  assert.equal(await heure(), '05:15');
});

test('alerte sauvegarde : vérifiée par destination, délai selon la fréquence', async () => {
  const ins = (dest, resultat, le = logic.nowParis()) => getDb().prepare(`INSERT INTO journal_sauvegardes
    (le, declenchement, destination, fichier, resultat, message) VALUES (?, 'automatique', ?, 'x', ?, ?)`)
    .run(le, dest, resultat, resultat === 'echec' ? 'disque plein' : null);
  const alerte = async () => (await state()).sauvegarde;
  await call('PUT', '/api/reglages', { sauvegarde: { sauvegarde_auto: true, local_actif: true, nextcloud_actif: true, sauvegarde_frequence: 'jour' } });

  // Échec local suivi d'un succès Nextcloud : l'échec reste visible.
  ins('local', 'echec'); ins('nextcloud', 'ok');
  let s = await alerte();
  assert.equal(s.alerte, true);
  assert.match(s.message, /locale : disque plein/);
  ins('local', 'ok');
  assert.equal((await alerte()).alerte, false);

  // Dernière réussite il y a 3 jours : alerte en quotidien, pas en hebdomadaire.
  const ilYa3j = logic.nowParis(new Date(Date.now() - 3 * 86400000));
  ins('local', 'ok', ilYa3j); ins('nextcloud', 'ok', ilYa3j);
  s = await alerte();
  assert.equal(s.alerte, true);
  assert.match(s.message, /48 h/);
  await call('PUT', '/api/reglages', { sauvegarde: { sauvegarde_frequence: 'semaine' } });
  assert.equal((await alerte()).alerte, false);
  // Il y a 9 jours : alerte aussi en hebdomadaire.
  const ilYa9j = logic.nowParis(new Date(Date.now() - 9 * 86400000));
  ins('local', 'ok', ilYa9j);
  assert.match((await alerte()).message, /8 jours/);

  ins('local', 'ok'); ins('nextcloud', 'ok');
  await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_actif: false, sauvegarde_frequence: 'jour' } });
});

test('restauration annulée si l\'état actuel ne peut pas être sauvegardé avant', async () => {
  const b = (await call('POST', '/api/sauvegardes/maintenant', {})).body;
  assert.equal(b.local, 'ok');
  await call('POST', '/api/items', { produit: 'Témoin', categorie_id: 1 });
  const avant = (await state()).stock.length;

  // Piège : un dossier porte le nom du manifeste que la sauvegarde suivante voudra écrire.
  const pieges = [];
  for (const decalage of [0, 60000]) {
    const st = logic.nowParis(new Date(Date.now() + decalage)).slice(0, 16).replace('T', '_').replace(':', '-');
    for (const suffixe of ['', '-2', '-3', '-4', '-5']) {
      const p = path.join(process.env.BACKUP_DIR, `congelo_${st}${suffixe}.json`);
      if (!fs.existsSync(p)) { fs.mkdirSync(p); pieges.push(p); }
    }
  }
  try {
    const r = await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: b.fichier });
    assert.equal(r.status, 500);
    assert.match(r.body.error, /restauration annulée/);
    assert.equal((await state()).stock.length, avant);
    assert.ok(!fs.existsSync(`${getDbPath()}.restore`));
  } finally {
    for (const p of pieges) fs.rmSync(p, { recursive: true, force: true });
  }
});

test('entretien : nettoie les journaux techniques, jamais les archives', async () => {
  const { entretien, entretienDu, getReglages } = await import('../src/service.js');
  const { entretienApresSauvegarde } = await import('../src/backup.js');
  const db = getDb();
  const vieux = '2024-01-01T10:00:00';
  // Une vraie sortie archivée, puis des lignes techniques anciennes ou abandonnées.
  const add = await call('POST', '/api/items', { produit: 'Entretien', categorie_id: 1 }, 'E');
  await call('POST', `/api/items/${add.body.id}/sortie`, { quantite: 'tout' }, 'E');
  const archivesAvant = db.prepare('SELECT COUNT(*) AS n FROM archives').get().n;
  const ins = db.prepare(`INSERT INTO journal (le, appareil, action, libelle, avant, apres, annule) VALUES (?, 'X', 'test', 't', '{}', '{}', ?)`);
  ins.run(vieux, 0); ins.run(logic.nowParis(), 2); ins.run(logic.nowParis(), 0);
  const insS = db.prepare(`INSERT INTO journal_sauvegardes (le, declenchement, destination, resultat) VALUES (?, 'test', 'local', 'ok')`);
  for (let i = 0; i < 120; i++) insS.run(vieux);
  insS.run(logic.nowParis());

  // Pas d'entretien si aucune sauvegarde n'a réussi.
  db.prepare(`DELETE FROM reglages WHERE cle = 'entretien_le'`).run();
  assert.equal(entretienApresSauvegarde({ local: 'disque plein', nextcloud: null }), null);
  assert.equal(entretienDu(), true);

  const res = entretienApresSauvegarde({ local: 'ok', nextcloud: null });
  assert.ok(res.journal >= 2, 'vieille action et action abandonnée supprimées');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM journal WHERE appareil = 'X'`).get().n, 1, 'action récente gardée');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM journal WHERE annule = 2`).get().n, 0);
  // Au moins les 100 dernières lignes de suivi sont gardées, même anciennes.
  // (les 100 dernières = la ligne récente + 99 anciennes ; les lignes récentes des autres tests restent aussi)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM journal_sauvegardes WHERE le = ?').get(vieux).n, 99);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM journal_sauvegardes').get().n >= 100);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archives').get().n, archivesAvant, 'archives intactes');
  assert.ok(getReglages().entretien_le);

  // Au plus une fois par semaine.
  assert.equal(entretienDu(), false);
  assert.equal(entretienApresSauvegarde({ local: 'ok' }), null);
  assert.equal(entretienDu(new Date(Date.now() + 8 * 86400000)), true);
  assert.ok(entretien());

  // L'annulation marche toujours après l'entretien.
  const add2 = await call('POST', '/api/items', { produit: 'Après entretien', categorie_id: 1 }, 'E');
  assert.equal((await call('POST', '/api/undo', {}, 'E')).status, 200);
  assert.ok(!(await state('E')).stock.some((i) => i.id === add2.body.id));

  // Les réglages affichent la taille et la date d'entretien.
  const s = (await call('GET', '/api/sauvegardes')).body;
  assert.ok(s.base.taille_octets > 0);
  assert.equal(s.base.archives, archivesAvant);
  assert.ok(s.base.entretien_le);
});

test('export CSV des archives : complet, sans limite de 5000 lignes', async () => {
  const db = getDb();
  const ins = db.prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, sorti_le, motif) VALUES ('Masse', 1, 1, '2025-01-01', '2025-06-01T12:00:00', 'consommé')`);
  db.transaction(() => { for (let i = 0; i < 5100; i++) ins.run(); })();
  const total = db.prepare(`SELECT COUNT(*) AS n FROM archives WHERE statut = 'sorti'`).get().n;
  const res = await app.inject({ method: 'GET', url: '/api/export/archives.csv', headers: H() });
  const lignes = res.body.trim().split('\n').length - 1; // moins l'en-tête
  assert.equal(lignes, total);
  // L'écran Historique reste limité (pas de liste géante).
  assert.equal((await call('GET', '/api/archives?limit=999999')).body.length, 5000);
  // … mais page par page, tout reste accessible : la dernière page contient la plus ancienne sortie.
  const derniere = (await call('GET', `/api/archives?limit=300&offset=${total - 1}`)).body;
  assert.equal(derniere.length, 1);
  assert.deepEqual((await call('GET', `/api/archives?limit=2&offset=1`)).body.map((a) => a.id),
    (await call('GET', '/api/archives?limit=3')).body.slice(1).map((a) => a.id));
});

test('historique : « Supprimer » retire la ligne sans remettre le produit, s\'annule, et rien n\'est effacé', async () => {
  const db = getDb();
  const add = await call('POST', '/api/items', { produit: 'Saisie fausse', categorie_id: 2 }, 'S');
  await call('POST', `/api/items/${add.body.id}/sortie`, { quantite: 'tout' }, 'S');
  const a = (await call('GET', '/api/archives?limit=5')).body.find((x) => x.produit === 'Saisie fausse');
  assert.ok(a);

  const r = await call('POST', `/api/archives/${a.id}/supprimer`, {}, 'S');
  assert.equal(r.status, 200);
  assert.ok(!(await call('GET', '/api/archives?limit=50')).body.some((x) => x.id === a.id), 'absente de l\'historique');
  assert.ok(!(await state('S')).stock.some((i) => i.produit === 'Saisie fausse'), 'pas remise au congélateur');
  assert.equal(db.prepare('SELECT statut FROM archives WHERE id = ?').get(a.id).statut, 'supprimé', 'jamais effacée en base');
  assert.ok(!(await call('GET', '/api/export/archives.csv')).body.includes('Saisie fausse'), 'absente de l\'export');
  // Supprimer deux fois : refusé.
  assert.equal((await call('POST', `/api/archives/${a.id}/supprimer`, {}, 'S')).status, 400);
  // Annuler la remet dans l'historique.
  assert.equal((await call('POST', '/api/undo', {}, 'S')).status, 200);
  assert.equal(db.prepare('SELECT statut FROM archives WHERE id = ?').get(a.id).statut, 'sorti');
  // Une ligne supprimée ne peut plus être « remise » au congélateur.
  await call('POST', `/api/archives/${a.id}/supprimer`, {}, 'S');
  assert.equal((await call('POST', `/api/archives/${a.id}/restaurer`, {}, 'S')).status, 400);
});

test('remise à zéro : confirmation obligatoire, sauvegarde avant, réglages gardés', async () => {
  const db = getDb();
  await call('PUT', '/api/reglages', { seuil_alerte_jours: 21 }, 'R');
  await call('POST', '/api/items', { produit: 'Avant RAZ', categorie_id: 1 }, 'R');
  const produitsAvant = db.prepare('SELECT COUNT(*) AS n FROM congelateur').get().n;
  const archivesAvant = db.prepare('SELECT COUNT(*) AS n FROM archives').get().n;
  assert.ok(produitsAvant > 0 && archivesAvant > 0);

  // Sans confirmation : rien n'est effacé.
  assert.equal((await call('POST', '/api/raz', {})).status, 400);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM congelateur').get().n, produitsAvant);

  // Sauvegarde impossible : rien n'est effacé.
  const pieges = [];
  for (const decalage of [0, 60000]) {
    const st = logic.nowParis(new Date(Date.now() + decalage)).slice(0, 16).replace('T', '_').replace(':', '-');
    for (const suffixe of ['', '-2', '-3', '-4', '-5']) {
      const p = path.join(process.env.BACKUP_DIR, `congelo_${st}${suffixe}.json`);
      if (!fs.existsSync(p)) { fs.mkdirSync(p); pieges.push(p); }
    }
  }
  try {
    const r = await call('POST', '/api/raz', { confirmation: 'RAZ' });
    assert.equal(r.status, 500);
    assert.match(r.body.error, /rien n'a été effacé/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archives').get().n, archivesAvant);
  } finally {
    for (const p of pieges) fs.rmSync(p, { recursive: true, force: true });
  }

  // Avec confirmation et sauvegarde : tout est vidé, sauf réglages et catégories.
  const r = await call('POST', '/api/raz', { confirmation: 'RAZ' });
  assert.equal(r.status, 200);
  assert.equal(r.body.archives, archivesAvant);
  assert.ok(fs.existsSync(path.join(process.env.BACKUP_DIR, r.body.sauvegarde)), 'sauvegarde faite avant');
  for (const t of ['congelateur', 'archives', 'journal', 'inventaires']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM categories').get().n, 8);
  assert.equal((await state('R')).reglages.seuil_alerte_jours, 21);
  assert.equal((await state('R')).undo.canUndo, false);

  // La sauvegarde d'avant se restaure : on retrouve tout.
  const back = await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: r.body.sauvegarde });
  assert.equal(back.status, 200);
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM archives').get().n, archivesAvant);
});

test('poids par paquet : facultatif, une ligne par poids, suit la sortie et le retour', async () => {
  const db = getDb();
  assert.ok(db.pragma('user_version', { simple: true }) >= 2, 'migration 002 appliquée');
  const nom = 'Viande hachée test';
  const a = await call('POST', '/api/items', { produit: nom, categorie_id: 3, poids_g: 500 }, 'P');
  const b = await call('POST', '/api/items', { produit: nom, categorie_id: 3, poids_g: 200, quantite: 2 }, 'P');
  const c = await call('POST', '/api/items', { produit: nom, categorie_id: 3, poids_g: 500 }, 'P');
  const d = await call('POST', '/api/items', { produit: nom, categorie_id: 3 }, 'P');
  assert.notEqual(a.body.id, b.body.id, '500 g et 200 g : deux lignes');
  assert.equal(a.body.id, c.body.id, '500 g deux fois : même ligne');
  assert.notEqual(a.body.id, d.body.id, 'sans poids : autre ligne');
  const lignes = (await state('P')).stock.filter((i) => i.produit === nom);
  assert.deepEqual(lignes.map((i) => [i.poids_g, i.quantite]).sort(), [[200, 2], [500, 2], [null, 1]].sort());

  // Poids invalide refusé.
  assert.equal((await call('POST', '/api/items', { produit: nom, categorie_id: 3, poids_g: 0 }, 'P')).status, 400);
  assert.equal((await call('POST', '/api/items', { produit: nom, categorie_id: 3, poids_g: 'abc' }, 'P')).status, 400);

  // La sortie garde le poids dans l'historique, « Remettre » le rend.
  await call('POST', `/api/items/${b.body.id}/sortie`, {}, 'P');
  const arch = (await call('GET', '/api/archives?limit=5')).body.find((x) => x.produit === nom);
  assert.equal(arch.poids_g, 200);
  await call('POST', `/api/archives/${arch.id}/restaurer`, {}, 'P');
  assert.equal((await state('P')).stock.find((i) => i.id === b.body.id).quantite, 2);

  // Correction du poids, puis effacement (inconnu).
  await call('PATCH', `/api/items/${d.body.id}`, { poids_g: 750 }, 'P');
  assert.equal(db.prepare('SELECT poids_g FROM congelateur WHERE id = ?').get(d.body.id).poids_g, 750);
  await call('PATCH', `/api/items/${d.body.id}`, { poids_g: null }, 'P');
  assert.equal(db.prepare('SELECT poids_g FROM congelateur WHERE id = ?').get(d.body.id).poids_g, null);

  // Statistiques en grammes.
  await call('POST', `/api/items/${a.body.id}/sortie`, { quantite: 'tout', motif: 'jeté' }, 'P');
  const kpi = db.prepare(`SELECT SUM(jetes_g) AS g FROM kpi_sorties_par_mois`).get().g;
  assert.ok(kpi >= 1000);

  // Une action journalisée avant la migration (sans la colonne poids_g) reste annulable.
  const add = await call('POST', '/api/items', { produit: 'Ancien format', categorie_id: 1 }, 'Q');
  const j = db.prepare(`SELECT id, apres FROM journal WHERE appareil = 'Q' ORDER BY id DESC LIMIT 1`).get();
  const apres = JSON.parse(j.apres);
  for (const row of Object.values(apres.congelateur)) delete row.poids_g;
  db.prepare('UPDATE journal SET apres = ? WHERE id = ?').run(JSON.stringify(apres), j.id);
  assert.equal((await call('POST', '/api/undo', {}, 'Q')).status, 200);
  assert.ok(!(await state('Q')).stock.some((i) => i.id === add.body.id));
});

test('produits proposés : les frites sont dans les légumes', async () => {
  assert.ok((await state()).habituels[1].includes('Frites'));
});

test('catégories Desserts, Pains et pâtes, Beurre et fromage : glaces, pain et gruyère râpé ont leur place', async () => {
  const s = await state();
  const noms = s.categories.map((c) => c.nom);
  assert.deepEqual(noms.slice(4), ['Desserts', 'Pains et pâtes', 'Beurre et fromage', 'À classer']);
  assert.ok(s.habituels[5].includes('Glace'));
  assert.ok(s.habituels[7].includes('Pain'));
  assert.ok(s.habituels[8].includes('Gruyère râpé'));
  assert.ok(!s.habituels_tous.some((h) => h.categorie_id === 6));
  const r = await call('POST', '/api/items', { produit: 'Glace vanille', categorie_id: 5 });
  assert.equal(r.status, 200);
  const item = (await state()).stock.find((i) => i.id === r.body.id);
  assert.equal(item.date_limite, logic.dateLimite(logic.todayParis(), 6));
});

test('plusieurs congélateurs : Cuisine, Garage, Cellier ; ajout, déplacement, sortie, retour', async () => {
  const s = await state('F');
  assert.deepEqual(s.congelateurs.map((f) => f.nom), ['Cuisine', 'Garage', 'Cellier']);
  const [cuisine, garage, cellier] = s.congelateurs.map((f) => f.id);

  // Sans congélateur précisé : le premier. Le même produit dans deux congélateurs = deux lignes.
  const a = await call('POST', '/api/items', { produit: 'Glace lieu', categorie_id: 5 }, 'F');
  const b = await call('POST', '/api/items', { produit: 'Glace lieu', categorie_id: 5, congelateur_id: garage }, 'F');
  assert.notEqual(a.body.id, b.body.id);
  const stockF = (await state('F')).stock;
  assert.equal(stockF.find((i) => i.id === a.body.id).congelateur_id, cuisine);
  assert.equal(stockF.find((i) => i.id === b.body.id).congelateur_id, garage);
  assert.equal((await call('POST', '/api/items', { produit: 'X', categorie_id: 5, congelateur_id: 999 }, 'F')).status, 400);

  // Déplacer : annulable.
  const m = await call('PATCH', `/api/items/${a.body.id}`, { congelateur_id: cellier }, 'F');
  assert.equal(m.status, 200);
  assert.equal((await state('F')).undo.undoLabel, 'Glace lieu → Cellier');
  await call('POST', '/api/undo', undefined, 'F');
  assert.equal((await state('F')).stock.find((i) => i.id === a.body.id).congelateur_id, cuisine);
  await call('POST', '/api/redo', undefined, 'F');

  // La sortie garde le congélateur ; « Remettre » y retourne.
  await call('POST', `/api/items/${b.body.id}/sortie`, { quantite: 'tout' }, 'F');
  const arch = (await call('GET', `/api/archives?congelateur_id=${garage}`)).body.find((x) => x.produit === 'Glace lieu');
  assert.equal(arch.congelateur, 'Garage');
  const back = await call('POST', `/api/archives/${arch.id}/restaurer`, undefined, 'F');
  assert.equal((await state('F')).stock.find((i) => i.id === back.body.id).congelateur_id, garage);

  // Export CSV : colonne Congélateur.
  const csvStock = (await call('GET', '/api/export/stock.csv')).body;
  assert.match(csvStock, /^﻿Congélateur;Catégorie;Produit/);
  assert.match(csvStock, /Cellier;Desserts;Glace lieu;/);
});

test('mes congélateurs : créer, renommer, retirer (seulement vide), annuler', async () => {
  const c = await call('POST', '/api/congelateurs', { nom: '  coffre ' }, 'G');
  assert.equal(c.status, 200);
  let s = await state('G');
  assert.equal(s.congelateurs.at(-1).nom, 'Coffre');
  assert.equal((await call('POST', '/api/congelateurs', { nom: 'COFFRE' }, 'G')).status, 400, 'nom en double refusé');
  assert.equal((await call('PATCH', `/api/congelateurs/${c.body.id}`, { nom: 'Garage' }, 'G')).status, 400, 'nom déjà pris');
  assert.equal((await call('PATCH', `/api/congelateurs/${c.body.id}`, { nom: 'Coffre sous-sol' }, 'G')).status, 200);

  // Pas vide : on ne peut pas le retirer.
  const it = await call('POST', '/api/items', { produit: 'Pain coffre', categorie_id: 6, congelateur_id: c.body.id }, 'G');
  const refus = await call('POST', `/api/congelateurs/${c.body.id}/retirer`, undefined, 'G');
  assert.equal(refus.status, 400);
  assert.match(refus.body.error, /contient encore 1 produit/);

  // Annuler sa création alors qu'il contient un produit : refusé (le produit ne serait plus nulle part).
  await call('POST', `/api/items/${it.body.id}/sortie`, { quantite: 'tout' }, 'H'); // autre appareil
  const r = await call('POST', `/api/congelateurs/${c.body.id}/retirer`, undefined, 'G');
  assert.equal(r.status, 200);
  s = await state('G');
  assert.ok(!s.congelateurs.some((f) => f.id === c.body.id), 'retiré : plus proposé');
  const arch = (await call('GET', '/api/archives')).body.find((x) => x.produit === 'Pain coffre');
  assert.equal(arch.congelateur, 'Coffre sous-sol', "l'historique garde son nom");
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM congelateurs WHERE id = ?').get(c.body.id).n, 1, 'jamais effacé');

  // « Remettre » une sortie d'un congélateur retiré : elle va dans le premier congélateur.
  const back = await call('POST', `/api/archives/${arch.id}/restaurer`, undefined, 'H');
  assert.equal((await state('H')).stock.find((i) => i.id === back.body.id).congelateur_id, s.congelateurs[0].id);

  // Annuler le retrait : il revient.
  await call('POST', '/api/undo', undefined, 'G');
  assert.ok((await state('G')).congelateurs.some((f) => f.id === c.body.id));
  // Recréer un retiré du même nom le fait revenir.
  await call('POST', `/api/congelateurs/${c.body.id}/retirer`, undefined, 'G');
  const again = await call('POST', '/api/congelateurs', { nom: 'coffre sous-sol' }, 'G');
  assert.equal(again.body.id, c.body.id);

  // Annuler la création d'un congélateur qui contient un produit : refusé.
  const d = await call('POST', '/api/congelateurs', { nom: 'Bac' }, 'K');
  await call('POST', '/api/items', { produit: 'Herbes bac', categorie_id: 6, congelateur_id: d.body.id }, 'L');
  await call('POST', '/api/undo', undefined, 'K'); // ce n'est pas la dernière action de K… si : la création
  assert.ok((await state('K')).congelateurs.some((f) => f.id === d.body.id), 'le congélateur avec un produit reste');
});

test('migration 004 : une base existante garde tout, rangé dans Cuisine', async () => {
  const { default: Database } = await import('better-sqlite3');
  const dir = path.join(tmp, 'mig');
  fs.mkdirSync(dir, { recursive: true });
  const old = new Database(path.join(dir, 'v3.db'));
  const migDir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..', 'migrations');
  for (const f of ['001_init.sql', '002_poids.sql', '003_desserts_divers.sql']) old.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
  old.pragma('user_version = 3');
  old.prepare(`INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, ajoute_le) VALUES ('Soupe', 2, 2, '2026-11-01', '2026-11-01')`).run();
  old.prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, sorti_le) VALUES ('Pizza', 2, 1, '2026-10-01', '2026-11-02')`).run();
  migrate(old);
  assert.equal(old.pragma('user_version', { simple: true }), 9, 'migrations 004 à 009 appliquées');
  assert.equal(old.prepare('SELECT congelateur_id FROM congelateur').get().congelateur_id, 1);
  assert.equal(old.prepare('SELECT congelateur_id FROM archives').get().congelateur_id, 1);
  assert.equal(old.prepare('SELECT congelateur FROM vue_congelateur').get().congelateur, 'Cuisine');
  assert.equal(old.prepare('SELECT congelateur FROM vue_archives').get().congelateur, 'Cuisine');
  old.close();
});

test('sortir une partie : 200 g d\'un sachet de 500 g, il en reste 300 g', async () => {
  // Un seul sachet : il est entamé sur place.
  const a = await call('POST', '/api/items', { produit: 'Frites partie', categorie_id: 1, poids_g: 500 }, 'Q');
  const r = await call('POST', `/api/items/${a.body.id}/sortie`, { grammes: 200 }, 'Q');
  assert.equal(r.status, 200);
  assert.equal(r.body.reste_g, 300);
  let it = (await state('Q')).stock.find((i) => i.id === a.body.id);
  assert.equal(it.poids_g, 300);
  assert.equal(it.quantite, 1);
  const arch = (await call('GET', '/api/archives')).body.find((x) => x.produit === 'Frites partie');
  assert.equal(arch.poids_g, 200);
  assert.equal(arch.quantite, 1);
  assert.equal((await state('Q')).undo.undoLabel, 'Sorti 200 g Frites partie');
  await call('POST', '/api/undo', undefined, 'Q');
  assert.equal((await state('Q')).stock.find((i) => i.id === a.body.id).poids_g, 500, 'annuler : le sachet redevient entier');

  // Trois sachets : deux restent entiers, un sachet entamé passe sur sa ligne, même date et même congélateur.
  const b = await call('POST', '/api/items', { produit: 'Steak partie', categorie_id: 3, poids_g: 500, quantite: 3, congelateur_id: 2 }, 'Q');
  const r2 = await call('POST', `/api/items/${b.body.id}/sortie`, { grammes: 150 }, 'Q');
  const stock = (await state('Q')).stock.filter((i) => i.produit === 'Steak partie');
  assert.deepEqual(stock.map((i) => [i.quantite, i.poids_g]).sort(), [[1, 350], [2, 500]]);
  const entame = stock.find((i) => i.id === r2.body.id);
  assert.equal(entame.congelateur_id, 2);
  assert.equal(entame.congele_le, stock.find((i) => i.id === b.body.id).congele_le);
  await call('POST', '/api/undo', undefined, 'Q');
  assert.deepEqual((await state('Q')).stock.filter((i) => i.produit === 'Steak partie').map((i) => [i.quantite, i.poids_g]), [[3, 500]]);

  // Refus : poids inconnu, plus que le paquet, valeur invalide.
  const c = await call('POST', '/api/items', { produit: 'Sans poids partie', categorie_id: 1 }, 'Q');
  assert.equal((await call('POST', `/api/items/${c.body.id}/sortie`, { grammes: 100 }, 'Q')).status, 400);
  assert.equal((await call('POST', `/api/items/${b.body.id}/sortie`, { grammes: 500 }, 'Q')).status, 400);
  assert.equal((await call('POST', `/api/items/${b.body.id}/sortie`, { grammes: 'abc' }, 'Q')).status, 400);
});

test('durées conseillées par produit : appliquées seules, dans la bonne catégorie, sources citées', async () => {
  // Logique partagée
  assert.equal(logic.dureeProduit('Steak haché', 3).mois, 3);
  assert.equal(logic.dureeProduit('Steaks hachés', 3).mois, 3, 'pluriel reconnu');
  assert.equal(logic.dureeProduit('Poulet entier', 3).mois, 12, 'le nom le plus précis gagne');
  assert.equal(logic.dureeProduit('Poulet', 3).mois, 9);
  assert.equal(logic.dureeProduit('Saumon', 4).mois, 2);
  assert.equal(logic.dureeProduit('Saumon', 2), null, 'un saumon cuisiné (Plats préparés) garde la durée des plats');
  assert.equal(logic.dureeProduit('Pain', 7).mois, 1);
  assert.equal(logic.dureeProduit('Beurre', 8).mois, 3);
  assert.equal(logic.dureeProduit('Pains au chocolat', 7), null, "une viennoiserie n'est pas du pain");
  assert.equal(logic.dureeProduit('Frites', 1), null, 'inconnu : durée de la catégorie');
  for (const [, mois, cats, src] of logic.DUREES_PRODUITS) {
    if (mois === null) continue;
    assert.ok(logic.SOURCES_DUREES[src]?.url.startsWith('https://'), `source citée pour ${mois} mois`);
    assert.ok(cats.length && cats.every((c) => c >= 1 && c <= 8 && c !== logic.CATEGORIE_A_CLASSER));
  }

  // API : la date limite suit la durée du produit, sans rien saisir.
  const today = logic.todayParis();
  const a = await call('POST', '/api/items', { produit: 'Steak haché', categorie_id: 3 }, 'D');
  const b = await call('POST', '/api/items', { produit: 'Frites durée', categorie_id: 1 }, 'D');
  const s = await state('D');
  const steak = s.stock.find((i) => i.id === a.body.id);
  assert.equal(steak.duree_mois, 3);
  assert.equal(steak.duree_source, 'foodsafety');
  assert.equal(steak.date_limite, logic.dateLimite(today, 3));
  const frites = s.stock.find((i) => i.id === b.body.id);
  assert.equal(frites.duree_mois, s.categories.find((c) => c.id === 1).duree_mois);
  assert.equal(frites.duree_source, null);
});

test('Nextcloud : l\'adresse collée depuis le navigateur est raccourcie', async () => {
  const a = logic.adresseNextcloud;
  for (const fin of ['', '/', '/login', '/index.php/login?redirect_url=x', '/apps/files/files?dir=/', '/index.php/apps/dashboard/', '/settings/user/security', '/remote.php/dav/files/yann']) assert.equal(a(` http://192.168.0.59:8080${fin} `), 'http://192.168.0.59:8080', fin);
  assert.equal(a('https://maison.example/nextcloud/apps/files/'), 'https://maison.example/nextcloud', 'installé dans un sous-dossier');
  assert.equal(a('https://apps.example/'), 'https://apps.example');
  assert.equal(a(''), '');
  await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: 'http://nc.local:8080/index.php/apps/files' } });
  assert.equal((await call('GET', '/api/reglages')).body.nextcloud_url, 'http://nc.local:8080');
  assert.equal((await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_url: '192.168.0.59' } })).status, 400);
});

test('voyants des sauvegardes : vert si Nextcloud répond, rouge avec explication sinon (double authentification)', async () => {
  const http = await import('node:http');
  let mdpAccepte = 'mdp-application';
  const nc = http.createServer((req, res) => {
    const [, b64 = ''] = String(req.headers.authorization ?? '').split(' ');
    const [, mdp] = Buffer.from(b64, 'base64').toString().split(':');
    if (mdp !== mdpAccepte) { res.writeHead(401); return res.end(); }
    if (req.method === 'PROPFIND') { res.writeHead(207, { 'Content-Type': 'application/xml' }); return res.end('<d:multistatus xmlns:d="DAV:"></d:multistatus>'); }
    res.writeHead(req.method === 'MKCOL' ? 201 : 200); res.end();
  });
  await new Promise((ok) => nc.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${nc.address().port}`;
  try {
    await call('PUT', '/api/reglages', { sauvegarde: { local_actif: true, nextcloud_actif: true, nextcloud_url: url, nextcloud_utilisateur: 'yann', nextcloud_mdp: 'mdp-application' } });
    let v = (await call('GET', '/api/sauvegardes')).body.voyants;
    assert.equal(v.nextcloud.etat, 'ok', 'connexion vérifiée en direct : vert');
    assert.ok(['ok', 'attente', 'echec'].includes(v.local.etat));

    // Mot de passe principal refusé (double authentification) : rouge, et on dit quoi faire.
    mdpAccepte = 'autre';
    v = (await call('GET', '/api/sauvegardes')).body.voyants;
    assert.equal(v.nextcloud.etat, 'echec');
    assert.match(v.nextcloud.message, /401/);
    assert.match(v.nextcloud.message, /double authentification/);
    assert.match(v.nextcloud.message, /mot de passe d'application/);
    const t = await call('POST', '/api/sauvegardes/tester-nextcloud');
    assert.ok(t.status >= 400);
    assert.match(JSON.stringify(t.body), /double authentification/);
    assert.doesNotMatch(JSON.stringify(v) + JSON.stringify(t.body), /mdp-application/, 'le mot de passe ne sort jamais');

    // Nextcloud éteint : rouge, « injoignable ».
    mdpAccepte = 'mdp-application';
    await new Promise((ok) => nc.close(ok));
    v = (await call('GET', '/api/sauvegardes')).body.voyants;
    assert.equal(v.nextcloud.etat, 'echec');
    assert.match(v.nextcloud.message, /injoignable|ne répond pas/);

    // Désactivé : ni vert ni rouge.
    await call('PUT', '/api/reglages', { sauvegarde: { nextcloud_actif: false } });
    assert.equal((await call('GET', '/api/sauvegardes')).body.voyants.nextcloud.etat, 'inactif');
  } finally {
    nc.close();
  }
});

test('copie sur l\'ordinateur : télécharger, importer (vérifiée), puis restaurer ; toutes les sauvegardes se restaurent', async () => {
  const zlib = await import('node:zlib');
  const nom = (n) => ({ produit: n, categorie_id: 1 });
  await call('POST', '/api/items', nom('Copie ordinateur'));

  // 1. Télécharger : une copie fraîche, compressée, qui est bien une base SQLite.
  const dl = await app.inject({ method: 'GET', url: '/api/sauvegardes/copie', headers: H() });
  assert.equal(dl.statusCode, 200);
  assert.match(dl.headers['content-disposition'], /attachment; filename="congelo_[\w-]+\.db\.gz"/);
  const gz = dl.rawPayload;
  assert.equal(zlib.gunzipSync(gz).subarray(0, 15).toString(), 'SQLite format 3');
  const avant = (await call('GET', '/api/sauvegardes')).body;
  assert.equal(avant.journal[0].declenchement, 'telechargement');
  assert.equal(avant.journal[0].destination, 'ordinateur');

  // 2. Le stock change, puis on importe la copie : rangée dans la liste, rien n'est remplacé.
  await call('POST', '/api/items', nom('Après la copie'));
  const nbAvantImport = (await state()).stock.length;
  const importer = (payload, fichier) => app.inject({ method: 'POST', url: '/api/sauvegardes/importer', payload,
    headers: { ...H(), 'content-type': 'application/octet-stream', 'x-nom-fichier': encodeURIComponent(fichier) } });
  const imp = await importer(gz, 'ma copie.db.gz');
  assert.equal(imp.statusCode, 200, imp.body);
  const fichierImporte = imp.json().fichier;
  assert.match(fichierImporte, /^congelo_[\w-]+-import\.db\.gz$/);
  assert.equal((await state()).stock.length, nbAvantImport, "l'import ne remplace rien");
  const liste = (await call('GET', '/api/sauvegardes')).body;
  const importee = liste.local.find((x) => x.fichier === fichierImporte);
  assert.equal(importee.meta.importe, true);
  assert.equal(importee.meta.nom_origine, 'ma copie.db.gz');

  // Une base brute (.db) est aussi acceptée ; un fichier quelconque ou abîmé est refusé, et noté au journal.
  assert.equal((await importer(zlib.gunzipSync(gz), 'congelo.db')).statusCode, 200);
  const refus = await importer(Buffer.from('ceci nest pas une sauvegarde'), 'photo.jpg');
  assert.equal(refus.statusCode, 400);
  assert.match(refus.json().error, /pas une sauvegarde Congélo/);
  const abime = Buffer.from(gz); abime[abime.length - 20] ^= 0xff;
  assert.equal((await importer(abime, 'abime.db.gz')).statusCode, 400);
  const j = (await call('GET', '/api/sauvegardes')).body.journal;
  assert.equal(j[0].declenchement, 'import');
  assert.equal(j[0].resultat, 'echec');

  // 3. Restaurer la copie importée : on retrouve l'état du téléchargement.
  const r = await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: fichierImporte });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const noms = (await state()).stock.map((i) => i.produit);
  assert.ok(noms.includes('Copie ordinateur'));
  assert.ok(!noms.includes('Après la copie'));

  // 4. Copie faite par update.sh avant une mise à jour : listée et restaurable.
  await call('POST', '/api/items', nom('Avant mise à jour'));
  const majFichier = 'avant-maj_congelo.db.2026-12-01_10-30-00';
  await getDb().backup(path.join(process.env.BACKUP_DIR, majFichier));
  await call('POST', '/api/items', nom('Après mise à jour'));
  const maj = (await call('GET', '/api/sauvegardes')).body.maj;
  assert.equal(maj[0].fichier, majFichier);
  assert.equal(maj[0].le, '2026-12-01T10:30');
  const rm = await call('POST', '/api/sauvegardes/restaurer', { source: 'maj', fichier: majFichier });
  assert.equal(rm.status, 200, JSON.stringify(rm.body));
  assert.match(rm.body.message, /01\/12\/2026 à 10:30 \(avant mise à jour\)/);
  const noms2 = (await state()).stock.map((i) => i.produit);
  assert.ok(noms2.includes('Avant mise à jour'));
  assert.ok(!noms2.includes('Après mise à jour'));
  assert.equal((await call('POST', '/api/sauvegardes/restaurer', { source: 'maj', fichier: '../congelo.db' })).status, 400, 'pas de chemin arbitraire');

  // 5. Aucune limite : chaque sauvegarde listée a un nom accepté par la restauration.
  const tout = (await call('GET', '/api/sauvegardes')).body;
  assert.ok(tout.local.length >= 3);
  for (const x of tout.local) assert.match(x.fichier, /^congelo_[\w-]+\.db\.gz$/);
  // Les copies importées ne sont pas effacées par la rotation automatique, même très anciennes.
  const fs2 = await import('node:fs');
  const vieux = 'congelo_2020-01-01_08-00-import.db.gz';
  fs2.renameSync(path.join(process.env.BACKUP_DIR, fichierImporte), path.join(process.env.BACKUP_DIR, vieux));
  fs2.renameSync(path.join(process.env.BACKUP_DIR, fichierImporte.replace('.db.gz', '.json')), path.join(process.env.BACKUP_DIR, vieux.replace('.db.gz', '.json')));
  await call('PUT', '/api/reglages', { sauvegarde: { local_actif: true, local_conservation: 3 } });
  for (let k = 0; k < 4; k++) await call('POST', '/api/sauvegardes/maintenant', {});
  const apres = (await call('GET', '/api/sauvegardes')).body.local;
  assert.ok(apres.some((x) => x.fichier === vieux), 'copie importée gardée');
  assert.equal(apres.filter((x) => !x.fichier.includes('-import')).length, 3, 'rotation appliquée aux autres');
});

test('liste de courses : ajouter, cocher (caddie), retirer, annuler ; rien n\'est effacé', async () => {
  const L = async () => (await call('GET', '/api/courses', undefined, 'C')).body;
  const a = await call('POST', '/api/courses', { produit: 'lait', categorie_id: null }, 'C');
  assert.equal(a.status, 200);
  const b = await call('POST', '/api/courses', { produit: 'Steak haché', categorie_id: 3, quantite: 2 }, 'C');
  let l = await L();
  assert.deepEqual(l.liste.map((c) => c.produit).sort(), ['Lait', 'Steak haché']);
  // Ajout manuel du même produit : même ligne, quantité ajoutée.
  await call('POST', '/api/courses', { produit: 'steak haché', categorie_id: 3 }, 'C');
  l = await L();
  assert.equal(l.liste.find((c) => c.id === b.body.id).quantite, 3);
  assert.equal(l.liste.length, 2);
  // Proposition automatique d'un produit déjà présent : rien ne change.
  const dup = await call('POST', '/api/courses', { produit: 'Steak haché', categorie_id: 3, origine: 'dernier' }, 'C');
  assert.equal(dup.body.deja, true);
  assert.equal((await L()).liste.find((c) => c.id === b.body.id).quantite, 3);

  // Dans le caddie, deux fois de suite (renvoi après coupure) : idempotent.
  await call('PATCH', `/api/courses/${a.body.id}`, { caddie: true }, 'C');
  assert.equal((await call('PATCH', `/api/courses/${a.body.id}`, { caddie: true }, 'C')).body.inchange, true);
  l = await L();
  assert.equal(l.caddie, 1);
  assert.equal(l.liste.at(-1).produit, 'Lait', 'le caddie passe en bas');
  // Annuler : retour « à acheter ».
  await call('POST', '/api/undo', {}, 'C');
  assert.equal((await L()).caddie, 0);

  // Retirer : disparaît de la liste, la ligne reste en base.
  await call('POST', `/api/courses/${a.body.id}/retirer`, {}, 'C');
  assert.equal((await L()).liste.length, 1);
  assert.equal(getDb().prepare('SELECT etat FROM courses WHERE id = ?').get(a.body.id).etat, 'retire');
  assert.equal((await call('PATCH', `/api/courses/${a.body.id}`, { caddie: true }, 'C')).status, 404);
  await call('POST', '/api/undo', {}, 'C');
  assert.equal((await L()).liste.length, 2);
  assert.equal((await call('PATCH', `/api/courses/${b.body.id}`, { quantite: 0 }, 'C')).status, 400);
  assert.equal((await call('POST', '/api/courses', { produit: '  ' }, 'C')).status, 400);
  for (const c of (await L()).liste) await call('POST', `/api/courses/${c.id}/retirer`, {}, 'C');
});

test('courses : annuler un ajout ne l\'efface pas, et ne défait jamais la coche d\'un autre téléphone', async () => {
  const ligne = (id) => getDb().prepare('SELECT * FROM courses WHERE id = ?').get(id);
  const a = (await call('POST', '/api/courses', { produit: 'Beurre doux' }, 'U')).body;
  // Un autre téléphone le met dans le caddie : l'annulation du premier est refusée, la coche reste.
  await call('PATCH', `/api/courses/${a.id}`, { caddie: true }, 'V');
  const refus = await call('POST', '/api/undo', {}, 'U');
  assert.equal(refus.status, 409);
  assert.match(refus.body.error, /autre appareil/);
  assert.equal(ligne(a.id).etat, 'caddie');
  // Après « Terminer les courses » ailleurs, l'achat (base du Bilan) ne peut pas non plus disparaître.
  await call('POST', '/api/courses/terminer', { ranger: [] }, 'V');
  assert.equal((await call('POST', '/api/undo', {}, 'U')).status, 409);
  assert.equal(ligne(a.id).etat, 'achete');

  // Sans conflit, annuler l'ajout retire l'article : la ligne reste en base (rien n'est effacé).
  const b = (await call('POST', '/api/courses', { produit: 'Crème fraîche' }, 'W')).body;
  assert.equal((await call('POST', '/api/undo', {}, 'W')).status, 200);
  assert.equal(ligne(b.id).etat, 'retire');
  assert.ok(!(await call('GET', '/api/courses', undefined, 'W')).body.liste.some((c) => c.id === b.id));
  // Rétablir le remet sur la liste.
  assert.equal((await call('POST', '/api/redo', {}, 'W')).status, 200);
  assert.equal(ligne(b.id).etat, 'a_acheter');
  await call('POST', `/api/courses/${b.id}/retirer`, {}, 'W');
});

test('vérification à plusieurs : chaque produit compte une fois, « Annuler » ne retire que sa propre part', async () => {
  const inv = () => getDb().prepare('SELECT * FROM inventaires WHERE fin IS NULL ORDER BY id DESC LIMIT 1').get();
  const p1 = (await call('POST', '/api/items', { produit: 'Verif un', categorie_id: 2 }, 'I1')).body.id;
  const p2 = (await call('POST', '/api/items', { produit: 'Verif deux', categorie_id: 2, quantite: 3 }, 'I1')).body.id;
  if (!inv()) await call('POST', '/api/inventaire/demarrer', {}, 'I1');
  const depart = inv().verifies;
  const corrDepart = inv().corriges;
  await call('POST', '/api/inventaire/verifier', { item_id: p1, action: 'present' }, 'I1');
  await call('POST', '/api/inventaire/verifier', { item_id: p2, action: 'present' }, 'I2');
  // Double touche, ou l'autre téléphone sur le même produit : compté une seule fois.
  assert.equal((await call('POST', '/api/inventaire/verifier', { item_id: p1, action: 'present' }, 'I2')).body.deja, true);
  await call('POST', '/api/inventaire/verifier', { item_id: p2, action: 'quantite', quantite: 2 }, 'I2');
  assert.equal(inv().verifies, depart + 2);
  assert.equal(inv().corriges, corrDepart, 'déjà vérifié : la correction ne le compte pas une 2e fois');
  // Le premier téléphone annule : seul son comptage est retiré, celui de l'autre reste.
  assert.equal((await call('POST', '/api/undo', {}, 'I1')).status, 200);
  assert.equal(inv().verifies, depart + 1);
  assert.equal(getDb().prepare('SELECT verifie_le FROM congelateur WHERE id = ?').get(p2).verifie_le !== null, true);
  assert.equal((await call('POST', '/api/redo', {}, 'I1')).status, 200);
  assert.equal(inv().verifies, depart + 2);
  // Corrigé d'abord, puis encore corrigé : un seul produit vérifié, un seul corrigé.
  const p3 = (await call('POST', '/api/items', { produit: 'Verif trois', categorie_id: 2, quantite: 4 }, 'I1')).body.id;
  await call('POST', '/api/inventaire/verifier', { item_id: p3, action: 'quantite', quantite: 3 }, 'I1');
  await call('POST', '/api/inventaire/verifier', { item_id: p3, action: 'quantite', quantite: 2 }, 'I2');
  assert.equal(inv().verifies, depart + 3);
  assert.equal(inv().corriges, corrDepart + 1);
  await call('POST', '/api/inventaire/terminer', {}, 'I1');
  for (const id of [p1, p2, p3]) await call('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, 'I1');
});

test('vérification : « Rétablir » un début ne peut pas ouvrir une 2e vérification', async () => {
  const ouvertes = () => getDb().prepare('SELECT COUNT(*) AS n FROM inventaires WHERE fin IS NULL').get().n;
  if (ouvertes()) await call('POST', '/api/inventaire/terminer', {}, 'S1');
  await call('POST', '/api/inventaire/demarrer', {}, 'S1');
  assert.equal((await call('POST', '/api/undo', {}, 'S1')).status, 200);
  assert.equal(ouvertes(), 0);
  await call('POST', '/api/inventaire/demarrer', {}, 'S2');
  const r = await call('POST', '/api/redo', {}, 'S1');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /déjà en cours/);
  assert.equal(ouvertes(), 1);
  await call('POST', '/api/inventaire/terminer', {}, 'S2');
});

test('courses : « Yaourt » sans catégorie puis du congélateur = une ligne, avec la catégorie du congélateur', async () => {
  const a = (await call('POST', '/api/courses', { produit: 'Yaourt', categorie_id: null }, 'K')).body;
  const b = (await call('POST', '/api/courses', { produit: 'yaourt', categorie_id: 5 }, 'K')).body;
  assert.equal(b.id, a.id);
  const l = getDb().prepare('SELECT * FROM courses WHERE id = ?').get(a.id);
  assert.equal(l.categorie_id, 5, 'proposé au rangement');
  assert.equal(l.rayon, 'cremerie', 'toujours acheté au même rayon');
  assert.equal(l.quantite, 2);
  // Annuler remet la ligne telle qu'elle était (hors congélateur, 1).
  await call('POST', '/api/undo', {}, 'K');
  assert.equal(getDb().prepare('SELECT categorie_id FROM courses WHERE id = ?').get(a.id).categorie_id, null);
  // Ajout groupé (« Tout sorti ») : même règle.
  await call('POST', '/api/courses', { articles: [{ produit: 'Yaourt', categorie_id: 5 }] }, 'K');
  assert.equal(getDb().prepare('SELECT categorie_id FROM courses WHERE id = ?').get(a.id).categorie_id, 5);
  await call('POST', `/api/courses/${a.id}/retirer`, {}, 'K');
});

test('réglages : annuler ne peut pas écraser le choix fait ensuite sur un autre appareil', async () => {
  const seuil = () => Number(getDb().prepare(`SELECT valeur FROM reglages WHERE cle = 'seuil_alerte_jours'`).get().valeur);
  const avant = seuil();
  await call('PUT', '/api/reglages', { seuil_alerte_jours: 11 }, 'R1');
  await call('PUT', '/api/reglages', { seuil_alerte_jours: 22 }, 'R2');
  const r = await call('POST', '/api/undo', {}, 'R1');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /autre appareil/);
  assert.equal(seuil(), 22);
  assert.equal((await call('POST', '/api/undo', {}, 'R2')).status, 200);
  assert.equal(seuil(), 11);
  assert.equal((await call('POST', '/api/undo', {}, 'R1')).status, 200);
  assert.equal(seuil(), avant);
});

test('« Tout sorti » : les derniers paquets consommés sont proposés pour les courses, ajoutés en une action', async () => {
  const id = async (produit, extra = {}) => (await call('POST', '/api/items', { produit, categorie_id: 3, ...extra }, 'G')).body.id;
  const a = await id('Groupe fini', { quantite: 2 });
  const b = await id('Groupe fini aussi');
  const c = await id('Groupe reste', { congele_le: isoMonthsAgo(1) });
  await id('Groupe reste'); // un autre paquet du même produit reste au congélateur
  const r = (await call('POST', '/api/sorties', { ids: [a, b, c], motif: 'consommé' }, 'G')).body;
  assert.deepEqual(r.derniers.map((d) => d.produit), ['Groupe fini', 'Groupe fini aussi']);
  // Jeté : rien n'est proposé.
  const d = await id('Groupe jeté');
  assert.deepEqual((await call('POST', '/api/sorties', { ids: [d], motif: 'jeté' }, 'G')).body.derniers, []);
  // Ajout groupé : une seule action ; un article déjà sur la liste n'est pas doublé.
  const ajout = await call('POST', '/api/courses', { articles: [...r.derniers, r.derniers[0]], origine: 'dernier' }, 'G');
  assert.equal(ajout.status, 200);
  assert.equal(ajout.body.ids.length, 2);
  const liste = async () => (await call('GET', '/api/courses', undefined, 'G')).body.liste.map((x) => x.produit);
  assert.ok((await liste()).includes('Groupe fini aussi'));
  await call('POST', '/api/undo', {}, 'G');
  assert.ok(!(await liste()).some((p) => p.startsWith('Groupe fini')));
  assert.equal((await call('POST', '/api/courses', { articles: [] }, 'G')).status, 400);
  const reste = (await state('G')).stock.find((x) => x.produit === 'Groupe reste');
  await call('POST', `/api/items/${reste.id}/sortie`, { quantite: 'tout' }, 'G');
});

test('annuler : seulement les actions des 10 dernières minutes ; rétablir : 10 minutes après l\'annulation', async () => {
  const db = getDb();
  const id = (await call('POST', '/api/items', { produit: 'Fenetre', categorie_id: 2 }, 'W1')).body.id;
  assert.equal((await state('W1')).undo.canUndo, true);
  db.prepare(`UPDATE journal SET le = ? WHERE appareil = 'W1'`).run(logic.nowParis(new Date(Date.now() - 11 * 60000)));
  const u = await state('W1');
  assert.equal(u.undo.canUndo, false);
  assert.equal(u.undo.undoLabel, null);
  const r = await call('POST', '/api/undo', {}, 'W1');
  assert.equal(r.status, 400);
  assert.match(r.body.error, /10 minutes/);
  assert.ok((await state('W1')).stock.some((i) => i.id === id), 'rien n\'a été défait');
  // Rétablir : possible juste après l'annulation, plus après 10 minutes.
  await call('POST', '/api/items', { produit: 'Fenetre deux', categorie_id: 2 }, 'W2');
  await call('POST', '/api/undo', {}, 'W2');
  assert.equal((await state('W2')).undo.canRedo, true);
  db.prepare(`UPDATE journal SET annule_le = ? WHERE appareil = 'W2'`).run(logic.nowParis(new Date(Date.now() - 11 * 60000)));
  assert.equal((await state('W2')).undo.canRedo, false);
  assert.equal((await call('POST', '/api/redo', {}, 'W2')).status, 400);
  await call('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, 'W1');
});

test('courses : « déjà au congélateur » (même nom, sans majuscules, accents ni pluriel), « Garder » le fait taire', async () => {
  const item = (await call('POST', '/api/items', { produit: 'Poulet basquaise', categorie_id: 2, quantite: 2 }, 'Z')).body.id;
  const a = await call('POST', '/api/courses', { produit: 'POULETS basquaise' }, 'Z');
  assert.equal(a.body.au_congelateur.portions, 2);
  assert.ok(a.body.au_congelateur.lieux.length >= 1);
  const autre = await call('POST', '/api/courses', { produit: 'Poulet' }, 'Z');
  assert.equal(autre.body.au_congelateur, null, 'un autre nom ne déclenche rien');
  const ligne = async (cid) => (await call('GET', '/api/courses', undefined, 'Z')).body.liste.find((c) => c.id === cid);
  assert.equal((await ligne(a.body.id)).au_congelateur.portions, 2);
  // « Garder » : on l'achète quand même ; annulable.
  await call('PATCH', `/api/courses/${a.body.id}`, { garder: true }, 'Z');
  assert.equal((await ligne(a.body.id)).au_congelateur, null);
  await call('POST', '/api/undo', {}, 'Z');
  assert.equal((await ligne(a.body.id)).au_congelateur.portions, 2);
  // Plus rien au congélateur : plus d'avertissement.
  await call('POST', `/api/items/${item}/sortie`, { quantite: 'tout' }, 'Z');
  assert.equal((await ligne(a.body.id)).au_congelateur, null);
  for (const c of [a.body.id, autre.body.id]) await call('POST', `/api/courses/${c}/retirer`, {}, 'Z');
});

test('courses : 12 rubriques, sans fourre-tout ; aucun nom dans deux rubriques', async () => {
  const { HABITUELS_DEFAUT } = await import('../src/service.js');
  assert.equal(rayons.RAYONS_COURSES.length, 12);
  assert.ok(!rayons.RAYONS_COURSES.some((r) => /autre|divers/i.test(r.nom)));
  const vus = new Map();
  for (const r of rayons.RAYONS_COURSES) {
    for (const n of [...r.produits, ...r.mots]) {
      const k = logic.normaliserNom(n.replace(/['-]/g, ' '));
      assert.ok(!vus.has(k) || vus.get(k) === r.id, `${n} est à la fois dans ${vus.get(k)} et ${r.id}`);
      vus.set(k, r.id);
    }
    for (const p of r.produits) assert.equal(rayons.rayonProbable(p), r.id, p);
  }
  // Ce que l'appli propose au congélateur est reconnu dans la bonne catégorie, et dans une rubrique au magasin.
  for (const [cat, noms] of Object.entries(HABITUELS_DEFAUT)) {
    for (const n of noms) {
      assert.equal(rayons.categorieProduit(n), Number(cat), n);
      assert.notEqual(rayons.rayonArticle(n, Number(cat)), 'a_classer', n);
    }
  }
  const c = await call('POST', '/api/courses', { produit: 'Litière', categorie_id: null, rayon: 'animaux' }, 'Y');
  const row = getDb().prepare('SELECT * FROM courses WHERE id = ?').get(c.body.id);
  assert.equal(row.rayon, 'animaux');
  assert.equal((await call('POST', '/api/courses', { produit: 'Truc', categorie_id: null, rayon: 'rayon inconnu' }, 'Y')).status, 400);
  const f = await call('POST', '/api/courses', { produit: 'Frites', categorie_id: 1 }, 'Y');
  assert.equal(getDb().prepare('SELECT rayon FROM courses WHERE id = ?').get(f.body.id).rayon, 'surgeles', 'rubrique du magasin, catégorie du congélateur : les deux');
  const sans = await call('POST', '/api/courses', { produit: 'Machin', categorie_id: null }, 'Y');
  assert.equal(getDb().prepare('SELECT rayon FROM courses WHERE id = ?').get(sans.body.id).rayon, 'a_classer', 'pas reconnu : ajouté quand même');
  for (const x of [c, f, sans]) await call('POST', `/api/courses/${x.body.id}/retirer`, {}, 'Y');
});

test('durée choisie : facultative à l\'ajout, retenue pour le produit, modifiable, annulable', async () => {
  const today = logic.todayParis();
  const item = async (nom) => (await state('D2')).stock.find((i) => i.produit === nom);
  // Sans choix, « boulettes » se garde 3 mois (durée conseillée) ; on choisit 2 mois.
  const a = await call('POST', '/api/items', { produit: 'Boulettes de Mamie', categorie_id: 3, duree_mois: 2 }, 'D2');
  assert.equal(a.status, 200);
  assert.equal((await item('Boulettes de Mamie')).date_limite, logic.addMonths(today, 2));
  assert.equal((await state('D2')).durees_perso['3|boulette de mamie'], 2);
  // L'ajout suivant reprend ce choix sans rien toucher.
  await call('POST', '/api/items', { produit: 'boulettes de mamie', categorie_id: 3 }, 'D2');
  assert.equal((await item('Boulettes de Mamie')).duree_mois, 2);
  // Depuis la fiche : 4 mois, pour tous les paquets ; puis retour au conseil.
  await call('PUT', '/api/durees', { produit: 'Boulettes de Mamie', categorie_id: 3, duree_mois: 4 }, 'D2');
  assert.equal((await item('Boulettes de Mamie')).date_limite, logic.addMonths(today, 4));
  await call('PUT', '/api/durees', { produit: 'Boulettes de Mamie', categorie_id: 3, duree_mois: null }, 'D2');
  assert.equal((await item('Boulettes de Mamie')).duree_mois, 3, 'durée conseillée');
  assert.equal((await state('D2')).durees_perso['3|boulette de mamie'], undefined);
  // Annuler le retour au conseil : 4 mois reviennent.
  await call('POST', '/api/undo', {}, 'D2');
  assert.equal((await item('Boulettes de Mamie')).duree_mois, 4);
  // Choisir la durée conseillée ne retient rien ; valeur hors bornes refusée.
  await call('PUT', '/api/durees', { produit: 'Boulettes de Mamie', categorie_id: 3, duree_mois: 3 }, 'D2');
  assert.equal((await state('D2')).durees_perso['3|boulette de mamie'], undefined);
  assert.equal((await call('PUT', '/api/durees', { produit: 'X', categorie_id: 3, duree_mois: 30 }, 'D2')).status, 400);
  assert.equal((await call('POST', '/api/items', { produit: 'X', categorie_id: 3, duree_mois: 0 }, 'D2')).status, 400);
  // Annuler un ajout avec durée choisie : le choix est oublié aussi.
  await call('POST', '/api/items', { produit: 'Pâté maison', categorie_id: 2, duree_mois: 1 }, 'D2');
  await call('POST', '/api/undo', {}, 'D2');
  assert.equal((await state('D2')).durees_perso['2|pate maison'], undefined);
  const b = await item('Boulettes de Mamie');
  await call('POST', `/api/items/${b.id}/sortie`, { quantite: 'tout' }, 'D2');
});

test('courses terminées : les achats du congélateur sont rangés en une fois, « Annuler » défait tout', async () => {
  const lieu = (await state('T')).congelateurs[1].id;
  const steak = (await call('POST', '/api/courses', { produit: 'Steak courses', categorie_id: 3, quantite: 2 }, 'T')).body.id;
  const lait = (await call('POST', '/api/courses', { produit: 'Lait courses', categorie_id: null }, 'T')).body.id;
  const pain = (await call('POST', '/api/courses', { produit: 'Pain courses', categorie_id: 6 }, 'T')).body.id;
  const oubli = (await call('POST', '/api/courses', { produit: 'Frites courses', categorie_id: 1 }, 'T')).body.id;
  assert.equal((await call('POST', '/api/courses/terminer', { ranger: [] }, 'T')).status, 400, 'caddie vide');
  for (const id of [steak, lait, pain]) await call('PATCH', `/api/courses/${id}`, { caddie: true }, 'T');
  assert.equal((await call('POST', '/api/courses/terminer', { ranger: [lait] }, 'T')).status, 400, 'le lait ne va pas au congélateur');
  assert.equal((await call('POST', '/api/courses/terminer', { ranger: [oubli] }, 'T')).status, 400, 'pas dans le caddie');

  const stockAvant = (await state('T')).stock.length;
  const r = await call('POST', '/api/courses/terminer', { ranger: [steak], congelateur_id: lieu }, 'T');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.achetes, r.body.ranges], [3, 1]);
  let s = await state('T');
  const range = s.stock.find((i) => i.produit === 'Steak courses');
  assert.equal(range.quantite, 2);
  assert.equal(range.congele_le, logic.todayParis());
  assert.equal(range.congelateur_id, lieu);
  assert.equal(s.stock.length, stockAvant + 1);
  assert.deepEqual(s.courses.liste.map((c) => c.produit), ['Frites courses'], 'ce qui n\'a pas été acheté reste');
  assert.equal(getDb().prepare('SELECT range_au_congelateur FROM courses WHERE id = ?').get(steak).range_au_congelateur, 1);

  await call('POST', '/api/undo', {}, 'T');
  s = await state('T');
  assert.ok(!s.stock.some((i) => i.produit === 'Steak courses'), 'retiré du congélateur');
  assert.equal(s.courses.caddie, 3, 'de nouveau dans le caddie');
  await call('POST', '/api/redo', {}, 'T');
  assert.ok((await state('T')).stock.some((i) => i.produit === 'Steak courses'));
});

test('courses : proposition au dernier paquet sorti, suggestions d\'après la consommation', async () => {
  const add = (produit, quantite = 1) => call('POST', '/api/items', { produit, categorie_id: 1, quantite }, 'S');
  // Haricots : 2 consommations, il n'en reste plus → suggéré « fini ».
  const h = (await add('Haricots sugg', 2)).body.id;
  let r = await call('POST', `/api/items/${h}/sortie`, {}, 'S');
  assert.deepEqual([r.body.reste, r.body.sur_liste], [1, false]);
  r = await call('POST', `/api/items/${h}/sortie`, {}, 'S');
  assert.deepEqual([r.body.reste, r.body.sur_liste], [0, false], 'dernier paquet : on peut proposer');
  // Épinards : 3 consommations, 1 paquet restant → « presque ».
  const e = (await add('Epinards sugg', 4)).body.id;
  for (let k = 0; k < 3; k++) await call('POST', `/api/items/${e}/sortie`, {}, 'S');
  // Brocolis : une seule consommation → pas suggéré.
  const bro = (await add('Brocolis sugg', 1)).body.id;
  await call('POST', `/api/items/${bro}/sortie`, {}, 'S');
  let sug = (await state('S')).courses.suggestions;
  const haricots = sug.find((x) => x.produit === 'Haricots sugg');
  assert.equal(haricots?.raison, 'fini');
  assert.equal(sug.find((x) => x.produit === 'Epinards sugg')?.raison, 'presque');
  assert.ok(!sug.some((x) => x.produit === 'Brocolis sugg'));
  // Ajoutée à la liste : plus suggérée ; sortie suivante : déjà sur la liste.
  await call('POST', '/api/courses', { produit: 'Haricots sugg', categorie_id: 1, origine: 'suggestion' }, 'S');
  sug = (await state('S')).courses.suggestions;
  assert.ok(!sug.some((x) => x.produit === 'Haricots sugg'));
  r = await call('POST', `/api/items/${e}/sortie`, {}, 'S');
  assert.equal(r.body.reste, 0);
  for (const c of (await state('S')).courses.liste) await call('POST', `/api/courses/${c.id}/retirer`, {}, 'S');
});

test('restauration : une coche de courses faite sans réseau avant la restauration est refusée ; manifeste avec les courses', async () => {
  const id = (await call('POST', '/api/courses', { produit: 'Coche restau', categorie_id: null }, 'R')).body.id;
  const base = (await call('GET', '/api/courses', undefined, 'R')).body.base_id;
  assert.ok(base);
  await call('PUT', '/api/reglages', { sauvegarde: { local_actif: true, local_conservation: 30 } });
  const b = (await call('POST', '/api/sauvegardes/maintenant', {})).body;
  assert.equal(b.local, 'ok');
  const meta = (await call('GET', '/api/sauvegardes')).body.local.find((x) => x.fichier === b.fichier).meta;
  assert.ok(meta.courses >= 1, 'le manifeste compte les articles de courses');
  // Restauration : la base change d'identifiant.
  assert.equal((await call('POST', '/api/sauvegardes/restaurer', { source: 'local', fichier: b.fichier })).status, 200);
  const base2 = (await call('GET', '/api/courses', undefined, 'R')).body.base_id;
  assert.notEqual(base2, base);
  // La coche gardée sur le téléphone (ancienne base) arrive : refusée, rien ne change.
  const r = await call('PATCH', `/api/courses/${id}`, { caddie: true, base }, 'R');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /restaurée/);
  assert.equal((await call('GET', '/api/courses')).body.liste.find((c) => c.id === id).etat, 'a_acheter');
  // Une coche faite sur la base actuelle passe ; une coche sans identifiant (ancienne version) aussi.
  assert.equal((await call('PATCH', `/api/courses/${id}`, { caddie: true, base: base2 }, 'R')).status, 200);
  assert.equal((await call('PATCH', `/api/courses/${id}`, { caddie: false }, 'R')).status, 200);
  await call('POST', `/api/courses/${id}/retirer`, {}, 'R');
});

test('bilan : mangé / jeté par mois, gaspillage, tops, durée moyenne, courses ; erreurs corrigées exclues', async () => {
  const today = logic.todayParis();
  const moisCourant = today.slice(0, 7);
  const ilYa = (m) => logic.addMonths(today, -m);
  const ins = getDb().prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, sorti_le, motif, statut, congelateur_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)`);
  const avant = (await call('GET', '/api/bilan?mois=12')).body;
  ins.run('Bilan frites', 1, 3, ilYa(3), `${today}T12:00:00`, 'consommé', 'sorti');
  ins.run('Bilan frites', 1, 2, ilYa(4), `${today}T12:00:00`, 'consommé', 'sorti');
  ins.run('Bilan épinards', 1, 1, ilYa(8), `${today}T12:00:00`, 'jeté', 'sorti');
  ins.run('Bilan restauré', 1, 9, ilYa(1), `${today}T12:00:00`, 'consommé', 'restauré');
  ins.run('Bilan supprimé', 1, 9, ilYa(1), `${today}T12:00:00`, 'jeté', 'supprimé');
  ins.run('Bilan ancien', 1, 4, ilYa(20), `${ilYa(14)}T12:00:00`, 'consommé', 'sorti');
  const b = (await call('GET', '/api/bilan?mois=12')).body;
  assert.equal(b.mois.length, 12);
  assert.equal(b.mois.at(-1).mois, moisCourant);
  assert.equal(b.ce_mois.mange - avant.ce_mois.mange, 5, 'restauré exclu');
  assert.equal(b.ce_mois.jete - avant.ce_mois.jete, 1, 'supprimé exclu');
  assert.ok(b.ce_mois.gaspillage >= 0 && b.ce_mois.gaspillage <= 100);
  assert.ok(!b.plus_manges.some((x) => x.produit === 'Bilan ancien'), 'hors période');
  const frites = b.plus_manges.find((x) => x.produit === 'Bilan frites');
  assert.deepEqual([frites.portions, frites.fois], [5, 2]);
  assert.ok(b.plus_jetes.some((x) => x.produit === 'Bilan épinards'));
  assert.ok(b.duree_moyenne.find((d) => d.categorie_id === 1).jours > 0);
  assert.equal((await call('GET', '/api/bilan?mois=3')).body.mois.length, 3);
  assert.equal((await call('GET', '/api/bilan?mois=7')).body.periode_mois, 12, 'période inconnue : 12 mois');
  assert.ok(b.courses.articles >= 0 && Array.isArray(b.courses.plus_achetes));
  getDb().prepare(`DELETE FROM archives WHERE produit LIKE 'Bilan %'`).run(); // nettoyage du test
});

test('vérification : corriger de plusieurs paquets, une seule trace dans l\'historique', async () => {
  const un = (sql, ...a) => getDb().prepare(sql).get(...a);
  const inv = () => un('SELECT * FROM inventaires WHERE fin IS NULL ORDER BY id DESC LIMIT 1');
  const traces = (p) => getDb().prepare(`SELECT quantite, statut FROM archives WHERE produit = ? AND statut != 'annulé'`).all(p);
  await call('POST', '/api/inventaire/demarrer', {}, 'M1');
  const id = (await call('POST', '/api/items', { produit: 'Steaks multi', categorie_id: 3, quantite: 5, congele_le: isoMonthsAgo(2) }, 'M1')).body.id;
  const avant = inv();
  const moins = () => call('POST', '/api/inventaire/verifier', { item_id: id, action: 'quantite', ecart: -1 }, 'M1');
  // Trois touches envoyées en même temps : elles comptent toutes.
  await Promise.all([moins(), moins(), moins()]);
  assert.equal(un('SELECT quantite FROM congelateur WHERE id = ?', id).quantite, 2);
  assert.deepEqual(traces('Steaks multi'), [{ quantite: 3, statut: 'sorti' }]);
  assert.equal(inv().corriges, avant.corriges + 1);
  assert.equal(inv().verifies, avant.verifies + 1);
  // Une touche de trop, corrigée par +1 : l'écart diminue d'autant, puis disparaît.
  await call('POST', '/api/inventaire/verifier', { item_id: id, action: 'quantite', ecart: 1 }, 'M1');
  assert.deepEqual(traces('Steaks multi'), [{ quantite: 2, statut: 'sorti' }]);
  await call('POST', '/api/inventaire/verifier', { item_id: id, action: 'quantite', quantite: 6 }, 'M1');
  assert.equal(traces('Steaks multi').filter((t) => t.statut === 'sorti').length, 0);
  assert.equal((await call('POST', '/api/undo', {}, 'M1')).status, 200);
  assert.deepEqual(traces('Steaks multi'), [{ quantite: 2, statut: 'sorti' }]);
  assert.equal(un('SELECT quantite FROM congelateur WHERE id = ?', id).quantite, 3);
  // Le dernier paquet ne s'enlève pas par −1 : c'est « Absent ».
  await moins(); await moins();
  assert.equal((await moins()).status, 400);
  assert.equal((await call('POST', '/api/inventaire/verifier', { item_id: id, action: 'quantite', ecart: 0 }, 'M1')).status, 400);
  await call('POST', '/api/inventaire/verifier', { item_id: id, action: 'absent' }, 'M1');
  assert.deepEqual(traces('Steaks multi'), [{ quantite: 5, statut: 'sorti' }]);
  await call('POST', '/api/inventaire/terminer', {}, 'M1');
});

test('vérification : « Il est ici » déplace un produit retrouvé avec sa vraie date', async () => {
  const inv = () => getDb().prepare('SELECT * FROM inventaires WHERE fin IS NULL ORDER BY id DESC LIMIT 1').get();
  const lots = (p) => getDb().prepare('SELECT quantite, congele_le, congelateur_id, prolongation_mois FROM congelateur WHERE produit = ? ORDER BY congelateur_id').all(p);
  const [f1, f2] = (await state('R1')).congelateurs.map((f) => f.id);
  const ancien = isoMonthsAgo(8);
  assert.equal((await call('POST', '/api/inventaire/retrouver', { item_id: 1, congelateur_id: f1 }, 'R1')).status, 400, 'aucune vérification en cours');
  const id = (await call('POST', '/api/items', { produit: 'Rôti perdu', categorie_id: 3, quantite: 3, congele_le: ancien, congelateur_id: f2 }, 'R1')).body.id;
  await call('POST', `/api/items/${id}/prolonger`, { mois: 2 }, 'R1');
  await call('POST', '/api/inventaire/demarrer', {}, 'R1');
  const depart = inv();

  // Rangé dans l'autre congélateur : un paquet est ici, puis les autres. Date et prolongation suivent.
  const lot = { congele_le: ancien, prolongation_mois: 2 };
  assert.equal((await call('POST', '/api/inventaire/retrouver', { item_id: id, congelateur_id: f1, quantite: 1 }, 'R1')).status, 200);
  assert.deepEqual(lots('Rôti perdu'), [{ quantite: 1, congelateur_id: f1, ...lot }, { quantite: 2, congelateur_id: f2, ...lot }]);
  assert.equal((await call('POST', '/api/inventaire/retrouver', { item_id: id, congelateur_id: f1, quantite: 9 }, 'R1')).status, 400);
  await call('POST', '/api/inventaire/retrouver', { item_id: id, congelateur_id: f1 }, 'R1');
  assert.deepEqual(lots('Rôti perdu'), [{ quantite: 3, congelateur_id: f1, ...lot }]);
  assert.equal(inv().verifies, depart.verifies + 1, 'un seul produit vérifié');
  await call('POST', '/api/undo', {}, 'R1');
  await call('POST', '/api/undo', {}, 'R1');
  assert.deepEqual(lots('Rôti perdu'), [{ quantite: 3, congelateur_id: f2, ...lot }]);
  assert.equal(inv().verifies, depart.verifies);

  // Noté absent, puis retrouvé dans l'autre congélateur : il revient avec sa date, l'absence est effacée.
  const autre = (await call('POST', '/api/items', { produit: 'Gigot perdu', categorie_id: 3, quantite: 2, congele_le: ancien, congelateur_id: f2 }, 'R1')).body.id;
  await call('POST', '/api/inventaire/verifier', { item_id: autre, action: 'absent' }, 'R1');
  assert.equal(inv().absents, depart.absents + 1);
  const ecart = (await state('R1')).inventaire.ecarts.find((e) => e.produit === 'Gigot perdu');
  assert.equal(ecart.quantite, 2);
  assert.equal((await call('POST', '/api/inventaire/retrouver', { archive_id: ecart.id, congelateur_id: f1 }, 'R1')).status, 200);
  assert.deepEqual(lots('Gigot perdu'), [{ quantite: 2, congele_le: ancien, congelateur_id: f1, prolongation_mois: 0 }]);
  assert.equal(inv().absents, depart.absents);
  assert.equal((await call('POST', '/api/inventaire/retrouver', { archive_id: ecart.id, congelateur_id: f1 }, 'R1')).status, 404, 'pas deux fois');
  const fin = (await call('POST', '/api/inventaire/terminer', {}, 'R1')).body;
  assert.ok(!fin.ecarts.some((e) => e.produit === 'Gigot perdu'));
});

test('corriger : une quantité changée entre-temps sur un autre téléphone n\'est pas écrasée', async () => {
  const id = (await call('POST', '/api/items', { produit: 'Deux téléphones', categorie_id: 1, quantite: 4 }, 'Q1')).body.id;
  const q = () => getDb().prepare('SELECT quantite FROM congelateur WHERE id = ?').get(id).quantite;
  await call('POST', `/api/items/${id}/sortie`, {}, 'Q2');
  const r = await call('PATCH', `/api/items/${id}`, { quantite: 5, quantite_vue: 4 }, 'Q1');
  assert.equal(r.status, 409);
  assert.match(r.body.error, /il en reste 3/);
  assert.equal(q(), 3);
  assert.equal((await call('PATCH', `/api/items/${id}`, { quantite: 5, quantite_vue: 3 }, 'Q1')).status, 200);
  assert.equal(q(), 5);
});

test('durées : hachés et saumon reconnus où que soit le mot, jamais pour allonger', () => {
  const mois = (p, cat, defaut) => logic.dureeConservation(p, cat, defaut).mois;
  for (const p of ['Steak haché', 'Bœuf haché', 'Boeuf haché', 'Veau haché', 'Porc haché', 'Dinde hachée', 'Poulet haché', 'Viandes hachées', 'Boulettes de porc']) {
    assert.equal(mois(p, 3, 6), 3, p);
  }
  for (const p of ['Saumon', 'Pavé de saumon', 'Pavés de saumon', 'Filet de saumon', 'Filets de truite']) assert.equal(mois(p, 4, 4), 2, p);
  assert.equal(mois('Tranches de jambon', 3, 6), 1);
  // Un mot trouvé plus loin ne rallonge jamais : « filet de poulet » garde 6 mois, pas 9.
  assert.equal(mois('Filet de poulet', 3, 6), 6);
  assert.equal(mois('Filet de cabillaud', 4, 4), 4);
  assert.equal(mois('Filet de saumon', 4, 1), 1, 'durée de catégorie réglée plus court par le foyer');
  // Le début du nom décide toujours, et les autres catégories ne changent pas.
  assert.equal(mois('Poulet entier', 3, 6), 12);
  assert.equal(mois('Pâte à pizza', 6, 4), 4);
  assert.equal(mois('Lasagnes au saumon', 2, 3), 3);
  assert.equal(logic.dureeConservation('Bœuf haché', 3, 6, { [logic.cleDureePerso('Bœuf haché', 3)]: 4 }).mois, 4, 'le choix du foyer passe avant');
});

test('date atteinte : « Urgent à manger » le jour même, et de nouveau à la fin du mois ajouté', async () => {
  assert.equal(logic.STATUTS.depasse, 'Urgent à manger');
  const { id } = (await call('POST', '/api/items', { produit: 'Jour même', categorie_id: 1 }, 'U')).body;
  const cat = (await state('U')).categories.find((c) => c.id === 1).duree_mois;
  // Une date de congélation dont la limite tombe aujourd'hui (les fins de mois n'ont pas toujours d'équivalent).
  const today = logic.todayParis();
  let jour = logic.addMonths(today, -cat);
  while (logic.addMonths(jour, cat) > today) jour = new Date(Date.parse(jour) - 86400000).toISOString().slice(0, 10);
  getDb().prepare('UPDATE congelateur SET congele_le = ? WHERE id = ?').run(jour, id);
  const item = async () => (await state('U')).stock.find((i) => i.id === id);
  assert.equal(logic.statut((await item()).jours_restants), 'depasse');
  assert.equal((await item()).statut, 'depasse');
  const avant = (await state('U')).tuiles.depasse;
  await call('POST', `/api/items/${id}/prolonger`, {}, 'U');
  assert.notEqual((await item()).statut, 'depasse', 'gardé 1 mois de plus : plus urgent');
  assert.equal((await state('U')).tuiles.depasse, avant - 1);
  // Un mois plus tard (31 jours : tous les mois sont couverts), le produit redevient urgent, sans limite de nombre.
  getDb().prepare('UPDATE congelateur SET congele_le = date(congele_le, \'-31 days\') WHERE id = ?').run(id);
  assert.equal((await item()).statut, 'depasse');
  await call('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, 'U');
});

test('acheté surgelé : durée du paquet, gardée partout, sans toucher aux autres paquets', async () => {
  const today = logic.todayParis();
  const nom = 'Merguez surgelées';
  const add = (plus = {}) => call('POST', '/api/items', { produit: nom, categorie_id: 3, ...plus }, 'G');
  const lots = async () => (await state('G')).stock.filter((i) => i.produit === nom);
  const maison = (await add()).body.id;
  const id = (await add({ surgele_mois: 18, quantite: 4, poids_g: 500 })).body.id;
  assert.notEqual(id, maison, 'maison et surgelé : deux lignes');
  assert.equal((await add({ surgele_mois: 18, poids_g: 500 })).body.id, id, 'même paquet : même ligne');
  const lot = async (x = id) => (await lots()).find((i) => i.id === x);
  assert.deepEqual([(await lot()).duree_mois, (await lot()).duree_source, (await lot()).date_limite], [18, 'surgele', logic.addMonths(today, 18)]);
  assert.equal((await lot(maison)).duree_mois, 1, 'le paquet maison garde le conseil');
  assert.equal((await lot(maison)).surgele_mois, null);
  // Durée choisie pour le produit (D-038) : seulement les paquets maison.
  await call('PUT', '/api/durees', { produit: nom, categorie_id: 3, duree_mois: 3 }, 'G');
  assert.equal((await lot(maison)).duree_mois, 3);
  assert.equal((await lot()).duree_mois, 18);
  await call('POST', '/api/undo', {}, 'G');
  for (const m of [0, 25, 1.5, 'x']) assert.equal((await add({ surgele_mois: m })).status, 400, `refusé : ${m}`);

  // Sortie puis « Remettre », paquet entamé, vérification : l'origine suit.
  await call('POST', `/api/items/${id}/sortie`, {}, 'G');
  const a = getDb().prepare(`SELECT id, surgele_mois FROM archives WHERE produit = ? ORDER BY id DESC LIMIT 1`).get(nom);
  assert.equal(a.surgele_mois, 18);
  await call('POST', `/api/archives/${a.id}/restaurer`, {}, 'G');
  assert.equal((await lot()).quantite, 5);
  const entame = (await call('POST', `/api/items/${id}/sortie`, { grammes: 200 }, 'G')).body.id;
  assert.equal((await lot(entame)).surgele_mois, 18);
  await call('POST', '/api/inventaire/demarrer', {}, 'G');
  await call('POST', '/api/inventaire/verifier', { item_id: id, action: 'absent' }, 'G');
  const ecart = (await state('G')).inventaire.ecarts.find((e) => e.produit === nom);
  const r = (await call('POST', '/api/inventaire/retrouver', { archive_id: ecart.id }, 'G')).body.id;
  assert.equal((await lot(r)).surgele_mois, 18);
  await call('POST', '/api/inventaire/terminer', {}, 'G');

  // Corriger dans les deux sens, et annuler.
  await call('PATCH', `/api/items/${r}`, { surgele_mois: null }, 'G');
  assert.equal((await lot(r)).duree_mois, 1);
  await call('POST', '/api/undo', {}, 'G');
  assert.equal((await lot(r)).duree_mois, 18);
  const vue = getDb().prepare(`SELECT a_consommer_avant FROM vue_congelateur WHERE produit = ? AND origine = 'acheté surgelé'`).get(nom);
  assert.ok(vue.a_consommer_avant >= logic.addMonths(today, 17));
  assert.match((await call('GET', '/api/export/stock.csv')).body, /Acheté surgelé \(mois\)/);
  for (const i of await lots()) await call('POST', `/api/items/${i.id}/sortie`, { quantite: 'tout' }, 'G');
});

test('courses : un article tapé est retenu dans sa rubrique ; une faute retirée ou annulée ne l\'est pas', async () => {
  const add = (produit, plus = {}) => call('POST', '/api/courses', { produit, categorie_id: null, ...plus }, 'Me');
  const memoire = async () => (await state('Me')).courses_memoire;
  const de = async (p) => (await memoire()).find((a) => a.produit === p);
  const id = (await add('Compote mémoire')).body.id;
  assert.deepEqual(await de('Compote mémoire'), { produit: 'Compote mémoire', categorie_id: null, rayon: 'petit_dej', fois: 1 });
  // Acheté : il n'est plus sur la liste, mais reste retenu.
  await call('PATCH', `/api/courses/${id}`, { caddie: true }, 'Me');
  await call('POST', '/api/courses/terminer', {}, 'Me');
  assert.ok(!(await state('Me')).courses.liste.some((c) => c.id === id));
  assert.equal((await de('Compote mémoire')).fois, 1);
  // Repris au pluriel, dans une autre rubrique : une seule entrée, la dernière écriture et la dernière rubrique.
  const id2 = (await add('Compotes mémoire', { rayon: 'boissons' })).body.id;
  assert.equal(await de('Compote mémoire'), undefined);
  assert.deepEqual(await de('Compotes mémoire'), { produit: 'Compotes mémoire', categorie_id: null, rayon: 'boissons', fois: 2 });
  assert.equal((await memoire())[0].produit, 'Compotes mémoire', 'le plus souvent ajouté en premier');
  await call('POST', `/api/courses/${id2}/retirer`, {}, 'Me');
  assert.equal((await de('Compote mémoire')).rayon, 'petit_dej', 'retiré : on garde ce qui a vraiment été acheté');
  // Faute de frappe : retirée, ou annulée.
  const faute = (await add('Compotte mémoire')).body.id;
  await call('POST', `/api/courses/${faute}/retirer`, {}, 'Me');
  await add('Confitture mémoire');
  await call('POST', '/api/undo', {}, 'Me');
  assert.ok(!(await memoire()).some((a) => /Compotte|Confitture/.test(a.produit)));
});

test('courses : recherche d\'un article pendant la frappe', () => {
  const l = ['Jus de pomme', 'Pommes', 'Compote', 'pomme', 'Œufs', 'Crème fraîche'].map((produit) => ({ produit }));
  const noms = (q, n) => logic.chercherArticles(q, l, n).map((a) => a.produit);
  assert.deepEqual(noms('pom'), ['Pommes', 'Jus de pomme'], 'début du nom d\'abord, un même nom une seule fois');
  assert.deepEqual(noms('CREME'), ['Crème fraîche']);
  assert.deepEqual(noms('omme'), [], 'pas au milieu d\'un mot');
  assert.deepEqual(noms('  '), []);
  assert.equal(noms('pom', 1).length, 1);
});

test('courses : un plat fait maison fini n\'est jamais proposé ; un plat déjà acheté, oui', async () => {
  const plat = (produit, plus = {}) => call('POST', '/api/items', { produit, categorie_id: 2, quantite: 2, ...plus }, 'Pl');
  const sortir = (id) => call('POST', `/api/items/${id}/sortie`, {}, 'Pl');
  const suggere = async (p) => (await state('Pl')).courses.suggestions.some((s) => s.produit === p);
  const maison = (await plat('Blanquette maison')).body.id;
  await sortir(maison);
  const r = (await sortir(maison)).body;
  assert.deepEqual([r.reste, r.fait_maison], [0, true]);
  assert.equal(await suggere('Blanquette maison'), false);
  const m2 = (await plat('Blanquette maison')).body.id;
  assert.deepEqual((await call('POST', '/api/sorties', { ids: [m2] }, 'Pl')).body.derniers, []);
  // Acheté surgelé : proposé.
  const s = (await plat('Paella surgelée', { surgele_mois: 12 })).body.id;
  await sortir(s);
  assert.equal((await sortir(s)).body.fait_maison, false);
  // Acheté un jour par la liste : proposé aussi (même au pluriel).
  const c = (await call('POST', '/api/courses', { produit: 'Blanquettes maison', categorie_id: 2 }, 'Pl')).body.id;
  await call('PATCH', `/api/courses/${c}`, { caddie: true }, 'Pl');
  await call('POST', '/api/courses/terminer', {}, 'Pl');
  assert.equal(await suggere('Blanquette maison'), true);
  // Les autres catégories ne changent pas.
  const v = (await call('POST', '/api/items', { produit: 'Rôti maison', categorie_id: 3 }, 'Pl')).body.id;
  assert.equal((await sortir(v)).body.fait_maison, false);
});

test('retour des courses : paquets, congélateur, poids et « Acheté surgelé » pour chaque article, une seule annulation', async () => {
  const lieu2 = (await call('POST', '/api/congelateurs', { nom: 'Retour courses' }, 'Rc')).body.id
    ?? (await state('Rc')).congelateurs.find((f) => f.nom === 'Retour courses').id;
  const lieu1 = (await state('Rc')).congelateurs[0].id;
  const ids = [];
  for (const [produit, quantite] of [['Retour steak', 1], ['Retour frites', 2], ['Retour colin', 3]]) {
    const id = (await call('POST', '/api/courses', { produit, categorie_id: 3, quantite }, 'Rc')).body.id;
    await call('PATCH', `/api/courses/${id}`, { caddie: true }, 'Rc');
    ids.push(id);
  }
  const fin = (ranger) => call('POST', '/api/courses/terminer', { ranger, congelateur_id: lieu1 }, 'Rc');
  for (const faux of [{ quantite: 0 }, { quantite: 100 }, { quantite: 1.5 }, { poids_g: -5 }, { surgele_mois: 25 }, { congelateur_id: 9999 }]) {
    assert.equal((await fin([{ id: ids[0], ...faux }])).status, 400, JSON.stringify(faux));
  }
  assert.equal((await state('Rc')).courses.caddie, 3, 'refusé : rien n\'a bougé');
  // Le numéro seul reste accepté (page ouverte avant la mise à jour).
  assert.equal((await fin([{ id: ids[0], quantite: 4, poids_g: 250, congelateur_id: lieu2 }, { id: ids[1], surgele_mois: 18 }, ids[2]])).body.ranges, 3);
  const lots = async () => (await state('Rc')).stock.filter((i) => i.produit.startsWith('Retour '))
    .map((i) => [i.produit, i.quantite, i.poids_g, i.surgele_mois, i.congelateur_id]).sort();
  assert.deepEqual(await lots(), [['Retour colin', 3, null, null, lieu1], ['Retour frites', 2, null, 18, lieu1], ['Retour steak', 4, 250, null, lieu2]]);
  await call('POST', '/api/undo', {}, 'Rc');
  assert.deepEqual(await lots(), []);
  const liste = (await state('Rc')).courses.liste.filter((c) => ids.includes(c.id));
  assert.deepEqual(liste.map((c) => [c.etat, c.quantite]), [['caddie', 1], ['caddie', 3], ['caddie', 2]], 'dans l\'ordre du magasin : steak, colin, frites');
  // Quantité au téléphone : −1 / +1 s'ajoutent à la quantité actuelle, sans descendre sous 1.
  const q = async (ajout, dev = 'Rc') => { await call('PATCH', `/api/courses/${ids[0]}`, { ajout }, dev); return (await state('Rc')).courses.liste.find((c) => c.id === ids[0]).quantite; };
  assert.deepEqual([await q(1), await q(1, 'Autre'), await q(-1), await q(-5)], [2, 3, 2, 1]);
  assert.equal((await call('PATCH', `/api/courses/${ids[0]}`, { ajout: 'x' }, 'Rc')).status, 400);
  for (const id of ids) await call('POST', `/api/courses/${id}/retirer`, {}, 'Rc');
  await call('POST', `/api/congelateurs/${lieu2}/retirer`, {}, 'Rc');
});

test('habituels de toutes les catégories : les plus fréquents, complétés par une proposition de chaque catégorie', async () => {
  const s = await state('Hb');
  assert.equal(s.habituels_tous.length, 12);
  assert.equal(new Set(s.habituels_tous.map((h) => logic.normaliserNom(h.produit))).size, 12, 'aucun doublon');
  const ids = [];
  for (let k = 0; k < 40; k++) ids.push((await call('POST', '/api/items', { produit: 'Très habituel', categorie_id: 5, congele_le: logic.addMonths(logic.todayParis(), -k) }, 'Hb')).body.id);
  const place = (await state('Hb')).habituels_tous.findIndex((h) => h.produit === 'Très habituel' && h.categorie_id === 5);
  assert.ok(place >= 0 && place < 3, 'souvent rangé : dans les premiers, avec sa catégorie');
  for (const id of ids) getDb().prepare('DELETE FROM congelateur WHERE id = ?').run(id);
});

test('catégorie devinée d\'après le nom tapé', () => {
  const connus = [{ produit: 'Lasagnes', categorie_id: 2 }, { produit: 'Frites', categorie_id: 1 }];
  const c = (n) => logic.categorieProbable(n, connus);
  assert.deepEqual([c('Dinde fumée'), c('Saumon'), c('lasagnes au saumon'), c('Frite de patate douce')], [3, 4, 2, 1]);
  assert.deepEqual([c('Truc inconnu'), c(''), c('Fritesque')], [null, null, null]);
});

test('historique : « Plutôt jeté » corrige le Bilan sans toucher au stock, annulable', async () => {
  const id = (await call('POST', '/api/items', { produit: 'Motif test', categorie_id: 3, quantite: 3 }, 'Mo')).body.id;
  await call('POST', `/api/items/${id}/sortie`, {}, 'Mo');
  // Jeter un seul paquet sur trois.
  await call('POST', `/api/items/${id}/sortie`, { motif: 'jeté' }, 'Mo');
  assert.equal((await state('Mo')).stock.find((i) => i.id === id).quantite, 1);
  const lignes = () => getDb().prepare(`SELECT id, motif, quantite FROM archives WHERE produit = 'Motif test' AND statut = 'sorti' ORDER BY id`).all();
  assert.deepEqual(lignes().map((a) => [a.motif, a.quantite]), [['consommé', 1], ['jeté', 1]]);
  const mois = async () => { const m = (await call('GET', '/api/bilan')).body.ce_mois; return [m.mange, m.jete]; };
  const [mange, jete] = await mois();
  const a = lignes()[0].id;
  assert.equal((await call('PATCH', `/api/archives/${a}`, { motif: 'jeté' }, 'Mo')).status, 200);
  assert.deepEqual(await mois(), [mange - 1, jete + 1]);
  assert.equal((await state('Mo')).stock.find((i) => i.id === id).quantite, 1);
  await call('POST', '/api/undo', {}, 'Mo');
  assert.deepEqual(await mois(), [mange, jete]);
  assert.equal((await call('PATCH', `/api/archives/${a}`, { motif: 'écart inventaire' }, 'Mo')).status, 400);
  assert.equal((await call('PATCH', '/api/archives/999999', { motif: 'jeté' }, 'Mo')).status, 404);
  await call('POST', `/api/archives/${a}/supprimer`, {}, 'Mo');
  assert.equal((await call('PATCH', `/api/archives/${a}`, { motif: 'jeté' }, 'Mo')).status, 400);
  await call('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, 'Mo');
});

test('un paquet pris en 3 fois compte pour 1 dans le Bilan, et reste détaillé dans l\'historique', async () => {
  const mange = async () => (await call('GET', '/api/bilan')).body.ce_mois.mange;
  const avant = await mange();
  let id = (await call('POST', '/api/items', { produit: 'Entamé test', categorie_id: 1, poids_g: 500 }, 'En')).body.id;
  for (const grammes of [200, 200]) id = (await call('POST', `/api/items/${id}/sortie`, { grammes }, 'En')).body.id;
  assert.equal(await mange(), avant, 'paquet pas encore fini');
  await call('POST', `/api/items/${id}/sortie`, {}, 'En');
  assert.equal(await mange(), avant + 1);
  const h = (await call('GET', '/api/archives')).body.filter((a) => a.produit === 'Entamé test');
  assert.deepEqual(h.map((a) => [a.poids_g, a.partie]), [[100, null], [200, 1], [200, 1]]);
  assert.equal((await call('PATCH', `/api/archives/${h[1].id}`, { motif: 'jeté' }, 'En')).status, 400);
  assert.ok(!(await state('En')).courses.suggestions.some((s) => s.produit === 'Entamé test'), 'une seule consommation');
});

test('vider un congélateur : déplacer, sortir et jeter en groupe, annulable, sans toucher à ce qu\'un autre a déjà déplacé', async () => {
  const de = (await call('POST', '/api/congelateurs', { nom: 'Panne A' }, 'Pa')).body.id ?? (await state('Pa')).congelateurs.find((f) => f.nom === 'Panne A').id;
  const vers = (await call('POST', '/api/congelateurs', { nom: 'Panne B' }, 'Pa')).body.id ?? (await state('Pa')).congelateurs.find((f) => f.nom === 'Panne B').id;
  const ids = [];
  for (const [produit, quantite] of [['Pa un', 1], ['Pa deux', 3], ['Pa trois', 2], ['Pa quatre', 1]])
    ids.push((await call('POST', '/api/items', { produit, categorie_id: 3, quantite, congele_le: '2026-10-01', poids_g: 250, congelateur_id: de }, 'Pa')).body.id);
  const lieux = async () => { const s = (await state('Pa')).stock; return ids.map((id) => s.find((i) => i.id === id)?.congelateur_id ?? null); };
  const post = (u, b, d = 'Pa') => call('POST', u, b, d);

  // Erreurs : rien ne bouge.
  assert.equal((await post('/api/deplacements', { ids: [], de, congelateur_id: vers })).status, 400);
  assert.equal((await post('/api/deplacements', { ids, de })).status, 400);
  assert.equal((await post('/api/deplacements', { ids, de, congelateur_id: de })).status, 400);
  assert.equal((await post('/api/deplacements', { ids, de, congelateur_id: 99999 })).status, 400);
  assert.deepEqual(await lieux(), [de, de, de, de]);

  // Déplacer : quantité, poids et date gardés ; un seul « Annuler ».
  const r = await post('/api/deplacements', { ids: [ids[0], ids[1], ids[1]], de, congelateur_id: vers });
  assert.equal(r.body.traites, 2, 'pas de doublon');
  assert.deepEqual(await lieux(), [vers, vers, de, de]);
  const deux = (await state('Pa')).stock.find((i) => i.id === ids[1]);
  assert.deepEqual([deux.quantite, deux.poids_g, deux.congele_le], [3, 250, '2026-10-01']);
  await post('/api/undo', {});
  assert.deepEqual(await lieux(), [de, de, de, de]);
  await post('/api/redo', {});
  assert.deepEqual(await lieux(), [vers, vers, de, de]);

  // Un autre téléphone, pas à jour, jette « tout » : ce qui a déjà été déplacé reste.
  const j = await post('/api/sorties', { ids, de, motif: 'jeté' }, 'Pb');
  assert.equal(j.body.traites, 2);
  assert.deepEqual(await lieux(), [vers, vers, null, null]);
  assert.equal((await post('/api/sorties', { ids, de, motif: 'jeté' }, 'Pc')).status, 409);
  assert.equal((await post('/api/deplacements', { ids, de, congelateur_id: vers }, 'Pc')).status, 409);
  // Annuler le « jeté » remet les produits dans le congélateur d'origine.
  await call('POST', '/api/undo', {}, 'Pb');
  assert.deepEqual(await lieux(), [vers, vers, de, de]);
  // Vidé : il peut être retiré.
  await post('/api/sorties', { ids, de });
  assert.equal((await post(`/api/congelateurs/${de}/retirer`, {})).status, 200);
  await post('/api/sorties', { ids });
  assert.equal((await post(`/api/congelateurs/${vers}/retirer`, {})).status, 200);
});

test('rubriques : classement d\'après le nom, y compris les noms piégeux', () => {
  const attendu = {
    fruits_legumes: ['Tomates cerises', 'Filet de citrons', 'Persil frisé', 'Salade verte'],
    boulangerie: ['Pain complet', 'Pains au chocolat', 'Pain de mie complet'],
    viandes: ['Filet de poulet', 'Steaks hachés 5 %', 'Pâté de campagne', 'Jambon blanc'],
    poisson: ['Pavé de saumon', 'Noix de Saint-Jacques'],
    cremerie: ['Oeufs bio', 'Yaourts aux fruits', 'Lait demi-écrémé', 'Fromage de chèvre', 'Crème liquide'],
    surgeles: ['Épinards surgelés', 'Pommes noisettes', 'Crème glacée', 'Glace vanille'],
    epicerie: ['Lait de coco', 'Thon en boîte', 'Sauce soja', 'Huile d’olive', 'Pâtes complètes', 'Sel fin'],
    petit_dej: ['Compote de pommes', 'Café moulu', 'Chocolat noir', 'Langues de chat', 'Pain d\'épices'],
    boissons: ['Thé glacé pêche', 'Jus multifruits', 'Eau', 'Bouteille de vin', 'Lait d\'amande'],
    entretien: ['Tablettes lave-vaisselle', 'Eau de javel', 'Sacs de congélation', 'Piles', 'Vinaigre blanc'],
    hygiene: ['Crème solaire', 'Lait pour bébé', 'Couches taille 4', 'Eau micellaire', 'Papier toilette'],
    animaux: ['Nourriture pour chat', 'Croquettes', 'Litière'],
  };
  for (const [r, noms] of Object.entries(attendu)) for (const n of noms) assert.equal(rayons.rayonProbable(n), r, n);
  assert.equal(rayons.rayonProbable('Machin truc'), null);
  // Congélateur : « Divers » n'est plus le refuge.
  for (const [n, c] of [['Filet de poulet', 3], ['Pavé de saumon', 4], ['Persil', 1], ['Glaçons', 5], ['Croissants', 7], ['Pâte brisée', 7], ['Comté', 8], ['Pommes dauphines', 1], ['Machin truc', null]]) assert.equal(rayons.categorieProduit(n), c, n);
});

test('courses : rubrique devinée, corrigée d\'une touche, retenue ; ce qui se congèle est proposé au rangement', async () => {
  const add = async (produit, plus = {}) => (await call('POST', '/api/courses', { produit, ...plus }, 'Rb')).body;
  const de = async (id) => { const c = (await state('Rb')).courses.liste.find((x) => x.id === id); return [c.rayon, c.categorie_id]; };
  const jambon = await add('Jambon rubrique');
  const lessive = await add('Lessive rubrique');
  const inconnu = await add('Zigouigoui');
  assert.equal(inconnu.rayon, 'a_classer');
  assert.deepEqual([await de(jambon.id), await de(lessive.id), await de(inconnu.id)], [['viandes', 3], ['entretien', null], ['a_classer', null]]);
  // Dans l'ordre du magasin, « À classer » à la fin.
  const ordre = (await state('Rb')).courses.liste.filter((c) => c.etat === 'a_acheter').map((c) => rayons.RAYON_IDS.indexOf(c.rayon));
  assert.deepEqual(ordre, [...ordre].sort((a, b) => a - b));
  // Classé d'une touche : un poisson peut alors aller au congélateur. Annulable.
  await call('PATCH', `/api/courses/${inconnu.id}`, { rayon: 'poisson' }, 'Rb');
  assert.deepEqual(await de(inconnu.id), ['poisson', 4]);
  await call('POST', '/api/undo', {}, 'Rb');
  assert.deepEqual(await de(inconnu.id), ['a_classer', null]);
  await call('POST', '/api/redo', {}, 'Rb');
  assert.equal((await call('PATCH', `/api/courses/${inconnu.id}`, { rayon: 'nimporte' }, 'Rb')).status, 400);
  // Acheté, puis retapé (même au pluriel) : la rubrique corrigée est retenue.
  await call('PATCH', `/api/courses/${inconnu.id}`, { caddie: true }, 'Rb');
  await call('POST', '/api/courses/terminer', {}, 'Rb');
  const encore = await add('Zigouigouis');
  assert.equal(encore.rayon, 'poisson');
  // Produit que le foyer congèle déjà, même d'une rubrique qui ne se congèle pas : proposé, dans sa catégorie.
  const it = (await call('POST', '/api/items', { produit: 'Compote congelée maison', categorie_id: 5 }, 'Rb')).body.id;
  const compote = await add('Compote congelée maison', { rayon: 'petit_dej' });
  assert.deepEqual(await de(compote.id), ['petit_dej', 5]);
  // Page restée ouverte pendant la mise à jour : « autres » est reclassé, pas refusé.
  const vieux = await add('Farine rubrique', { categorie_id: null, rayon: 'autres' });
  assert.equal(vieux.rayon, 'epicerie');
  await call('POST', `/api/items/${it}/sortie`, { quantite: 'tout' }, 'Rb');
  for (const x of [jambon, lessive, encore, compote, vieux]) await call('POST', `/api/courses/${x.id}/retirer`, {}, 'Rb');
});

test('réglages : un seul changement a un nom précis pour « Annuler », et n\'écrase pas les autres', async () => {
  const put = (payload) => app.inject({ method: 'PUT', url: '/api/reglages', headers: { 'x-device-id': 'reg' }, payload });
  const lire = async () => (await app.inject({ url: '/api/reglages' })).json();
  const avant = await lire();
  assert.equal((await put({ durees: { 3: 9 } })).statusCode, 200);
  assert.equal((await put({ sauvegarde: { sauvegarde_heure: '04:15' } })).statusCode, 200);
  const r = await lire();
  assert.equal(r.categories.find((c) => c.id === 3).duree_mois, 9);
  assert.equal(r.sauvegarde_heure, '04:15');
  assert.equal(r.sauvegarde_frequence, avant.sauvegarde_frequence);
  assert.equal(r.categories.find((c) => c.id === 1).duree_mois, avant.categories.find((c) => c.id === 1).duree_mois);
  const undo = async () => (await app.inject({ method: 'POST', url: '/api/undo', headers: { 'x-device-id': 'reg' } })).json().libelle;
  assert.equal(await undo(), 'Heure des sauvegardes');
  assert.equal(await undo(), 'Durée Viandes');
  assert.deepEqual((await lire()).categories, avant.categories);
  assert.equal((await put({ durees: { 3: 0 } })).statusCode, 400);
});

test('retour des courses : tous les fruits et légumes qui se congèlent sont proposés, pas la salade', async () => {
  const cat = (n) => rayons.categorieArticle(n, rayons.rayonProbable(n));
  for (const n of ['Brocolis', 'Courgettes', 'Poireaux', 'Tomates cerises', 'Persil', 'Patates douces', 'Légumes frais']) assert.equal(cat(n), 1, n);
  for (const n of ['Fraises', 'Barquette de framboises', 'Bananes', 'Filet de citrons', 'Fruits']) assert.equal(cat(n), 5, n);
  for (const n of ['Salade verte', 'Endives', 'Concombre', 'Radis', 'Pastèque', 'Pommes de terre', 'Lait', 'Lessive']) assert.equal(cat(n), null, n);
  // Chaque fruit ou légume connu a une réponse : une catégorie, ou « ne se congèle pas ».
  const r = rayons.RAYONS_COURSES.find((x) => x.id === 'fruits_legumes');
  for (const n of [...r.produits, ...r.mots]) assert.ok([1, 5, null].includes(rayons.categorieArticle(n, r.id)), n);
});
