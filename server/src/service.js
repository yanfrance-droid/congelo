// Opérations métier. Toute modification passe par mutate() : elle est journalisée et annulable.
import fs from 'node:fs';
import { getDb, getDbPath } from './db.js';
import { enrichir, dureeConservation, dureePaquet, cleDureePerso, todayParis, nowParis, addMonths, daysBetween, normaliserNom, CATEGORIE_PLATS, CATEGORIE_A_CLASSER, adresseNextcloud } from '../../web/logic.js';
import { RAYON_IDS, A_CLASSER, rayonNom, rayonArticle, categorieArticle } from '../../web/rayons.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const HABITUELS_DEFAUT = {
  1: ['Frites', 'Haricots verts', 'Petits pois', 'Épinards', 'Brocolis', 'Poêlée de légumes', 'Carottes', 'Champignons', 'Ratatouille', 'Herbes'],
  2: ['Bolognaise', 'Soupe', 'Lasagnes', 'Hachis parmentier', 'Blanquette', 'Chili con carne', 'Gratin', 'Curry'],
  3: ['Steak haché', 'Poulet', 'Saucisses', 'Côtes de porc', 'Rôti', 'Viande hachée', 'Merguez', 'Escalopes'],
  4: ['Saumon', 'Cabillaud', 'Crevettes', 'Colin', 'Poisson pané', 'Moules', 'Lieu noir', 'Thon'],
  5: ['Glace', 'Sorbet', 'Bûche glacée', 'Fruits rouges', 'Gâteau', 'Crêpes', 'Glaçons'],
  7: ['Pain', 'Baguette', 'Viennoiseries', 'Brioche', 'Pâte à tarte', 'Pâte à pizza'],
  8: ['Gruyère râpé', 'Beurre', 'Mozzarella', 'Fromage à raclette', 'Parmesan'],
};

const PK = { congelateur: 'id', archives: 'id', reglages: 'cle', categories: 'id', inventaires: 'id', congelateurs: 'id', courses: 'id' };
const UNDO_DEPTH = 50;
// « Annuler » sert au « oups, je viens de me tromper » (D-037) : seulement les actions des 10 dernières minutes.
// Au-delà : Historique → « Remettre », la fiche du produit ou les Réglages. « Rétablir » : 10 minutes après l'annulation.
export const UNDO_FENETRE_MIN = 10;
const limiteFenetre = () => nowParis(new Date(Date.now() - UNDO_FENETRE_MIN * 60000));

const db = () => getDb();

// ---------- Journal / annuler / rétablir ----------

function readRow(table, key) {
  return db().prepare(`SELECT * FROM ${table} WHERE ${PK[table]} = ?`).get(key) ?? null;
}

function writeRow(table, key, row) {
  if (row === null) {
    if (table === 'archives') {
      // Une archive n'est jamais supprimée : on la marque annulée.
      db().prepare(`UPDATE archives SET statut = 'annulé' WHERE id = ?`).run(key);
    } else if (table === 'courses') {
      // Rien n'est effacé de la liste de courses (D-032) : annuler un ajout retire l'article.
      db().prepare(`UPDATE courses SET etat = 'retire', termine_le = COALESCE(termine_le, ?) WHERE id = ?`).run(nowParis(), key);
    } else {
      db().prepare(`DELETE FROM ${table} WHERE ${PK[table]} = ?`).run(key);
    }
    return;
  }
  const cols = Object.keys(row);
  db().prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
    .run(...cols.map((c) => row[c]));
}

function createCtx() {
  const before = {};
  const touched = [];
  return {
    touch(table, key) {
      before[table] ??= {};
      if (!(key in before[table])) {
        before[table][key] = readRow(table, key);
        touched.push([table, key]);
      }
    },
    touchNew(table, key) {
      before[table] ??= {};
      if (!(key in before[table])) {
        before[table][key] = null;
        touched.push([table, key]);
      }
    },
    snapshot() {
      const after = {};
      for (const [t, k] of touched) { after[t] ??= {}; after[t][k] = readRow(t, k); }
      return { before, after };
    },
  };
}

