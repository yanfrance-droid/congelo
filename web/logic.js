// Règles métier partagées par le serveur et l'interface. Fonctions pures, testées.

/** Ajoute des mois à une date AAAA-MM-JJ (même logique que SQLite date(..., '+N months')). */
export function addMonths(isoDate, months) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, d));
  return dt.toISOString().slice(0, 10);
}

/** Nombre de jours entre deux dates AAAA-MM-JJ (b - a). */
export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

/** Date limite = congélation + durée de la catégorie + prolongations. */
export function dateLimite(congeleLe, dureeMois, prolongationMois = 0) {
  return addMonths(congeleLe, dureeMois + prolongationMois);
}

/** Statut d'alerte : depasse | bientot | ok. */
export function statut(joursRestants, seuil = 30) {
  if (joursRestants < 0) return 'depasse';
  if (joursRestants <= seuil) return 'bientot';
  return 'ok';
}

/** Enrichit une ligne du congélateur avec date limite, jours restants et statut. */
// ---------- Durées conseillées par produit (D-029) ----------
// L'appli sait combien de temps un produit se garde : rien à saisir. Une durée par produit remplace
// celle de sa catégorie ; un produit absent de cette table garde la durée de sa catégorie.
// Valeurs pour la QUALITÉ (goût, texture) : à -18 °C, un aliment reste sain au-delà.
// Règle de choix : la valeur basse de la fourchette de la source (6 mois pour « 4 à 12 mois »).
export const SOURCES_DUREES = {
  foodsafety: { nom: 'FoodSafety.gov (gouvernement des États-Unis)', url: 'https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts' },
  quechoisir: { nom: 'UFC-Que Choisir', url: 'https://www.quechoisir.org/conseils-conservation-des-aliments-quand-faut-il-les-jeter-n9595' },
};

/**
 * [noms reconnus, mois, catégories, source, fourchette de la source]. Un nom reconnu = le début du nom saisi.
 * La durée ne vaut que dans ces catégories : « Saumon » rangé en Plats préparés est un plat cuisiné.
 * mois = null : nom reconnu pour l'écarter (« pain au chocolat » n'est pas du pain).
 */
