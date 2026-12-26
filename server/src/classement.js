// Reclassement de l'existant à l'arrivée des nouvelles rubriques (D-044). Appelé par migrate() juste après 009_rubriques.sql,
// dans la même transaction : vaut donc aussi pour une ancienne sauvegarde restaurée ou importée.
import { CATEGORIE_A_CLASSER, cleDureePerso } from '../../web/logic.js';
import { rayonArticle, rayonProbable, categorieArticle, categorieProduit } from '../../web/rayons.js';

export function reclasser(db) {
  // Congélateur et historique : ce qui était en « Divers ».
  for (const table of ['congelateur', 'archives']) {
    const maj = db.prepare(`UPDATE ${table} SET categorie_id = ? WHERE categorie_id = ${CATEGORIE_A_CLASSER} AND produit = ?`);
    for (const { produit } of db.prepare(`SELECT DISTINCT produit FROM ${table} WHERE categorie_id = ${CATEGORIE_A_CLASSER}`).all()) {
      const cat = categorieProduit(produit);
      if (cat) maj.run(cat, produit);
    }
  }
  // Durées choisies par le foyer (« 6|beurre » → « 8|beurre »).
  const ligne = db.prepare(`SELECT valeur FROM reglages WHERE cle = 'durees_perso'`).get();
  if (ligne) {
    let perso = null;
    try { perso = JSON.parse(ligne.valeur); } catch { /* réglage illisible : laissé tel quel */ }
    if (perso && typeof perso === 'object') {
      const neuf = {};
      for (const [cle, mois] of Object.entries(perso)) {
        const nom = cle.slice(cle.indexOf('|') + 1);
        const cat = cle.startsWith(`${CATEGORIE_A_CLASSER}|`) ? categorieProduit(nom) : null;
        neuf[cat ? cleDureePerso(nom, cat) : cle] ??= mois;
      }
      db.prepare(`UPDATE reglages SET valeur = ? WHERE cle = 'durees_perso'`).run(JSON.stringify(neuf));
    }
  }
  // Courses, historique compris (mémoire de la liste et Bilan).
  const maj = db.prepare('UPDATE courses SET rayon = ?, categorie_id = ? WHERE id = ?');
  for (const c of db.prepare('SELECT id, produit, rayon, categorie_id, etat FROM courses').all()) {
    let cat = c.categorie_id === CATEGORIE_A_CLASSER ? categorieProduit(c.produit) : c.categorie_id;
    // Rubrique déjà choisie par le foyer (Boissons, Animaux) : gardée, sauf café, thé et chocolat, qui ont maintenant la leur.
    const rayon = c.rayon && rayonProbable(c.produit) !== 'petit_dej' ? c.rayon : rayonArticle(c.produit, cat);
    // Encore sur la liste : proposé au rangement s'il se congèle.
    if (cat === null && ['a_acheter', 'caddie'].includes(c.etat)) cat = categorieArticle(c.produit, rayon);
    maj.run(rayon, cat, c.id);
  }
}