/** Exécute fn(ctx) dans une transaction, journalise avant/après. */
export function mutate(device, action, libelle, fn) {
  return db().transaction(() => {
    const ctx = createCtx();
    const result = fn(ctx);
    const { before, after } = ctx.snapshot();
    const info = db().prepare(
      `INSERT INTO journal (le, appareil, action, libelle, avant, apres) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(nowParis(), device, action, libelle, JSON.stringify(before), JSON.stringify(after));
    // Nouvelle action : la pile « rétablir » de l'appareil est abandonnée, et on limite la profondeur.
    db().prepare(`UPDATE journal SET annule = 2 WHERE appareil = ? AND annule = 1`).run(device);
    db().prepare(`UPDATE journal SET annule = 2 WHERE appareil = ? AND annule = 0 AND id NOT IN
      (SELECT id FROM journal WHERE appareil = ? AND annule = 0 ORDER BY id DESC LIMIT ${UNDO_DEPTH})`).run(device, device);
    return { ...(result ?? {}), journalId: Number(info.lastInsertRowid) };
  })();
}

function sameRow(a, b) {
  if (a === null || b === null) return a === b;
  // Une colonne absente vaut NULL : une action faite avant l'ajout d'une colonne (migration) reste annulable.
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => (a[k] ?? null) === (b[k] ?? null));
}

const COMPTEURS_INVENTAIRE = ['verifies', 'corriges', 'absents', 'ajoutes'];

/** Ligne d'inventaire à écrire : compteurs actuels + (cible − attendu) ; les autres colonnes ne changent que si l'action les avait changées. */
function compteursInventaire(cibles, attendus) {
  const out = {};
  for (const [key, cible] of Object.entries(cibles)) {
    const attendu = attendus[key] ?? null;
    const actuel = readRow('inventaires', Number(key));
    if (cible === null || attendu === null) {
      // Début de vérification annulé (ou rétabli) : seulement si personne n'a rien compté depuis.
      // Rétablir un début de vérification : jamais deux vérifications ouvertes en même temps.
      if (cible && !cible.fin && attendu === null && db().prepare(`SELECT 1 FROM inventaires WHERE fin IS NULL`).get()) {
        throw new HttpError(409, 'Une autre vérification est déjà en cours : impossible de rétablir celle-ci.');
      }
      if (!sameRow(actuel, attendu)) throw new HttpError(409, "La vérification a avancé depuis sur un autre appareil : annulation impossible.");
      out[key] = cible;
      continue;
    }
    if (!actuel) throw new HttpError(409, "Cette vérification n'existe plus : annulation impossible.");
    const ligne = { ...actuel };
    for (const col of Object.keys(cible)) {
      if (COMPTEURS_INVENTAIRE.includes(col)) {
        ligne[col] = Math.max(0, (actuel[col] ?? 0) + (cible[col] ?? 0) - (attendu[col] ?? 0));
      } else if ((cible[col] ?? null) !== (attendu[col] ?? null)) {
        if ((actuel[col] ?? null) !== (attendu[col] ?? null)) throw new HttpError(409, "La vérification a changé depuis sur un autre appareil : annulation impossible.");
        ligne[col] = cible[col];
      }
    }
    out[key] = ligne;
  }
  return out;
}

function applyState(target, expected) {
  // Contrôle de conflit : le congélateur et les archives doivent être dans l'état attendu.
  // Sans le contrôle des archives, annuler une sortie déjà restaurée ailleurs doublerait le stock.
  const conflict = () => new HttpError(409, "Ce produit a été modifié depuis sur un autre appareil : passez par l'historique.");
  for (const [key, row] of Object.entries(expected.congelateur ?? {})) {
    if (!sameRow(readRow('congelateur', Number(key)), row)) throw conflict();
  }
  for (const [key, row] of Object.entries(expected.archives ?? {})) {
    const current = readRow('archives', Number(key));
    // Une archive « absente » attendue peut exister avec le statut « annulé » (jamais supprimée).
    const ok = row === null ? (current === null || current.statut === 'annulé') : sameRow(current, row);
    if (!ok) throw conflict();
  }
  // Même contrôle pour la liste de courses : sans lui, annuler un ajout effacerait la coche,
  // ou l'achat, fait entre-temps sur un autre téléphone.
  for (const [key, row] of Object.entries(expected.courses ?? {})) {
    const current = readRow('courses', Number(key));
    const ok = row === null ? (current === null || current.etat === 'retire') : sameRow(current, row);
    if (!ok) throw new HttpError(409, 'Cet article de courses a été modifié depuis sur un autre appareil : annulation impossible.');
  }
  // Réglages, catégories, congélateurs : changés depuis sur un autre appareil = annulation refusée
  // (sinon on écraserait son choix).
  for (const table of ['reglages', 'categories', 'congelateurs']) {
    for (const [key, row] of Object.entries(expected[table] ?? {})) {
      if (!sameRow(readRow(table, table === 'reglages' ? key : Number(key)), row)) {
        throw new HttpError(409, 'Ce réglage a été modifié depuis sur un autre appareil : annulation impossible.');
      }
    }
  }
  // Vérification du congélateur : plusieurs téléphones comptent ensemble. Annuler retire seulement sa propre
  // part des compteurs (différence), sans effacer celle des autres.
  if (target.inventaires) target = { ...target, inventaires: compteursInventaire(target.inventaires, expected.inventaires ?? {}) };
  // Un congélateur ne peut pas disparaître (annuler sa création, rétablir son retrait) s'il contient des produits.
  for (const [key, row] of Object.entries(target.congelateurs ?? {})) {
    if (row !== null && !row.masque) continue;
    const id = Number(key);
    const cible = target.congelateur ?? {};
    const actuels = db().prepare(`SELECT id FROM congelateur WHERE congelateur_id = ?`).all(id).map((r) => String(r.id));
    const restent = actuels.filter((pid) => !(pid in cible)).length
      + Object.values(cible).filter((r) => r !== null && r.congelateur_id === id).length;
    if (restent > 0) throw new HttpError(409, 'Ce congélateur contient des produits : déplacez-les d\'abord.');
  }
  for (const [table, rows] of Object.entries(target)) {
    for (const [key, row] of Object.entries(rows)) {
      writeRow(table, table === 'reglages' ? key : Number(key), row);
    }
  }
}

export function undo(device) {
  return db().transaction(() => {
    const e = db().prepare(`SELECT * FROM journal WHERE appareil = ? AND annule = 0 ORDER BY id DESC LIMIT 1`).get(device);
    if (!e) throw new HttpError(400, 'Rien à annuler.');
    if (e.le < limiteFenetre()) {
      throw new HttpError(400, `Rien à annuler depuis ${UNDO_FENETRE_MIN} minutes. Pour une erreur plus ancienne : Historique → « Remettre », ou la fiche du produit.`);
    }
    applyState(JSON.parse(e.avant), JSON.parse(e.apres));
    db().prepare(`UPDATE journal SET annule = 1, annule_le = ? WHERE id = ?`).run(nowParis(), e.id);
    return { ok: true, libelle: e.libelle };
  })();
}

export function redo(device) {
  return db().transaction(() => {
    const e = db().prepare(`SELECT * FROM journal WHERE appareil = ? AND annule = 1 ORDER BY id ASC LIMIT 1`).get(device);
    if (!e) throw new HttpError(400, 'Rien à rétablir.');
    if (!e.annule_le || e.annule_le < limiteFenetre()) throw new HttpError(400, `Rien à rétablir depuis ${UNDO_FENETRE_MIN} minutes.`);
    applyState(JSON.parse(e.apres), JSON.parse(e.avant));
    db().prepare(`UPDATE journal SET annule = 0 WHERE id = ?`).run(e.id);
    return { ok: true, libelle: e.libelle };
  })();
}

export function undoInfoPublic(device) { return undoInfo(device); }

function undoInfo(device) {
  const limite = limiteFenetre();
  const u = db().prepare(`SELECT libelle, le FROM journal WHERE appareil = ? AND annule = 0 ORDER BY id DESC LIMIT 1`).get(device);
  const r = db().prepare(`SELECT libelle, annule_le FROM journal WHERE appareil = ? AND annule = 1 ORDER BY id ASC LIMIT 1`).get(device);
  const peutAnnuler = !!u && u.le >= limite;
  const peutRetablir = !!r && !!r.annule_le && r.annule_le >= limite;
  return {
    canUndo: peutAnnuler, canRedo: peutRetablir,
    undoLabel: peutAnnuler ? u.libelle : null, redoLabel: peutRetablir ? r.libelle : null,
    fenetre_min: UNDO_FENETRE_MIN,
  };
}

// ---------- Lecture ----------

/**
 * Identifiant de la base : change à chaque restauration et remise à zéro. Une coche de courses
 * gardée sur un téléphone sans réseau porte cet identifiant : si la base a été remplacée entre-temps,
 * la coche est refusée au lieu de tomber sur un autre article (les numéros repartent de la sauvegarde).
 */
export function baseId() {
  return getReglages().base_id ?? nouvelleBaseId();
}
export function nouvelleBaseId() {
  const v = globalThis.crypto.randomUUID();
  db().prepare(`INSERT OR REPLACE INTO reglages (cle, valeur) VALUES ('base_id', ?)`).run(v);
  return v;
}

export function getReglages() {
  const rows = db().prepare(`SELECT cle, valeur FROM reglages`).all();
  return Object.fromEntries(rows.map((r) => [r.cle, r.valeur]));
}

export function categories() {
  // « À classer » en dernier : l'interface ne la montre que si un produit y est.
  return db().prepare(`SELECT * FROM categories ORDER BY id = ${CATEGORIE_A_CLASSER}, id`).all();
}

function categorieOrThrow(id) {
  const c = db().prepare(`SELECT * FROM categories WHERE id = ?`).get(id);
  if (!c) throw new HttpError(400, 'Catégorie inconnue.');
  return c;
}

/** Congélateurs visibles (non retirés), dans l'ordre, avec le nombre de produits rangés. */
export function congelateurs() {
  return db().prepare(`SELECT f.id, f.nom, f.ordre,
      (SELECT COUNT(*) FROM congelateur g WHERE g.congelateur_id = f.id) AS produits
    FROM congelateurs f WHERE f.masque = 0 ORDER BY f.ordre, f.id`).all();
}

/** Congélateur d'un ajout : celui demandé s'il existe (et n'est pas retiré), sinon le premier. */
function congelateurOrThrow(id) {
  if (id === undefined || id === null || id === '') {
    const first = db().prepare(`SELECT * FROM congelateurs WHERE masque = 0 ORDER BY ordre, id LIMIT 1`).get();
    if (!first) throw new HttpError(400, 'Aucun congélateur : créez-en un dans Réglages.');
    return first;
  }
  const f = db().prepare(`SELECT * FROM congelateurs WHERE id = ? AND masque = 0`).get(Number(id));
  if (!f) throw new HttpError(400, 'Congélateur inconnu.');
  return f;
}

export function stock() {
  const today = todayParis();
  const seuil = Number(getReglages().seuil_alerte_jours ?? 30);
  const cats = Object.fromEntries(categories().map((c) => [c.id, c]));
  const perso = dureesPerso();
  return db().prepare(`SELECT * FROM congelateur`).all()
    .map((i) => {
      const d = dureePaquet(i, cats[i.categorie_id].duree_mois, perso); // paquet acheté surgelé, choisie, du produit, sinon de la catégorie
      return { ...enrichir(i, d.mois, today, seuil), duree_source: d.source, duree_fourchette: d.fourchette };
    })
    .sort((a, b) => a.date_limite.localeCompare(b.date_limite) || a.produit.localeCompare(b.produit, 'fr'));
}

export function habituels() {
  const out = {};
  for (const c of categories()) {
    const freq = db().prepare(`
      SELECT produit, SUM(n) AS n FROM (
        SELECT produit, COUNT(*) AS n FROM congelateur WHERE categorie_id = ? GROUP BY produit
        UNION ALL
        SELECT produit, COUNT(*) AS n FROM archives WHERE categorie_id = ? AND statut = 'sorti' GROUP BY produit
      ) GROUP BY produit ORDER BY n DESC, produit`).all(c.id, c.id).map((r) => r.produit);
    const merged = [...freq];
    for (const p of HABITUELS_DEFAUT[c.id] ?? []) {
      if (!merged.some((m) => m.toLowerCase() === p.toLowerCase())) merged.push(p);
    }
    out[c.id] = merged.slice(0, 12);
  }
  return out;
}

/**
 * Produits habituels toutes catégories confondues (D-042) : première vue du panneau d'ajout, pour ajouter en 3 touches
 * quelle que soit la catégorie. Les plus fréquents du foyer, complétés par les propositions de départ, une par catégorie
 * à tour de rôle.
 */
export function habituelsTous(limite = 12) {
  const out = [];
  const vus = new Set();
  const ajoute = (produit, categorie_id) => {
    const k = normaliserNom(produit);
    if (out.length < limite && !vus.has(k)) { vus.add(k); out.push({ produit, categorie_id }); }
  };
  for (const r of db().prepare(`
    SELECT produit, categorie_id, SUM(n) AS n FROM (
      SELECT produit, categorie_id, COUNT(*) AS n FROM congelateur GROUP BY produit, categorie_id
      UNION ALL
      SELECT produit, categorie_id, COUNT(*) AS n FROM archives WHERE statut = 'sorti' GROUP BY produit, categorie_id
    ) GROUP BY produit, categorie_id ORDER BY n DESC, produit LIMIT 60`).all()) ajoute(r.produit, r.categorie_id);
  const defauts = Object.entries(HABITUELS_DEFAUT);
  for (let k = 0; k < 12; k++) for (const [id, l] of defauts) if (l[k]) ajoute(l[k], Number(id));
  return out;
}

function inventaireInfo() {
  const r = getReglages();
  const enCours = db().prepare(`SELECT * FROM inventaires WHERE fin IS NULL ORDER BY id DESC LIMIT 1`).get() ?? null;
  const dernier = db().prepare(`SELECT fin FROM inventaires WHERE fin IS NOT NULL ORDER BY fin DESC LIMIT 1`).get()?.fin ?? null;
  const rappelMois = Number(r.inventaire_rappel_mois ?? 3);
  const today = todayParis();
  const reference = dernier ? dernier.slice(0, 10) : (r.installe_le ?? today).slice(0, 10);
  const rappel = rappelMois > 0 && !enCours && addMonths(reference, rappelMois) <= today;
  let progression = null;
  let ecarts = [];
  if (enCours) {
    // Paquets notés absents pendant cette vérification : si on les retrouve ailleurs, elles reviennent avec leur date (D-039).
    ecarts = db().prepare(`SELECT id, produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, congelateur_id FROM archives
      WHERE motif = 'écart inventaire' AND statut = 'sorti' AND sorti_le >= ? ORDER BY id DESC`).all(enCours.debut);
    const total = db().prepare(`SELECT COUNT(*) AS n FROM congelateur`).get().n;
    const faits = db().prepare(`SELECT COUNT(*) AS n FROM congelateur WHERE verifie_le >= ?`).get(enCours.debut).n;
    progression = { total, faits };
  }
  return { enCours, dernier, rappel, progression, ecarts };
}

/** Délai sans sauvegarde réussie au-delà duquel on alerte : 48 h (quotidienne), 8 jours (hebdomadaire). */
export function delaiAlerteSauvegarde(frequence) {
  return frequence === 'semaine'
    ? { ms: 8 * 24 * 3600 * 1000, texte: '8 jours' }
    : { ms: 48 * 3600 * 1000, texte: '48 h' };
}

function sauvegardeInfo() {
  const r = getReglages();
  const lastOk = db().prepare(`SELECT le FROM journal_sauvegardes WHERE resultat = 'ok' AND declenchement != 'restauration'
    AND destination != 'ordinateur' ORDER BY id DESC LIMIT 1`).get()?.le ?? null; // une copie sur l'ordinateur ne remplace pas la sauvegarde planifiée
  // Chaque destination active est vérifiée séparément : un succès Nextcloud ne masque pas un échec local.
  const destinations = [['local', r.local_actif === '1', 'locale'], ['nextcloud', r.nextcloud_actif === '1', 'Nextcloud']];
  for (const [dest, actif, nom] of destinations) {
    if (!actif) continue;
    const last = db().prepare(`SELECT * FROM journal_sauvegardes WHERE destination = ? AND declenchement != 'restauration'
      ORDER BY id DESC LIMIT 1`).get(dest);
    if (last?.resultat === 'echec') {
      return { alerte: true, message: `Échec de la sauvegarde ${nom} : ${last.message ?? 'erreur inconnue'}`, derniere: lastOk };
    }
  }
  if (r.sauvegarde_auto === '1') {
    const ref = lastOk ?? r.installe_le;
    const delai = delaiAlerteSauvegarde(r.sauvegarde_frequence);
    if (ref && (Date.now() - Date.parse(ref)) > delai.ms) {
      return { alerte: true, message: `Aucune sauvegarde réussie depuis plus de ${delai.texte}.`, derniere: lastOk };
    }
  }
  return { alerte: false, message: null, derniere: lastOk };
}

export function state(device, version) {
  const items = stock();
  const r = getReglages();
  const tuiles = { depasse: 0, bientot: 0, ok: 0 };
  for (const i of items) tuiles[i.statut]++;
  return {
    version,
    today: todayParis(),
    categories: categories(),
    historique_a_classer: !!db().prepare(`SELECT 1 FROM archives WHERE categorie_id = ${CATEGORIE_A_CLASSER} LIMIT 1`).get(),
    congelateurs: congelateurs(),
    stock: items,
    tuiles,
    habituels: habituels(),
    habituels_tous: habituelsTous(),
    reglages: { seuil_alerte_jours: Number(r.seuil_alerte_jours), inventaire_rappel_mois: Number(r.inventaire_rappel_mois) },
    undo: undoInfo(device),
    sauvegarde: sauvegardeInfo(),
    inventaire: inventaireInfo(),
    courses: coursesInfo(),
    courses_memoire: coursesMemoire(),
    durees_perso: dureesPerso(),
    base_id: baseId(),
  };
}

// ---------- Durées choisies par le foyer (D-038) ----------
// Facultatif : sans choix, la durée conseillée (produit, sinon catégorie) s'applique. Un choix vaut pour ce produit,
// dans cette catégorie, pour tous ses paquets et les ajouts suivants. Réglage `durees_perso` : { « cat|nom » : mois }.

export function dureesPerso() {
  try { return JSON.parse(getReglages().durees_perso || '{}') ?? {}; } catch { return {}; }
}

function moisValide(m) {
  if (m === null || m === undefined || m === '') return null;
  const n = Number(m);
  if (!Number.isInteger(n) || n < 1 || n > 24) throw new HttpError(400, 'Durée invalide (1 à 24 mois).');
  return n;
}

/** Retient (ou oublie, si mois = null ou = conseil) la durée choisie pour ce produit. */
function fixerDureePerso(ctx, produit, categorie, mois) {
  const perso = dureesPerso();
  const cle = cleDureePerso(produit, categorie.id);
  const conseil = dureeConservation(produit, categorie.id, categorie.duree_mois).mois;
  const avant = perso[cle] ?? null;
  if (mois === null || mois === conseil) delete perso[cle]; else perso[cle] = mois;
  if ((perso[cle] ?? null) !== avant) setReglage(ctx, 'durees_perso', JSON.stringify(perso));
}

export function changerDuree(device, body = {}) {
  const produit = cleanName(body.produit);
  const categorie = categorieOrThrow(Number(body.categorie_id));
  const mois = moisValide(body.duree_mois);
  return mutate(device, 'reglage', `Durée : ${produit}, ${mois ? `${mois} mois` : 'conseil'}`, (ctx) => {
    fixerDureePerso(ctx, produit, categorie, mois);
    return { duree: dureeConservation(produit, categorie.id, categorie.duree_mois, dureesPerso()) };
  });
}

// ---------- Congélateur ----------

function cleanName(s) {
  const t = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!t) throw new HttpError(400, 'Le nom du produit est vide.');
  if (t.length > 60) throw new HttpError(400, 'Nom du produit trop long (60 caractères maximum).');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** AAAA-MM-JJ et date réelle : Date.parse accepte « 2026-02-31 » (qu'il change en 3 mars), pas nous. */
function dateValide(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

function checkDate(d) {
  if (!dateValide(d)) throw new HttpError(400, 'Date invalide.');
  if (d > todayParis()) throw new HttpError(400, 'La date de congélation ne peut pas être dans le futur.');
  return d;
}

function itemOrThrow(id) {
  const i = readRow('congelateur', Number(id));
  if (!i) throw new HttpError(404, "Ce produit n'est plus dans le congélateur.");
  return i;
}

function insertItem(ctx, { produit, categorie_id, quantite, congele_le, poids_g = null, surgele_mois = null, verifie_le = null, congelateur_id }) {
  // Même produit, même date, même poids de paquet, même origine (surgelé ou maison) et même congélateur : on ajoute au même lot.
  const existing = db().prepare(`SELECT * FROM congelateur WHERE lower(produit) = lower(?) AND categorie_id = ?
    AND congele_le = ? AND prolongation_mois = 0 AND poids_g IS ? AND surgele_mois IS ? AND congelateur_id = ?`).get(produit, categorie_id, congele_le, poids_g, surgele_mois, congelateur_id);
  if (existing) {
    ctx.touch('congelateur', existing.id);
    db().prepare(`UPDATE congelateur SET quantite = quantite + ?, verifie_le = COALESCE(?, verifie_le) WHERE id = ?`)
      .run(quantite, verifie_le, existing.id);
    return existing.id;
  }
  const info = db().prepare(`INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, ajoute_le, verifie_le, congelateur_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, nowParis(), verifie_le, congelateur_id);
  const id = Number(info.lastInsertRowid);
  ctx.touchNew('congelateur', id);
  return id;
}

/** Poids facultatif d'un paquet, en grammes : vide = non renseigné. */
function checkPoids(v) {
  if (v === undefined || v === null || v === '') return null;
  const g = Number(v);
  if (!Number.isInteger(g) || g < 1 || g > 20000) throw new HttpError(400, 'Poids invalide (1 g à 20 kg).');
  return g;
}

export function addItem(device, body) {
  const produit = cleanName(body.produit);
  const categorie = categorieOrThrow(Number(body.categorie_id));
  const categorie_id = categorie.id;
  const quantite = Math.max(1, Math.min(99, parseInt(body.quantite ?? 1, 10) || 1));
  const congele_le = checkDate(body.congele_le ?? todayParis());
  const poids_g = checkPoids(body.poids_g);
  const surgele_mois = moisValide(body.surgele_mois); // acheté surgelé (D-040) : vaut pour ce paquet seulement
  const congelateur_id = congelateurOrThrow(body.congelateur_id).id;
  const inv = body.inventaire ? inventaireInfo().enCours : null;
  // Durée choisie à l'ajout (facultative, D-038) : retenue pour ce produit, dans la même action (un seul « Annuler »).
  const duree = body.duree_mois === undefined ? undefined : moisValide(body.duree_mois);
  return mutate(device, 'ajout', `Ajout ${produit}`, (ctx) => {
    if (duree !== undefined) fixerDureePerso(ctx, produit, categorie, duree);
    const id = insertItem(ctx, { produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, congelateur_id, verifie_le: inv ? nowParis() : null });
    if (inv) {
      ctx.touch('inventaires', inv.id);
      db().prepare(`UPDATE inventaires SET ajoutes = ajoutes + 1 WHERE id = ?`).run(inv.id);
    }
    return { id };
  });
}

export function updateItem(device, id, body) {
  const item = itemOrThrow(id);
  // Quantité corrigée d'après un écran qui n'est plus à jour : refusée, sinon un paquet sorti ailleurs reviendrait (D-039).
  if (body.quantite !== undefined && body.quantite_vue !== undefined && Number(body.quantite_vue) !== item.quantite) {
    throw new HttpError(409, `Un autre téléphone a changé la quantité entre-temps : il en reste ${item.quantite}. Rien n'a été modifié, vérifiez puis recommencez.`);
  }
  const next = { ...item };
  if (body.produit !== undefined) next.produit = cleanName(body.produit);
  if (body.categorie_id !== undefined) next.categorie_id = categorieOrThrow(Number(body.categorie_id)).id;
  if (body.congele_le !== undefined) next.congele_le = checkDate(body.congele_le);
  if (body.poids_g !== undefined) next.poids_g = checkPoids(body.poids_g);
  if (body.surgele_mois !== undefined) next.surgele_mois = moisValide(body.surgele_mois);
  let deplace = null;
  if (body.congelateur_id !== undefined) {
    const f = congelateurOrThrow(body.congelateur_id);
    if (f.id !== item.congelateur_id) deplace = f;
    next.congelateur_id = f.id;
  }
  if (body.quantite !== undefined) {
    const q = parseInt(body.quantite, 10);
    if (!(q >= 1 && q <= 99)) throw new HttpError(400, 'Quantité invalide (1 à 99). Pour sortir un produit, utilisez « Sortir ».');
    next.quantite = q;
  }
  const libelle = deplace ? `${next.produit} → ${deplace.nom}` : `Modification ${next.produit}`;
  return mutate(device, deplace ? 'deplacement' : 'modification', libelle, (ctx) => {
    ctx.touch('congelateur', item.id);
    db().prepare(`UPDATE congelateur SET produit = ?, categorie_id = ?, congele_le = ?, quantite = ?, poids_g = ?, surgele_mois = ?, congelateur_id = ? WHERE id = ?`)
      .run(next.produit, next.categorie_id, next.congele_le, next.quantite, next.poids_g ?? null, next.surgele_mois ?? null, next.congelateur_id, item.id);
    return { id: item.id };
  });
}

const MOTIFS = ['consommé', 'jeté', 'écart inventaire'];

function sortirItem(ctx, item, quantite, motif) {
  ctx.touch('congelateur', item.id);
  const q = Math.min(quantite, item.quantite);
  if (q >= item.quantite) {
    db().prepare(`DELETE FROM congelateur WHERE id = ?`).run(item.id);
  } else {
    db().prepare(`UPDATE congelateur SET quantite = quantite - ? WHERE id = ?`).run(q, item.id);
  }
  const info = db().prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, sorti_le, motif, congelateur_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(item.produit, item.categorie_id, q, item.congele_le, item.poids_g ?? null, item.surgele_mois ?? null, nowParis(), motif, item.congelateur_id);
  ctx.touchNew('archives', Number(info.lastInsertRowid));
  return q;
}

export function sortie(device, id, body = {}) {
  const item = itemOrThrow(id);
  const motif = body.motif ?? 'consommé';
  if (!MOTIFS.slice(0, 2).includes(motif)) throw new HttpError(400, 'Motif invalide.');
  if (body.grammes !== undefined) return sortiePartielle(device, item, body.grammes, motif);
  const quantite = body.quantite === 'tout' ? item.quantite : Math.max(1, parseInt(body.quantite ?? 1, 10) || 1);
  const verbe = motif === 'jeté' ? 'Jeté' : 'Sorti';
  const r = mutate(device, 'sortie', `${verbe} ${item.produit}`, (ctx) => ({ quantite: sortirItem(ctx, item, quantite, motif) }));
  // Dernier paquet sorti : l'interface propose « Ajouter à la liste de courses » (D-032).
  return { ...r, ...resteEtListe(item.produit), fait_maison: faitMaison(item.produit, item.categorie_id) };
}

function resteEtListe(produit) {
  const reste = db().prepare(`SELECT COALESCE(SUM(quantite), 0) AS n FROM congelateur WHERE lower(produit) = lower(?)`).get(produit).n;
  const surListe = !!db().prepare(`SELECT 1 FROM courses WHERE lower(produit) = lower(?) AND etat IN ('a_acheter', 'caddie')`).get(produit);
  return { reste, sur_liste: surListe };
}

/**
 * Sortir une partie d'un paquet (ex. 200 g d'un sachet de 500 g) : l'historique reçoit 1 paquet de 200 g,
 * et il reste un paquet entamé de 300 g, avec sa date d'origine. S'il y avait plusieurs paquets,
 * un seul est entamé : il passe sur sa propre ligne. Seulement si le poids du paquet est connu.
 */
function sortiePartielle(device, item, grammes, motif) {
  if (!item.poids_g) throw new HttpError(400, "Poids du paquet inconnu : indiquez-le d'abord (« Corriger »).");
  const g = Number(grammes);
  if (!Number.isInteger(g) || g < 1) throw new HttpError(400, 'Quantité en grammes invalide.');
  if (g >= item.poids_g) throw new HttpError(400, `Le paquet fait ${item.poids_g} g : pour tout sortir, utilisez « Sortir 1 ».`);
  const reste = item.poids_g - g;
  return mutate(device, 'sortie', `Sorti ${g} g ${item.produit}`, (ctx) => {
    ctx.touch('congelateur', item.id);
    let resteId = item.id;
    if (item.quantite > 1) {
      db().prepare(`UPDATE congelateur SET quantite = quantite - 1 WHERE id = ?`).run(item.id);
      const info = db().prepare(`INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, prolongation_mois, verifie_le, ajoute_le, poids_g, surgele_mois, congelateur_id)
        VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).run(item.produit, item.categorie_id, item.congele_le, item.prolongation_mois, item.verifie_le, item.ajoute_le, reste, item.surgele_mois ?? null, item.congelateur_id);
      resteId = Number(info.lastInsertRowid);
      ctx.touchNew('congelateur', resteId);
    } else {
      db().prepare(`UPDATE congelateur SET poids_g = ? WHERE id = ?`).run(reste, item.id);
    }
    // « partie » : ne compte pas dans le Bilan, le paquet y comptera pour 1 à sa dernière sortie (D-042).
    const info = db().prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, sorti_le, motif, congelateur_id, partie)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, 1)`).run(item.produit, item.categorie_id, item.congele_le, g, item.surgele_mois ?? null, nowParis(), motif, item.congelateur_id);
    ctx.touchNew('archives', Number(info.lastInsertRowid));
    return { grammes: g, reste_g: reste, id: resteId };
  });
}

const nProduits = (n) => `${n} produit${n > 1 ? 's' : ''}`;

/** Parmi `ids`, les produits encore rangés dans le congélateur `de` (sans doublon). 409 s'il n'en reste aucun. */
function encoreDans(ids, de) {
  const items = [...new Set(ids)].map((id) => readRow('congelateur', id)).filter((i) => i && i.congelateur_id === Number(de));
  if (!items.length) throw new HttpError(409, "Ces produits ne sont plus dans ce congélateur : quelqu'un s'en est déjà occupé.");
  return items;
}

/** Déplace plusieurs produits d'un congélateur à un autre, en une seule action annulable : panne, dégivrage (D-043). */
export function deplacerGroupe(device, body = {}) {
  const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
  if (!ids.length) throw new HttpError(400, 'Aucun produit sélectionné.');
  if (!body.congelateur_id) throw new HttpError(400, 'Choisissez où ranger les produits.');
  const vers = congelateurOrThrow(body.congelateur_id);
  if (vers.id === Number(body.de)) throw new HttpError(400, 'Choisissez un autre congélateur.');
  const items = encoreDans(ids, body.de);
  return mutate(device, 'deplacement', `${nProduits(items.length)} → ${vers.nom}`, (ctx) => {
    for (const item of items) {
      ctx.touch('congelateur', item.id);
      db().prepare(`UPDATE congelateur SET congelateur_id = ? WHERE id = ?`).run(vers.id, item.id);
    }
    return { traites: items.length };
  });
}

export function sortieGroupee(device, body = {}) {
  const motif = body.motif ?? 'consommé';
  if (!MOTIFS.slice(0, 2).includes(motif)) throw new HttpError(400, 'Motif invalide.');
  const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
  if (!ids.length) throw new HttpError(400, 'Aucun produit sélectionné.');
  // `de` : congélateur que l'on vide (D-043). Un produit déjà déplacé par un autre téléphone n'est ni sorti ni jeté.
  const sortis = body.de === undefined ? ids.map((id) => readRow('congelateur', id)).filter(Boolean) : encoreDans(ids, body.de);
  const r = mutate(device, 'sortie', `${motif === 'jeté' ? 'Jeté' : 'Sorti'} ${nProduits(sortis.length)}`, (ctx) => {
    for (const item of sortis) sortirItem(ctx, item, item.quantite, motif);
    return { traites: sortis.length };
  });
  // Comme pour une sortie seule : les derniers paquets consommés sont proposés pour la liste de courses (D-032).
  const derniers = [];
  if (motif === 'consommé') {
    for (const it of sortis) {
      const { reste, sur_liste } = resteEtListe(it.produit);
      if (reste === 0 && !sur_liste && !faitMaison(it.produit, it.categorie_id) && !derniers.some((d) => d.produit.toLowerCase() === it.produit.toLowerCase())) {
        derniers.push({ produit: it.produit, categorie_id: it.categorie_id });
      }
    }
  }
  return { ...r, derniers };
}

export function prolonger(device, id, body = {}) {
  const item = itemOrThrow(id);
  const mois = Math.max(1, Math.min(12, parseInt(body.mois ?? 1, 10) || 1));
  return mutate(device, 'prolongation', `+${mois} mois ${item.produit}`, (ctx) => {
    ctx.touch('congelateur', item.id);
    db().prepare(`UPDATE congelateur SET prolongation_mois = prolongation_mois + ? WHERE id = ?`).run(mois, item.id);
    return { id: item.id };
  });
}

// ---------- Archives ----------

export function archives(q = {}) {
  const where = [`a.statut = 'sorti'`];
  const args = [];
  if (q.categorie_id) { where.push('a.categorie_id = ?'); args.push(Number(q.categorie_id)); }
  if (q.congelateur_id) { where.push('a.congelateur_id = ?'); args.push(Number(q.congelateur_id)); }
  if (q.depuis) { where.push('a.sorti_le >= ?'); args.push(String(q.depuis)); }
  if (q.jusqu) { where.push('a.sorti_le < ?'); args.push(addMonths(String(q.jusqu), 0) + 'T99'); }
  if (q.motif) { where.push('a.motif = ?'); args.push(String(q.motif)); }
  // « tout » : sans limite (export CSV). Sinon 200 par défaut, 5000 au plus (affichage) ;
  // `offset` pour les pages suivantes (« Voir les sorties plus anciennes ») : aucune sortie hors de portée.
  const limit = q.limit === 'tout' ? -1 : Math.min(5000, parseInt(q.limit ?? 200, 10) || 200);
  const offset = Math.max(0, parseInt(q.offset ?? 0, 10) || 0);
  return db().prepare(`SELECT a.*, c.nom AS categorie, c.icone, f.nom AS congelateur,
      CAST(julianday(substr(a.sorti_le,1,10)) - julianday(a.congele_le) AS INTEGER) AS jours_au_congelateur
    FROM archives a JOIN categories c ON c.id = a.categorie_id
    LEFT JOIN congelateurs f ON f.id = a.congelateur_id
    WHERE ${where.join(' AND ')} ORDER BY a.sorti_le DESC, a.id DESC LIMIT ${limit} OFFSET ${offset}`).all(...args);
}

export function restaurer(device, id) {
  const a = readRow('archives', Number(id));
  if (!a) throw new HttpError(404, 'Archive introuvable.');
  if (a.statut !== 'sorti') throw new HttpError(400, 'Cette sortie a déjà été restaurée.');
  const origine = db().prepare(`SELECT id FROM congelateurs WHERE id = ? AND masque = 0`).get(a.congelateur_id ?? -1);
  const congelateur_id = origine?.id ?? congelateurOrThrow().id; // congélateur d'origine, ou le premier s'il a été retiré
  return mutate(device, 'restauration', `Restauration ${a.produit}`, (ctx) => {
    ctx.touch('archives', a.id);
    db().prepare(`UPDATE archives SET statut = 'restauré' WHERE id = ?`).run(a.id);
    const itemId = insertItem(ctx, { produit: a.produit, categorie_id: a.categorie_id, quantite: a.quantite, congele_le: a.congele_le, poids_g: a.poids_g ?? null, surgele_mois: a.surgele_mois ?? null, congelateur_id });
    return { id: itemId };
  });
}

/**
 * Supprime une sortie de l'historique (erreur de saisie) SANS remettre le produit au congélateur.
 * La ligne n'est jamais effacée : elle passe en statut « supprimé » (hors historique et hors KPI),
 * et l'action s'annule comme les autres.
 */
export function supprimerArchive(device, id) {
  const a = readRow('archives', Number(id));
  if (!a) throw new HttpError(404, 'Archive introuvable.');
  if (a.statut !== 'sorti') throw new HttpError(400, "Cette ligne n'est plus dans l'historique.");
  return mutate(device, 'suppression', `Suppression ${a.produit}`, (ctx) => {
    ctx.touch('archives', a.id);
    db().prepare(`UPDATE archives SET statut = 'supprimé' WHERE id = ?`).run(a.id);
  });
}

/**
 * « Plutôt jeté » / « Plutôt mangé » : corrige le motif d'une sortie, sans toucher au stock (D-042).
 * Pas pour un produit absent à la vérification, ni pour une partie de paquet (elle ne compte pas dans le Bilan).
 */
export function changerMotif(device, id, body = {}) {
  const a = readRow('archives', Number(id));
  if (!a) throw new HttpError(404, 'Archive introuvable.');
  const deux = MOTIFS.slice(0, 2);
  if (!deux.includes(body.motif)) throw new HttpError(400, 'Motif invalide.');
  if (a.statut !== 'sorti') throw new HttpError(400, "Cette ligne n'est plus dans l'historique.");
  if (!deux.includes(a.motif) || a.partie) throw new HttpError(400, 'Le motif de cette ligne ne se change pas.');
  if (a.motif === body.motif) return { inchange: true };
  return mutate(device, 'motif', `${body.motif === 'jeté' ? 'Plutôt jeté' : 'Plutôt mangé'} : ${a.produit}`, (ctx) => {
    ctx.touch('archives', a.id);
    db().prepare(`UPDATE archives SET motif = ? WHERE id = ?`).run(body.motif, a.id);
  });
}

/**
 * Remise à zéro : vide le congélateur, l'historique, les inventaires et la pile annuler / rétablir.
 * Garde les catégories, les réglages et le suivi des sauvegardes. Seule action qui efface vraiment
 * des archives (D-022) : l'appelant DOIT avoir fait une sauvegarde réussie juste avant.
 */
export function remiseAZero() {
  const n = db().transaction(() => {
    const produits = db().prepare('DELETE FROM congelateur').run().changes;
    const archives = db().prepare('DELETE FROM archives').run().changes;
    db().prepare('DELETE FROM inventaires').run();
    db().prepare('DELETE FROM courses').run();
    nouvelleBaseId();
    db().prepare('DELETE FROM journal').run();
    return { produits, archives };
  })();
  db().pragma('wal_checkpoint(TRUNCATE)');
  return n;
}

// ---------- Liste de courses (D-032) ----------

const COURSE_ETATS_ACTIFS = `('a_acheter', 'caddie')`;

function courseOrThrow(id) {
  const c = readRow('courses', Number(id));
  if (!c || !['a_acheter', 'caddie'].includes(c.etat)) throw new HttpError(404, "Cet article n'est plus sur la liste.");
  return c;
}

/**
 * Un plat préparé est considéré fait maison, donc jamais proposé d'office aux courses, sauf s'il a déjà été acheté :
 * par la liste de courses, ou noté « Acheté surgelé » (D-041). On peut toujours l'ajouter soi-même à la liste.
 */
function faitMaison(produit, categorie_id, achetes = nomsAchetes()) {
  return categorie_id === CATEGORIE_PLATS && !achetes.has(normaliserNom(produit));
}
function nomsAchetes() {
  return new Set(db().prepare(`SELECT produit FROM courses WHERE etat = 'achete'
    UNION SELECT produit FROM archives WHERE surgele_mois IS NOT NULL AND statut = 'sorti'
    UNION SELECT produit FROM congelateur WHERE surgele_mois IS NOT NULL`).all().map((r) => normaliserNom(r.produit)));
}

/**
 * Mémoire de la liste (D-041) : tout article déjà mis sur la liste et pas retiré, pour le reproposer. Du plus souvent au
 * moins souvent ajouté depuis un an, puis du plus récent. La dernière rubrique et la dernière écriture l'emportent.
 * Un article tapé par erreur puis retiré (ou annulé) n'est pas retenu.
 */
export function coursesMemoire(limite = 200) {
  const unAn = addMonths(todayParis(), -12);
  const m = new Map();
  for (const c of db().prepare(`SELECT produit, categorie_id, rayon, ajoute_le FROM courses WHERE etat != 'retire' ORDER BY ajoute_le, id`).all()) {
    const k = normaliserNom(c.produit) || c.produit;
    const fois = (m.get(k)?.fois ?? 0) + (c.ajoute_le >= unAn ? 1 : 0);
    m.set(k, { produit: c.produit, categorie_id: c.categorie_id, rayon: c.rayon ?? A_CLASSER.id, fois, le: c.ajoute_le });
  }
  return [...m.values()].sort((a, b) => b.fois - a.fois || b.le.localeCompare(a.le)).slice(0, limite)
    .map(({ le, ...a }) => a);
}

/**
 * Suggestions : ce que le foyer consomme souvent (au moins 2 fois en 6 mois) et qui manque
 * au congélateur (« fini ») ou presque (1 paquet, consommé au moins 3 fois). Pas ce qui est déjà sur la liste.
 */
export function suggestionsCourses(limite = 6) {
  const depuis = addMonths(todayParis(), -6);
  const rows = db().prepare(`
    SELECT a.produit, a.categorie_id, COUNT(*) AS n,
      (SELECT COALESCE(SUM(c.quantite), 0) FROM congelateur c WHERE lower(c.produit) = lower(a.produit)) AS reste
    FROM archives a
    WHERE a.statut = 'sorti' AND a.motif = 'consommé' AND a.partie IS NULL AND a.sorti_le >= ?
      AND NOT EXISTS (SELECT 1 FROM courses l WHERE lower(l.produit) = lower(a.produit) AND l.etat IN ${COURSE_ETATS_ACTIFS})
    GROUP BY lower(a.produit)
    HAVING n >= 2
    ORDER BY n DESC, a.produit`).all(depuis);
  const achetes = nomsAchetes();
  return rows
    .filter((r) => (r.reste === 0 || (r.reste === 1 && r.n >= 3)) && !faitMaison(r.produit, r.categorie_id, achetes))
    .slice(0, limite)
    .map((r) => ({ produit: r.produit, categorie_id: r.categorie_id, raison: r.reste === 0 ? 'fini' : 'presque', consommations: r.n }));
}

/** Ce qui est au congélateur, par nom (sans majuscules, accents ni pluriel) : paquets et congélateurs. */
function stockParNom() {
  const m = new Map();
  for (const r of db().prepare(`SELECT c.produit, c.quantite, g.nom AS lieu FROM congelateur c LEFT JOIN congelateurs g ON g.id = c.congelateur_id ORDER BY g.ordre, g.id`).all()) {
    const k = normaliserNom(r.produit);
    const e = m.get(k) ?? { portions: 0, lieux: [] };
    e.portions += r.quantite;
    if (r.lieu && !e.lieux.includes(r.lieu)) e.lieux.push(r.lieu);
    m.set(k, e);
  }
  return m;
}

/** Déjà au congélateur ? (D-036) null si non, ou si l'on a choisi « Garder » (acheter quand même). */
function auCongelateur(c, stock = stockParNom()) {
  return c.garder ? null : (stock.get(normaliserNom(c.produit)) ?? null);
}

function rayonValide(r) {
  if (r === undefined || r === null || r === '' || r === 'autres') return null; // « autres » : page ouverte avant la mise à jour
  if (!RAYON_IDS.includes(r)) throw new HttpError(400, 'Rubrique inconnue.');
  return r;
}

/** Catégorie où le foyer range ce produit au congélateur (la dernière), ou null. */
function categorieDejaRangee(produit) {
  const n = normaliserNom(produit);
  const lignes = db().prepare(`SELECT produit, categorie_id FROM congelateur WHERE categorie_id != ${CATEGORIE_A_CLASSER} GROUP BY produit, categorie_id
    UNION ALL SELECT * FROM (SELECT produit, categorie_id FROM archives WHERE statut = 'sorti' AND categorie_id != ${CATEGORIE_A_CLASSER} GROUP BY produit, categorie_id ORDER BY MAX(id) DESC)`).all();
  return lignes.find((l) => normaliserNom(l.produit) === n)?.categorie_id ?? null;
}
const HABITUELS_LISTE = Object.entries(HABITUELS_DEFAUT).flatMap(([id, l]) => l.map((produit) => ({ produit, categorie_id: Number(id) })));

/**
 * Classe un article (D-044). Rubrique : celle demandée, sinon la dernière choisie par le foyer pour ce nom, sinon d'après le nom.
 * Catégorie du congélateur : celle demandée, sinon déduite ; null = ne se congèle pas, jamais proposé au rangement.
 */
function classerArticle({ produit, rayon = null, categorie_id = null }) {
  const categorieFoyer = categorie_id ?? categorieDejaRangee(produit);
  if (!rayon) {
    const n = normaliserNom(produit);
    rayon = db().prepare(`SELECT produit, rayon FROM courses WHERE etat != 'retire' AND rayon IS NOT NULL AND rayon != ? ORDER BY ajoute_le DESC, id DESC`).all(A_CLASSER.id)
      .find((c) => normaliserNom(c.produit) === n)?.rayon ?? rayonArticle(produit, categorieFoyer);
  }
  return { rayon, categorie_id: categorie_id ?? categorieArticle(produit, rayon, { dejaRange: categorieFoyer, habituels: HABITUELS_LISTE }) };
}
const categorieOuNull = (id) => (id === null || id === undefined || id === '' ? null : categorieOrThrow(Number(id)).id);

const rangRayon = (c) => { const i = RAYON_IDS.indexOf(c.rayon); return i < 0 ? RAYON_IDS.length : i; };

export function coursesInfo() {
  const stock = stockParNom();
  const liste = db().prepare(`SELECT * FROM courses WHERE etat IN ${COURSE_ETATS_ACTIFS}
    ORDER BY CASE etat WHEN 'a_acheter' THEN 0 ELSE 1 END, ajoute_le, id`).all()
    .sort((a, b) => (a.etat === b.etat ? rangRayon(a) - rangRayon(b) : 0)) // dans l'ordre du magasin (tri stable)
    .map((c) => ({ ...c, au_congelateur: c.etat === 'a_acheter' ? auCongelateur(c, stock) : null }));
  return { liste, suggestions: suggestionsCourses(), caddie: liste.filter((c) => c.etat === 'caddie').length, base_id: baseId() };
}

/** Plusieurs articles d'un coup (« 🛒 Courses » après « Tout sorti ») : une seule action, un seul « Annuler ». */
export function ajouterCourses(device, body = {}) {
  const articles = Array.isArray(body.articles) ? body.articles.slice(0, 50) : [];
  if (!articles.length) throw new HttpError(400, 'Aucun article.');
  const origine = ['manuel', 'dernier', 'suggestion'].includes(body.origine) ? body.origine : 'dernier';
  const propres = articles.map((a) => ({
    produit: cleanName(a.produit), categorie_id: categorieOuNull(a.categorie_id), rayon: rayonValide(a.rayon),
  }));
  return mutate(device, 'courses', `Courses : ${propres.map((a) => a.produit).join(', ')}`, (ctx) => {
    const ids = [];
    for (const a of propres) {
      // Déjà sur la liste : rien ne change (proposition automatique), sauf la catégorie du congélateur si elle manquait.
      const existant = db().prepare(`SELECT * FROM courses WHERE lower(produit) = lower(?) AND etat IN ${COURSE_ETATS_ACTIFS}`).get(a.produit);
      if (existant) {
        if (existant.categorie_id === null && a.categorie_id !== null) {
          ctx.touch('courses', existant.id);
          db().prepare(`UPDATE courses SET categorie_id = ? WHERE id = ?`).run(a.categorie_id, existant.id);
        }
        continue;
      }
      const k = classerArticle(a);
      const info = db().prepare(`INSERT INTO courses (produit, categorie_id, rayon, quantite, origine, ajoute_le) VALUES (?, ?, ?, 1, ?, ?)`)
        .run(a.produit, k.categorie_id, k.rayon, origine, nowParis());
      ctx.touchNew('courses', Number(info.lastInsertRowid));
      ids.push(Number(info.lastInsertRowid));
    }
    return { ids };
  });
}

export function ajouterCourse(device, body = {}) {
  const produit = cleanName(body.produit);
  const demande = { produit, categorie_id: categorieOuNull(body.categorie_id), rayon: rayonValide(body.rayon) };
  const quantite = Math.max(1, Math.min(99, parseInt(body.quantite ?? 1, 10) || 1));
  const origine = ['manuel', 'dernier', 'suggestion'].includes(body.origine) ? body.origine : 'manuel';
  const deja = db().prepare(`SELECT * FROM courses WHERE lower(produit) = lower(?) AND etat = 'a_acheter'`).get(produit);
  return mutate(device, 'courses', `Courses : ${produit}`, (ctx) => {
    if (deja) {
      // Déjà sur la liste : on ajoute à la même ligne (ajout manuel), ou rien (proposition automatique).
      // Sa catégorie du congélateur est complétée si elle manquait, pour qu'il soit proposé au rangement.
      const categorie = deja.categorie_id ?? demande.categorie_id;
      if (origine === 'manuel' || categorie !== deja.categorie_id) ctx.touch('courses', deja.id);
      if (categorie !== deja.categorie_id) db().prepare(`UPDATE courses SET categorie_id = ? WHERE id = ?`).run(categorie, deja.id);
      if (origine === 'manuel') {
        db().prepare(`UPDATE courses SET quantite = MIN(99, quantite + ?) WHERE id = ?`).run(quantite, deja.id);
      }
      return { id: deja.id, deja: true, rayon: deja.rayon, au_congelateur: auCongelateur(readRow('courses', deja.id)) };
    }
    const k = classerArticle(demande);
    const info = db().prepare(`INSERT INTO courses (produit, categorie_id, rayon, quantite, origine, ajoute_le) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(produit, k.categorie_id, k.rayon, quantite, origine, nowParis());
    const id = Number(info.lastInsertRowid);
    ctx.touchNew('courses', id);
    return { id, deja: false, rayon: k.rayon, au_congelateur: auCongelateur({ produit, garder: 0 }) };
  });
}

/** Cocher (dans le caddie) ou décocher, changer la quantité et/ou la rubrique (retenue pour la prochaine fois). Idempotent : peut être renvoyé après une coupure. */
export function modifierCourse(device, id, body = {}) {
  if (body.base !== undefined && body.base !== baseId()) {
    throw new HttpError(409, 'La base a été restaurée depuis : cette coche faite sans réseau a été abandonnée.');
  }
  const c = courseOrThrow(id);
  const sets = [];
  const vals = [];
  let libelle = `Courses : ${c.produit}`;
  if (body.caddie !== undefined) {
    const etat = body.caddie ? 'caddie' : 'a_acheter';
    if (etat !== c.etat) {
      sets.push('etat = ?', 'coche_le = ?');
      vals.push(etat, body.caddie ? nowParis() : null);
      libelle = body.caddie ? `Dans le caddie : ${c.produit}` : `À acheter : ${c.produit}`;
    }
  }
  if (body.garder !== undefined) {
    const g = body.garder ? 1 : 0;
    if (g !== c.garder) { sets.push('garder = ?'); vals.push(g); libelle = g ? `Acheter quand même : ${c.produit}` : `Courses : ${c.produit}`; }
  }
  if (body.quantite !== undefined || body.ajout !== undefined) {
    // « ajout » (−1 / +1 au téléphone) : ajouté à la quantité actuelle, pour que deux téléphones ne s'écrasent pas.
    const ajout = Number(body.ajout);
    if (body.ajout !== undefined && !Number.isInteger(ajout)) throw new HttpError(400, 'Quantité invalide (1 à 99).');
    const q = body.ajout !== undefined ? Math.max(1, Math.min(99, c.quantite + ajout)) : parseInt(body.quantite, 10);
    if (!Number.isInteger(q) || q < 1 || q > 99) throw new HttpError(400, 'Quantité invalide (1 à 99).');
    if (q !== c.quantite) { sets.push('quantite = ?'); vals.push(q); libelle = `Courses : ${q} × ${c.produit}`; }
  }
  const rayon = rayonValide(body.rayon);
  if (rayon && rayon !== c.rayon) {
    sets.push('rayon = ?', 'categorie_id = ?');
    vals.push(rayon, classerArticle({ produit: c.produit, rayon }).categorie_id);
    libelle = `${c.produit} : ${rayonNom(rayon)}`;
  }
  if (!sets.length) return { ok: true, inchange: true };
  return mutate(device, 'courses', libelle, (ctx) => {
    ctx.touch('courses', c.id);
    db().prepare(`UPDATE courses SET ${sets.join(', ')} WHERE id = ?`).run(...vals, c.id);
    return { id: c.id };
  });
}

export function retirerCourse(device, id) {
  const c = courseOrThrow(id);
  return mutate(device, 'courses', `Retiré des courses : ${c.produit}`, (ctx) => {
    ctx.touch('courses', c.id);
    db().prepare(`UPDATE courses SET etat = 'retire', termine_le = ? WHERE id = ?`).run(nowParis(), c.id);
    return { id: c.id };
  });
}

/**
 * Fin des courses : tout ce qui est dans le caddie est acheté. Les articles de « ranger » (du congélateur)
 * sont ajoutés au stock, congelés aujourd'hui. Chacun peut avoir son nombre de paquets (sinon : la quantité achetée),
 * son congélateur (sinon : celui choisi pour tous), son poids et « Acheté surgelé » (D-041). Ce qui reste à acheter reste sur la liste.
 * Une seule action : « Annuler » défait tout (liste et congélateur).
 */
export function terminerCourses(device, body = {}) {
  const caddie = db().prepare(`SELECT * FROM courses WHERE etat = 'caddie' ORDER BY id`).all();
  if (!caddie.length) throw new HttpError(400, 'Le caddie est vide : cochez les articles achetés.');
  const commun = congelateurOrThrow(body.congelateur_id).id;
  const ranger = new Map();
  for (const x of Array.isArray(body.ranger) ? body.ranger : []) {
    const r = x !== null && typeof x === 'object' ? x : { id: x };
    const c = caddie.find((y) => y.id === Number(r.id));
    if (!c) throw new HttpError(400, "Un article à ranger n'est pas dans le caddie.");
    if (c.categorie_id === null) throw new HttpError(400, `${c.produit} n'est pas un produit du congélateur.`);
    const quantite = r.quantite === undefined ? c.quantite : Number(r.quantite);
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > 99) throw new HttpError(400, `${c.produit} : nombre de paquets invalide (1 à 99).`);
    ranger.set(c.id, {
      quantite,
      poids_g: checkPoids(r.poids_g),
      surgele_mois: moisValide(r.surgele_mois),
      congelateur_id: r.congelateur_id === undefined || r.congelateur_id === null ? commun : congelateurOrThrow(r.congelateur_id).id,
    });
  }
  const today = todayParis();
  const n = ranger.size;
  const libelle = `Courses terminées : ${caddie.length} acheté${caddie.length > 1 ? 's' : ''}${n ? `, ${n} rangé${n > 1 ? 's' : ''}` : ''}`;
  return mutate(device, 'courses', libelle, (ctx) => {
    const now = nowParis();
    const ranges = [];
    for (const c of caddie) {
      ctx.touch('courses', c.id);
      const r = ranger.get(c.id);
      db().prepare(`UPDATE courses SET etat = 'achete', termine_le = ?, range_au_congelateur = ? WHERE id = ?`).run(now, r ? 1 : 0, c.id);
      if (r) ranges.push(insertItem(ctx, { produit: c.produit, categorie_id: c.categorie_id, congele_le: today, ...r }));
    }
    return { achetes: caddie.length, ranges: ranges.length };
  });
}

// ---------- Bilan (statistiques, D-034) ----------
// Seules les vraies sorties comptent : statut « sorti » (pas « restauré », « supprimé » ni « annulé »).

const moisDe = (iso) => iso.slice(0, 7);
function moisPrecedents(n, fin = todayParis()) {
  const out = [];
  const [y, m] = fin.split('-').map(Number);
  for (let k = n - 1; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function bilan(q = {}) {
  const n = [3, 6, 12].includes(Number(q.mois)) ? Number(q.mois) : 12;
  const mois = moisPrecedents(n);
  const depuis = `${mois[0]}-01`;
  const sorties = db().prepare(`SELECT a.produit, a.categorie_id, a.quantite, a.motif, a.sorti_le, a.congele_le
    FROM archives a WHERE a.statut = 'sorti' AND a.partie IS NULL AND a.sorti_le >= ?`).all(depuis);

  const parMois = Object.fromEntries(mois.map((m) => [m, { mois: m, mange: 0, jete: 0, absent: 0 }]));
  const cle = { 'consommé': 'mange', 'jeté': 'jete', 'écart inventaire': 'absent' };
  for (const s of sorties) {
    const r = parMois[moisDe(s.sorti_le)];
    if (r && cle[s.motif]) r[cle[s.motif]] += s.quantite;
  }
  const ceMois = parMois[mois.at(-1)];
  const avant = parMois[mois.at(-2)] ?? null;
  const total = Object.values(parMois).reduce((t, r) => ({ mange: t.mange + r.mange, jete: t.jete + r.jete, absent: t.absent + r.absent }), { mange: 0, jete: 0, absent: 0 });
  const part = (r) => (r && r.mange + r.jete ? Math.round((r.jete / (r.mange + r.jete)) * 100) : null);

  const top = (motif) => {
    const m = new Map();
    for (const s of sorties.filter((x) => x.motif === motif)) {
      const k = s.produit.toLowerCase();
      const e = m.get(k) ?? { produit: s.produit, categorie_id: s.categorie_id, portions: 0, fois: 0 };
      e.portions += s.quantite;
      e.fois += 1;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.portions - a.portions || a.produit.localeCompare(b.produit, 'fr')).slice(0, 5);
  };

  const durees = {};
  for (const s of sorties.filter((x) => x.motif === 'consommé')) {
    const d = durees[s.categorie_id] ??= { categorie_id: s.categorie_id, jours: 0, n: 0 };
    d.jours += daysBetween(s.congele_le, s.sorti_le.slice(0, 10)) * s.quantite;
    d.n += s.quantite;
  }

  const achats = db().prepare(`SELECT produit, categorie_id, rayon, quantite, termine_le, range_au_congelateur FROM courses
    WHERE etat = 'achete' AND termine_le >= ?`).all(depuis);
  const parAchat = new Map();
  for (const a of achats) {
    const k = a.produit.toLowerCase();
    const e = parAchat.get(k) ?? { produit: a.produit, categorie_id: a.categorie_id, rayon: a.rayon ?? A_CLASSER.id, fois: 0 };
    e.fois += 1;
    parAchat.set(k, e);
  }

  return {
    periode_mois: n,
    depuis,
    ce_mois: { ...ceMois, gaspillage: part(ceMois) },
    mois_precedent: avant ? { ...avant, gaspillage: part(avant) } : null,
    total: { ...total, gaspillage: part(total) },
    mois: Object.values(parMois),
    plus_manges: top('consommé'),
    plus_jetes: top('jeté'),
    duree_moyenne: Object.values(durees).map((d) => ({ categorie_id: d.categorie_id, jours: Math.round(d.jours / d.n), portions: d.n }))
      .sort((a, b) => b.jours - a.jours),
    courses: {
      fois: new Set(achats.map((a) => a.termine_le)).size,
      articles: achats.length,
      ranges: achats.filter((a) => a.range_au_congelateur).length,
      plus_achetes: [...parAchat.values()].sort((a, b) => b.fois - a.fois || a.produit.localeCompare(b.produit, 'fr')).slice(0, 5),
    },
  };
}

// ---------- Inventaire ----------

export function inventaireDemarrer(device) {
  const enCours = inventaireInfo().enCours;
  if (enCours) return { ok: true, inventaire: enCours, repris: true };
  return mutate(device, 'inventaire', 'Début inventaire', (ctx) => {
    const info = db().prepare(`INSERT INTO inventaires (debut) VALUES (?)`).run(nowParis());
    ctx.touchNew('inventaires', Number(info.lastInsertRowid));
    return { inventaire: readRow('inventaires', Number(info.lastInsertRowid)) };
  });
}

function inventaireOrThrow() {
  const inv = inventaireInfo().enCours;
  if (!inv) throw new HttpError(400, "Aucun inventaire en cours.");
  return inv;
}

/**
 * Trace d'un écart de la vérification en cours : une seule ligne d'historique par lot, même corrigé en plusieurs touches.
 * `manque` > 0 : paquets en moins ; < 0 : paquets finalement retrouvés (la ligne diminue, ou passe en « restauré »).
 */
function fixerEcart(ctx, archiveId, q) {
  ctx.touch('archives', archiveId);
  if (q > 0) db().prepare(`UPDATE archives SET quantite = ? WHERE id = ?`).run(q, archiveId);
  else db().prepare(`UPDATE archives SET statut = 'restauré' WHERE id = ?`).run(archiveId);
}

function noterEcart(ctx, inv, lot, manque) {
  const a = db().prepare(`SELECT * FROM archives WHERE motif = 'écart inventaire' AND statut = 'sorti' AND sorti_le >= ?
    AND lower(produit) = lower(?) AND categorie_id = ? AND congele_le = ? AND poids_g IS ? AND surgele_mois IS ? AND congelateur_id IS ? ORDER BY id DESC LIMIT 1`)
    .get(inv.debut, lot.produit, lot.categorie_id, lot.congele_le, lot.poids_g ?? null, lot.surgele_mois ?? null, lot.congelateur_id);
  if (a) fixerEcart(ctx, a.id, a.quantite + manque);
  else if (manque > 0) {
    const info = db().prepare(`INSERT INTO archives (produit, categorie_id, quantite, congele_le, poids_g, surgele_mois, sorti_le, motif, congelateur_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'écart inventaire', ?)`).run(lot.produit, lot.categorie_id, manque, lot.congele_le, lot.poids_g ?? null, lot.surgele_mois ?? null, nowParis(), lot.congelateur_id);
    ctx.touchNew('archives', Number(info.lastInsertRowid));
  }
}

function toutAbsent(ctx, inv, item) {
  ctx.touch('congelateur', item.id);
  db().prepare(`DELETE FROM congelateur WHERE id = ?`).run(item.id);
  noterEcart(ctx, inv, item, item.quantite);
  db().prepare(`UPDATE inventaires SET absents = absents + 1 WHERE id = ?`).run(inv.id);
}

export function inventaireVerifier(device, body = {}) {
  const inv = inventaireOrThrow();
  const item = itemOrThrow(body.item_id);
  const action = body.action;
  if (!['present', 'absent', 'quantite'].includes(action)) throw new HttpError(400, 'Action inconnue.');
  const libelles = { present: 'Présent', absent: 'Absent', quantite: 'Quantité corrigée' };
  // Déjà vérifié pendant cette vérification (double touche, ou un autre téléphone) : il ne compte qu'une fois.
  const deja = !!item.verifie_le && item.verifie_le >= inv.debut;
  const unDePlus = deja ? 0 : 1;
  if (action === 'present' && deja) return { deja: true }; // rien à changer, rien à annuler
  let q = null;
  if (action === 'quantite') {
    // `ecart` (−1, +1…) part de la quantité actuelle du serveur : deux touches rapides, ou deux téléphones, comptent toutes les deux.
    if (body.ecart !== undefined) {
      const e = Number(body.ecart);
      if (!Number.isInteger(e) || e === 0) throw new HttpError(400, 'Écart invalide.');
      q = item.quantite + e;
      if (q < 1) throw new HttpError(400, "Il n'en reste qu'une dans l'appli : s'il n'y en a plus, touchez « Absent ».");
    } else q = parseInt(body.quantite, 10);
    if (!(q >= 0 && q <= 99)) throw new HttpError(400, 'Quantité invalide.');
  }
  return mutate(device, 'inventaire', `${libelles[action]} : ${item.produit}`, (ctx) => {
    ctx.touch('inventaires', inv.id);
    if (action === 'absent' || q === 0) { toutAbsent(ctx, inv, item); return { quantite: 0 }; }
    ctx.touch('congelateur', item.id);
    if (action === 'quantite') {
      if (q !== item.quantite) noterEcart(ctx, inv, item, item.quantite - q); // la différence garde sa trace
      db().prepare(`UPDATE congelateur SET quantite = ?, verifie_le = ? WHERE id = ?`).run(q, nowParis(), item.id);
      // Un produit compte une fois, vérifié comme corrigé : seulement si la correction est sa première vérification.
      db().prepare(`UPDATE inventaires SET corriges = corriges + ?, verifies = verifies + ? WHERE id = ?`).run(unDePlus, unDePlus, inv.id);
      return { quantite: q };
    }
    db().prepare(`UPDATE congelateur SET verifie_le = ? WHERE id = ?`).run(nowParis(), item.id);
    db().prepare(`UPDATE inventaires SET verifies = verifies + 1 WHERE id = ?`).run(inv.id);
    return {};
  });
}

/** Range `n` paquets d'un lot dans un congélateur, vérifiées, avec leur date et leur prolongation d'origine. */
function rangerLot(ctx, inv, lot, n, congelateur_id) {
  const now = nowParis();
  const la = db().prepare(`SELECT * FROM congelateur WHERE lower(produit) = lower(?) AND categorie_id = ? AND congele_le = ?
    AND prolongation_mois = ? AND poids_g IS ? AND surgele_mois IS ? AND congelateur_id = ?`)
    .get(lot.produit, lot.categorie_id, lot.congele_le, lot.prolongation_mois ?? 0, lot.poids_g ?? null, lot.surgele_mois ?? null, congelateur_id);
  if (la) {
    ctx.touch('congelateur', la.id);
    db().prepare(`UPDATE congelateur SET quantite = quantite + ?, verifie_le = ? WHERE id = ?`).run(n, now, la.id);
    return { id: la.id, deja: !!la.verifie_le && la.verifie_le >= inv.debut };
  }
  const info = db().prepare(`INSERT INTO congelateur (produit, categorie_id, quantite, congele_le, prolongation_mois, poids_g, surgele_mois, ajoute_le, verifie_le, congelateur_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(lot.produit, lot.categorie_id, n, lot.congele_le, lot.prolongation_mois ?? 0, lot.poids_g ?? null, lot.surgele_mois ?? null, lot.ajoute_le ?? now, now, congelateur_id);
  const id = Number(info.lastInsertRowid);
  ctx.touchNew('congelateur', id);
  return { id, deja: false };
}

/**
 * « Il est ici » (D-039) : un produit trouvé pendant la vérification que l'appli connaît déjà, rangé ailleurs (`item_id`)
 * ou noté absent tout à l'heure (`archive_id`). Il est déplacé avec sa vraie date, au lieu d'être ajouté comme neuf.
 */
export function inventaireRetrouver(device, body = {}) {
  const inv = inventaireOrThrow();
  const ici = congelateurOrThrow(body.congelateur_id);
  const absent = body.archive_id !== undefined;
  const lot = absent ? readRow('archives', Number(body.archive_id)) : itemOrThrow(body.item_id);
  if (absent && !(lot?.motif === 'écart inventaire' && lot.statut === 'sorti' && lot.sorti_le >= inv.debut)) {
    throw new HttpError(404, "Ce produit n'est plus noté absent.");
  }
  if (!absent && lot.congelateur_id === ici.id) return inventaireVerifier(device, { item_id: lot.id, action: 'present' });
  const n = body.quantite === undefined ? lot.quantite : Number(body.quantite);
  if (!Number.isInteger(n) || n < 1 || n > lot.quantite) throw new HttpError(400, 'Quantité invalide.');
  return mutate(device, 'inventaire', `Retrouvé : ${lot.produit} → ${ici.nom}`, (ctx) => {
    ctx.touch('inventaires', inv.id);
    if (absent) {
      // Le lot entier avait été noté absent (il n'en reste rien à sa place) : il ne l'est plus.
      const reste = db().prepare(`SELECT 1 FROM congelateur WHERE lower(produit) = lower(?) AND categorie_id = ? AND congele_le = ?
        AND poids_g IS ? AND surgele_mois IS ? AND congelateur_id IS ?`).get(lot.produit, lot.categorie_id, lot.congele_le, lot.poids_g ?? null, lot.surgele_mois ?? null, lot.congelateur_id);
      fixerEcart(ctx, lot.id, lot.quantite - n);
      if (!reste && n === lot.quantite) db().prepare(`UPDATE inventaires SET absents = MAX(0, absents - 1) WHERE id = ?`).run(inv.id);
    } else {
      ctx.touch('congelateur', lot.id);
      if (n === lot.quantite) db().prepare(`DELETE FROM congelateur WHERE id = ?`).run(lot.id);
      else db().prepare(`UPDATE congelateur SET quantite = quantite - ? WHERE id = ?`).run(n, lot.id);
    }
    const { id, deja } = rangerLot(ctx, inv, lot, n, ici.id);
    if (!deja) db().prepare(`UPDATE inventaires SET verifies = verifies + 1, corriges = corriges + 1 WHERE id = ?`).run(inv.id);
    return { id, quantite: n };
  });
}

export function inventaireCategorieOk(device, body = {}) {
  const inv = inventaireOrThrow();
  const cat = categorieOrThrow(Number(body.categorie_id));
  // Avec congelateur_id : seulement les produits de ce congélateur (on vérifie un congélateur à la fois).
  const f = body.congelateur_id ? congelateurOrThrow(body.congelateur_id) : null;
  const items = db().prepare(`SELECT id FROM congelateur WHERE categorie_id = ? AND (verifie_le IS NULL OR verifie_le < ?)
    AND (? IS NULL OR congelateur_id = ?)`).all(cat.id, inv.debut, f?.id ?? null, f?.id ?? null);
  return mutate(device, 'inventaire', `Tout est bon : ${cat.nom}${f ? ` (${f.nom})` : ''}`, (ctx) => {
    ctx.touch('inventaires', inv.id);
    const now = nowParis();
    for (const { id } of items) {
      ctx.touch('congelateur', id);
      db().prepare(`UPDATE congelateur SET verifie_le = ? WHERE id = ?`).run(now, id);
    }
    db().prepare(`UPDATE inventaires SET verifies = verifies + ? WHERE id = ?`).run(items.length, inv.id);
    return { verifies: items.length };
  });
}

export function inventaireTerminer(device) {
  const inv = inventaireOrThrow();
  const r = mutate(device, 'inventaire', 'Fin inventaire', (ctx) => {
    ctx.touch('inventaires', inv.id);
    db().prepare(`UPDATE inventaires SET fin = ? WHERE id = ?`).run(nowParis(), inv.id);
    return {};
  });
  const resume = readRow('inventaires', inv.id);
  const ecarts = db().prepare(`SELECT produit, quantite FROM archives WHERE motif = 'écart inventaire' AND statut = 'sorti'
    AND sorti_le >= ?`).all(inv.debut);
  const nonVerifies = db().prepare(`SELECT COUNT(*) AS n FROM congelateur WHERE verifie_le IS NULL OR verifie_le < ?`).get(inv.debut).n;
  return { ...r, resume, ecarts, nonVerifies };
}

// ---------- Congélateurs (Réglages → Mes congélateurs) ----------

function nomCongelateur(v) {
  const t = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (!t) throw new HttpError(400, 'Le nom du congélateur est vide.');
  if (t.length > 30) throw new HttpError(400, 'Nom du congélateur trop long (30 caractères maximum).');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function congelateurParId(id) {
  const f = readRow('congelateurs', Number(id));
  if (!f || f.masque) throw new HttpError(404, 'Congélateur introuvable.');
  return f;
}

export function creerCongelateur(device, body = {}) {
  const nom = nomCongelateur(body.nom);
  const existant = db().prepare(`SELECT * FROM congelateurs WHERE nom = ?`).get(nom); // insensible à la casse
  if (existant && !existant.masque) throw new HttpError(400, `Le congélateur « ${existant.nom} » existe déjà.`);
  const ordre = (db().prepare(`SELECT MAX(ordre) AS m FROM congelateurs WHERE masque = 0`).get().m ?? 0) + 1;
  return mutate(device, 'congelateur', `Nouveau congélateur ${nom}`, (ctx) => {
    if (existant) {
      // Un congélateur retiré du même nom revient (son historique avec lui).
      ctx.touch('congelateurs', existant.id);
      db().prepare(`UPDATE congelateurs SET masque = 0, nom = ?, ordre = ? WHERE id = ?`).run(nom, ordre, existant.id);
      return { id: existant.id };
    }
    const info = db().prepare(`INSERT INTO congelateurs (nom, ordre) VALUES (?, ?)`).run(nom, ordre);
    ctx.touchNew('congelateurs', Number(info.lastInsertRowid));
    return { id: Number(info.lastInsertRowid) };
  });
}

export function renommerCongelateur(device, id, body = {}) {
  const f = congelateurParId(id);
  const nom = nomCongelateur(body.nom);
  const autre = db().prepare(`SELECT * FROM congelateurs WHERE nom = ? AND id != ?`).get(nom, f.id);
  if (autre) throw new HttpError(400, `Le nom « ${autre.nom} » est déjà pris${autre.masque ? ' par un congélateur retiré' : ''}.`);
  return mutate(device, 'congelateur', `${f.nom} → ${nom}`, (ctx) => {
    ctx.touch('congelateurs', f.id);
    db().prepare(`UPDATE congelateurs SET nom = ? WHERE id = ?`).run(nom, f.id);
    return { id: f.id };
  });
}

/** Retire un congélateur vide. Il est masqué, pas effacé : l'historique garde son nom. */
export function retirerCongelateur(device, id) {
  const f = congelateurParId(id);
  const n = db().prepare(`SELECT COUNT(*) AS n FROM congelateur WHERE congelateur_id = ?`).get(f.id).n;
  if (n) throw new HttpError(400, `« ${f.nom} » contient encore ${n} produit${n > 1 ? 's' : ''} : déplacez-les ou sortez-les d'abord.`);
  if (congelateurs().length <= 1) throw new HttpError(400, 'Il faut garder au moins un congélateur.');
  return mutate(device, 'congelateur', `Congélateur ${f.nom} retiré`, (ctx) => {
    ctx.touch('congelateurs', f.id);
    db().prepare(`UPDATE congelateurs SET masque = 1 WHERE id = ?`).run(f.id);
    return {};
  });
}

// ---------- Réglages ----------

export function setReglage(ctx, cle, valeur) {
  ctx.touch('reglages', cle);
  db().prepare(`INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur`)
    .run(cle, String(valeur));
}

export function initReglages() {
  if (!getReglages().installe_le) {
    db().prepare(`INSERT INTO reglages (cle, valeur) VALUES ('installe_le', ?)`).run(nowParis());
  }
}

function intIn(v, min, max, label) {
  const n = parseInt(v, 10);
  if (!(n >= min && n <= max)) throw new HttpError(400, `${label} : valeur entre ${min} et ${max}.`);
  return n;
}

/** Ce que « Annuler » va défaire : le nom du réglage s'il est seul, sinon « Réglages ». */
function libelleReglage(body) {
  const cles = [...Object.keys(body.durees ?? {}).map((id) => `duree:${id}`), ...Object.keys(body.sauvegarde ?? {}), ...['seuil_alerte_jours', 'inventaire_rappel_mois'].filter((k) => body[k] !== undefined)];
  if (cles.length !== 1) return cles.some((k) => k.startsWith('nextcloud_')) ? 'Connexion Nextcloud' : 'Réglages';
  if (cles[0].startsWith('duree:')) return `Durée ${categorieOrThrow(Number(cles[0].slice(6))).nom}`;
  return { seuil_alerte_jours: 'Seuil « Bientôt »', inventaire_rappel_mois: 'Rappel de vérification', sauvegarde_auto: 'Sauvegarde automatique', sauvegarde_frequence: 'Fréquence des sauvegardes',
    sauvegarde_jour: 'Jour des sauvegardes', sauvegarde_heure: 'Heure des sauvegardes', local_actif: 'Sauvegarde locale', local_conservation: 'Sauvegardes locales conservées', nextcloud_actif: 'Sauvegarde Nextcloud' }[cles[0]] ?? 'Réglages';
}

export function updateReglages(device, body = {}, { encrypt } = {}) {
  const avant = getReglages();
  return mutate(device, 'reglage', libelleReglage(body), (ctx) => {
    if (body.seuil_alerte_jours !== undefined) setReglage(ctx, 'seuil_alerte_jours', intIn(body.seuil_alerte_jours, 1, 180, 'Seuil'));
    if (body.inventaire_rappel_mois !== undefined) setReglage(ctx, 'inventaire_rappel_mois', intIn(body.inventaire_rappel_mois, 0, 12, 'Rappel inventaire'));
    for (const [cid, mois] of Object.entries(body.durees ?? {})) {
      const c = categorieOrThrow(Number(cid));
      ctx.touch('categories', c.id);
      db().prepare(`UPDATE categories SET duree_mois = ? WHERE id = ?`).run(intIn(mois, 1, 36, `Durée ${c.nom}`), c.id);
    }
    const s = body.sauvegarde ?? {};
    const bools = ['sauvegarde_auto', 'local_actif', 'nextcloud_actif'];
    for (const k of bools) if (s[k] !== undefined) setReglage(ctx, k, s[k] ? '1' : '0');
    if (s.sauvegarde_frequence !== undefined) {
      if (!['jour', 'semaine'].includes(s.sauvegarde_frequence)) throw new HttpError(400, 'Fréquence invalide.');
      setReglage(ctx, 'sauvegarde_frequence', s.sauvegarde_frequence);
    }
    if (s.sauvegarde_jour !== undefined) setReglage(ctx, 'sauvegarde_jour', intIn(s.sauvegarde_jour, 1, 7, 'Jour'));
    if (s.sauvegarde_heure !== undefined) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.sauvegarde_heure)) throw new HttpError(400, 'Heure invalide (HH:MM).');
      setReglage(ctx, 'sauvegarde_heure', s.sauvegarde_heure);
    }
    if (s.local_conservation !== undefined) setReglage(ctx, 'local_conservation', intIn(s.local_conservation, 3, 90, 'Conservation locale'));
    if (s.nextcloud_conservation !== undefined) setReglage(ctx, 'nextcloud_conservation', intIn(s.nextcloud_conservation, 3, 365, 'Conservation Nextcloud'));
    if (s.nextcloud_url !== undefined) {
      const u = adresseNextcloud(s.nextcloud_url);
      if (u && !/^https?:\/\/[^\s]+$/.test(u)) throw new HttpError(400, 'Adresse Nextcloud invalide : elle commence par http:// ou https://.');
      setReglage(ctx, 'nextcloud_url', u);
    }
    if (s.nextcloud_utilisateur !== undefined) setReglage(ctx, 'nextcloud_utilisateur', String(s.nextcloud_utilisateur).trim());
    if (s.nextcloud_dossier !== undefined) setReglage(ctx, 'nextcloud_dossier', String(s.nextcloud_dossier).trim().replace(/^\/+|\/+$/g, '') || 'Congelo/Sauvegardes');
    if (s.nextcloud_mdp) {
      setReglage(ctx, 'nextcloud_mdp_chiffre', encrypt(String(s.nextcloud_mdp)));
      return {};
    }
    // Adresse ou utilisateur changé sans nouveau mot de passe : on efface celui enregistré,
    // pour qu'il ne puisse jamais être envoyé à un autre serveur que celui pour lequel il a été saisi.
    const apres = getReglages();
    const cibleChangee = apres.nextcloud_url !== avant.nextcloud_url || apres.nextcloud_utilisateur !== avant.nextcloud_utilisateur;
    if (cibleChangee && avant.nextcloud_mdp_chiffre) {
      setReglage(ctx, 'nextcloud_mdp_chiffre', '');
      return { mdp_efface: true };
    }
    return {};
  });
}

export function reglagesPublics() {
  const r = getReglages();
  const { nextcloud_mdp_chiffre, ...rest } = r;
  return { ...rest, nextcloud_mdp_enregistre: !!nextcloud_mdp_chiffre, categories: categories() };
}

// ---------- Exports CSV ----------

function csv(rows, cols) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [cols.map((c) => c[1]).join(';'), ...rows.map((r) => cols.map((c) => esc(r[c[0]])).join(';'))].join('\r\n') + '\r\n';
}

export function stockCsv() {
  const cats = Object.fromEntries(categories().map((c) => [c.id, c.nom]));
  const lieux = Object.fromEntries(db().prepare('SELECT id, nom FROM congelateurs').all().map((f) => [f.id, f.nom]));
  return csv(stock().map((i) => ({ ...i, categorie: cats[i.categorie_id], congelateur: lieux[i.congelateur_id] })), [
    ['congelateur', 'Congélateur'], ['categorie', 'Catégorie'], ['produit', 'Produit'], ['poids_g', 'Poids du paquet (g)'], ['quantite', 'Quantité'], ['congele_le', 'Congelé le'],
    ['date_limite', 'À consommer avant'], ['jours_restants', 'Jours restants'], ['prolongation_mois', 'Prolongation (mois)'],
    ['surgele_mois', 'Acheté surgelé (mois)'],
  ]);
}

export function archivesCsv(q) {
  return csv(archives({ ...q, limit: 'tout' }), [
    ['sorti_le', 'Sorti le'], ['congelateur', 'Congélateur'], ['categorie', 'Catégorie'], ['produit', 'Produit'], ['poids_g', 'Poids du paquet (g)'], ['quantite', 'Quantité'],
    ['motif', 'Motif'], ['congele_le', 'Congelé le'], ['jours_au_congelateur', 'Jours au congélateur'], ['partie', "Partie d'un paquet (1 = oui)"],
  ]);
}

export { daysBetween };

// ---------- Entretien de la base ----------
// Ne touche JAMAIS aux tables métier (categories, congelateur, archives) ni aux inventaires :
// seulement aux journaux techniques, qui grossiraient sans fin.

export const ENTRETIEN = {
  intervalleJours: 7,        // au plus une fois par semaine
  journalJours: 365,         // actions annulables de plus d'un an : supprimées
  sauvegardesJours: 365,     // suivi des sauvegardes : 1 an…
  sauvegardesMin: 100,       // …mais toujours au moins les 100 dernières lignes
};

/** L'entretien est-il dû ? (jamais fait, ou il y a au moins 7 jours) */
export function entretienDu(now = new Date()) {
  const le = getReglages().entretien_le;
  if (!le) return true;
  return daysBetween(le.slice(0, 10), nowParis(now).slice(0, 10)) >= ENTRETIEN.intervalleJours;
}

/** Nettoie les journaux techniques et optimise la base. Renvoie ce qui a été supprimé. */
export function entretien(now = new Date()) {
  const ilYa = (j) => nowParis(new Date(now.getTime() - j * 86400000));
  const res = db().transaction(() => {
    // Actions abandonnées (au-delà des 50 dernières par appareil, ou « rétablir » perdu) et actions trop anciennes.
    const journal = db().prepare(`DELETE FROM journal WHERE annule = 2 OR le < ?`).run(ilYa(ENTRETIEN.journalJours)).changes;
    const sauvegardes = db().prepare(`DELETE FROM journal_sauvegardes WHERE le < ? AND id NOT IN
      (SELECT id FROM journal_sauvegardes ORDER BY id DESC LIMIT ${ENTRETIEN.sauvegardesMin})`).run(ilYa(ENTRETIEN.sauvegardesJours)).changes;
    db().prepare(`INSERT INTO reglages (cle, valeur) VALUES ('entretien_le', ?)
      ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur`).run(nowParis(now));
    return { journal, sauvegardes };
  })();
  db().pragma('optimize');
  db().pragma('wal_checkpoint(TRUNCATE)');
  return res;
}

/** Taille de la base et volume des archives, pour les réglages. */
export function infoBase() {
  const p = getDbPath();
  const taille = ['', '-wal'].reduce((n, ext) => {
    try { return n + fs.statSync(p + ext).size; } catch { return n; }
  }, 0);
  return {
    taille_octets: taille,
    archives: db().prepare(`SELECT COUNT(*) AS n FROM archives`).get().n,
    entretien_le: getReglages().entretien_le || null,
  };
}