export const DUREES_PRODUITS = [
  // Viandes — FoodSafety.gov
  [['steak haché', 'viande hachée', 'haché', 'boulettes', 'hamburger'], 3, [3], 'foodsafety', '3 à 4 mois'],
  [['poulet entier', 'dinde entière', 'pintade entière'], 12, [3], 'foodsafety', '1 an'],
  [['poulet', 'dinde', 'pintade', 'canard', 'cuisse', 'blanc de poulet', 'aiguillette'], 9, [3], 'foodsafety', '9 mois'],
  [['saucisse', 'merguez', 'chipolata', 'boudin', 'chorizo cru'], 1, [3], 'foodsafety', '1 à 2 mois'],
  [['lardon', 'bacon'], 1, [3], 'foodsafety', '1 mois'],
  [['jambon'], 1, [3], 'foodsafety', '1 à 2 mois'],
  [['steak', 'côte de bœuf', 'entrecôte', 'bavette', 'rôti', 'côte de porc', 'côtelette', 'escalope', 'filet mignon', 'gigot', 'agneau', 'veau', 'bœuf', 'porc'], 6, [3], 'foodsafety', '4 à 12 mois'],
  // Poissons et fruits de mer — FoodSafety.gov
  [['saumon', 'thon', 'maquereau', 'sardine', 'truite', 'hareng'], 2, [4], 'foodsafety', '2 à 3 mois (poisson gras)'],
  [['cabillaud', 'morue', 'sole', 'églefin', 'haddock', 'flétan', 'carrelet', 'dos de cabillaud'], 6, [4], 'foodsafety', '6 à 8 mois (poisson maigre)'],
  [['colin', 'lieu', 'merlu', 'rascasse', 'perche'], 4, [4], 'foodsafety', '4 à 8 mois (poisson maigre)'],
  [['crevette', 'gambas', 'écrevisse', 'calamar', 'encornet', 'seiche'], 6, [4], 'foodsafety', '6 à 18 mois'],
  [['moule', 'huître', 'palourde', 'saint-jacques', 'coquille saint-jacques', 'noix de saint-jacques'], 3, [4], 'foodsafety', '3 à 4 mois (décortiqués)'],
  [['crabe', 'homard', 'langouste'], 2, [4], 'foodsafety', '2 à 4 mois'],
  // Plats — FoodSafety.gov
  [['soupe', 'potage', 'velouté'], 2, [2], 'foodsafety', '2 à 3 mois'],
  [['pizza'], 1, [2, 6], 'foodsafety', '1 à 2 mois'],
  [['nugget', 'cordon bleu'], 1, [2, 3], 'foodsafety', '1 à 3 mois'],
  [['quiche'], 2, [2, 6], 'foodsafety', '2 à 3 mois'],
  // Divers — UFC-Que Choisir
  [['beurre salé', 'beurre demi-sel'], 12, [6], 'quechoisir', '12 mois'],
  [['beurre'], 3, [6], 'quechoisir', '3 mois (beurre doux)'],
  [['gruyère râpé', 'fromage râpé', 'emmental râpé', 'parmesan râpé', 'comté râpé', 'gruyère', 'emmental', 'comté'], 6, [6], 'quechoisir', '6 mois (pâte cuite ou râpé)'],
  [['pain', 'baguette'], 1, [6], 'quechoisir', '1 mois'],
  [['pain au chocolat', 'pain au raisin', "pain d'épice", 'pain perdu'], null, [6], null, null],
];

/** Minuscules, sans accents, sans « s » / « x » de fin de mot : « Côtes de porc » → « cote de porc ». */
export function normaliserNom(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9' -]/g, ' ').split(/\s+/).filter(Boolean)
    .map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m)).join(' ');
}

const INDEX_DUREES = DUREES_PRODUITS
  .flatMap(([noms, mois, categories, source, fourchette]) => noms.map((n) => ({ cle: normaliserNom(n), mois, categories, source, fourchette })))
  .sort((a, b) => b.cle.length - a.cle.length); // le nom reconnu le plus long gagne (« poulet entier » avant « poulet »)

/** Durée conseillée pour ce produit dans cette catégorie, ou null s'il n'est pas dans la table. */
export function dureeProduit(produit, categorieId) {
  const n = normaliserNom(produit);
  const d = INDEX_DUREES.find((x) => x.categories.includes(Number(categorieId)) && (n === x.cle || n.startsWith(x.cle + ' ')));
  return d?.mois ? d : null;
}

/** Durées proposées quand on choisit soi-même (facultatif, D-038). */
export const DUREES_CHOIX = [1, 2, 3, 4, 6, 9, 12];

/** Clé d'une durée choisie par le foyer : catégorie + nom normalisé (« Boulettes de Mamie » = « boulette de mamie »). */
export function cleDureePerso(produit, categorieId) {
  return `${Number(categorieId)}|${normaliserNom(produit)}`;
}

/**
 * Durée retenue : celle choisie par le foyer pour ce produit (D-038), sinon celle du produit si elle est connue,
 * sinon celle de la catégorie. `perso` : { clé : mois } (réglage `durees_perso`).
 */
export function dureeConservation(produit, categorieId, dureeCategorie, perso = null) {
  const choisie = perso?.[cleDureePerso(produit, categorieId)];
  if (choisie) return { mois: choisie, source: 'perso', fourchette: null };
  const d = dureeProduit(produit, categorieId);
  return d ? { mois: d.mois, source: d.source, fourchette: d.fourchette } : { mois: dureeCategorie, source: null, fourchette: null };
}

export function enrichir(item, dureeMois, today, seuil) {
  const limite = dateLimite(item.congele_le, dureeMois, item.prolongation_mois || 0);
  const jours = daysBetween(today, limite);
  return { ...item, duree_mois: dureeMois, date_limite: limite, jours_restants: jours, statut: statut(jours, seuil) };
}

/** « 1 portion », « 3 portions ». */
export function portions(n) {
  return `${n} portion${n > 1 ? 's' : ''}`;
}

/** Poids d'un paquet : « 500 g », « 1 kg », « 1,5 kg ». */
export function poidsTexte(g) {
  if (!g) return '';
  // Espace insécable : « 500 g » ne se coupe jamais en fin de ligne.
  if (g < 1000) return `${g}\u00a0g`;
  return `${String(Math.round(g / 100) / 10).replace('.', ',')}\u00a0kg`;
}

/** « 2 portions », ou « 2 portions de 500 g » quand le poids du paquet est connu. */
export function portionsPoids(n, g) {
  return g ? `${portions(n)} de ${poidsTexte(g)}` : portions(n);
}

/** Poids proposés en un toucher dans le panneau d'ajout (facultatif). */
export const POIDS_RAPIDES = [100, 200, 250, 500, 1000];

const jours = (n) => `${n} jour${n > 1 ? 's' : ''}`;

/** Texte court en mots simples : « 5 jours de retard », « à manger aujourd'hui », « encore 12 jours », « encore 3 mois ». */
export function texteRestant(j) {
  if (j < 0) return `${jours(-j)} de retard`;
  if (j === 0) return "à manger aujourd'hui";
  if (j < 60) return `encore ${jours(j)}`;
  return `encore ${Math.round(j / 30)} mois`;
}

/** Noms des 3 statuts, tels qu'affichés. */
export const STATUTS = {
  depasse: 'À manger vite',
  bientot: 'Bientôt',
  ok: 'Tranquille',
};

/** Durée passée au congélateur : « 12 jours », « 5 mois ». */
export function dureeTexte(j) {
  return j < 60 ? jours(j) : `${Math.round(j / 30)} mois`;
}

/** Date du jour à Paris, AAAA-MM-JJ. */
export function todayParis(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(now);
}

/** Horodatage local Paris AAAA-MM-JJTHH:MM:SS. */
export function nowParis(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(now).replace(' ', 'T');
}

// ---------- Rubriques des courses hors congélateur (D-035) ----------
// Les articles du congélateur gardent ses 6 catégories ; le reste va dans une de ces rubriques.
// Un nom n'apparaît que dans une seule rubrique, congélateur compris (Pain et Beurre sont dans Divers) : un test le vérifie.
export const RAYONS_COURSES = [
  { id: 'autres', icone: '🛒', nom: 'Autres', produits: ['Lait', 'Œufs', 'Yaourts', 'Fromage', 'Crème fraîche', 'Fruits', 'Légumes frais', 'Pâtes', 'Riz', 'Farine', 'Sucre', 'Huile', 'Papier toilette', 'Lessive', 'Liquide vaisselle', 'Sacs poubelle'] },
  { id: 'animaux', icone: '🐾', nom: 'Animaux', produits: ['Croquettes chat', 'Croquettes chien', 'Pâtée chat', 'Pâtée chien', 'Friandises', 'Litière', 'Sacs à litière', 'Antiparasitaire'] },
  { id: 'boissons', icone: '🥤', nom: 'Boissons', produits: ['Eau plate', 'Eau gazeuse', "Jus d'orange", 'Jus de pomme', 'Soda', 'Limonade', 'Sirop', 'Thé glacé', 'Café', 'Thé', 'Chocolat en poudre', 'Bière', 'Cidre', 'Vin rouge', 'Vin blanc', 'Rosé', 'Champagne'] },
];
export const RAYON_IDS = RAYONS_COURSES.map((r) => r.id);
