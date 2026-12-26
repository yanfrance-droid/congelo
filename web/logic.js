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

/** Statut d'alerte : depasse (date atteinte ou passée : « Urgent à manger », D-040) | bientot | ok. */
export function statut(joursRestants, seuil = 30) {
  if (joursRestants <= 0) return 'depasse';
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
 * [noms reconnus, mois, catégories, source, fourchette de la source]. Un nom reconnu = le début du nom saisi ;
 * pour les viandes et poissons, aussi un mot plus loin dans le nom (voir dureeProduit).
 * La durée ne vaut que dans ces catégories : « Saumon » rangé en Plats préparés est un plat cuisiné.
 * mois = null : nom reconnu pour l'écarter (« pain au chocolat » n'est pas du pain).
 */
export const DUREES_PRODUITS = [
  // Viandes — FoodSafety.gov
  [['steak haché', 'viande hachée', 'haché', 'hachée', 'boulettes', 'hamburger'], 3, [3], 'foodsafety', '3 à 4 mois'],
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
  [['pizza'], 1, [2, 7], 'foodsafety', '1 à 2 mois'],
  [['nugget', 'cordon bleu'], 1, [2, 3], 'foodsafety', '1 à 3 mois'],
  [['quiche'], 2, [2, 7], 'foodsafety', '2 à 3 mois'],
  // Pains, beurre et fromage — UFC-Que Choisir
  [['beurre salé', 'beurre demi-sel'], 12, [8], 'quechoisir', '12 mois'],
  [['beurre'], 3, [8], 'quechoisir', '3 mois (beurre doux)'],
  [['gruyère râpé', 'fromage râpé', 'emmental râpé', 'parmesan râpé', 'comté râpé', 'gruyère', 'emmental', 'comté'], 6, [8], 'quechoisir', '6 mois (pâte cuite ou râpé)'],
  [['pain', 'baguette'], 1, [7], 'quechoisir', '1 mois'],
  [['pain au chocolat', 'pain au raisin', "pain d'épice", 'pain perdu'], null, [7], null, null],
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

const VIANDES_POISSONS = [3, 4];

/**
 * Durée conseillée pour ce produit dans cette catégorie, ou null s'il n'est pas dans la table.
 * Le début du nom décide. Pour les viandes et poissons, un aliment nommé plus loin (« bœuf haché », « pavé de saumon »)
 * compte aussi, mais seulement s'il RACCOURCIT la durée : dans le doute, l'appli prévient plus tôt, jamais plus tard (D-040).
 */
export function dureeProduit(produit, categorieId, dureeCategorie = Infinity) {
  const cat = Number(categorieId);
  const index = INDEX_DUREES.filter((x) => x.categories.includes(cat));
  const mots = normaliserNom(produit).split(' ');
  const reconnu = (k) => {
    const suite = mots.slice(k).join(' ');
    return index.find((x) => suite === x.cle || suite.startsWith(x.cle + ' '));
  };
  let d = reconnu(0);
  if (VIANDES_POISSONS.includes(cat)) {
    for (let k = 1; k < mots.length; k++) {
      const x = reconnu(k);
      if (x?.mois && x.mois < (d?.mois ?? dureeCategorie)) d = x;
    }
  }
  return d?.mois ? d : null;
}

/** Durées proposées quand on choisit soi-même (facultatif, D-038). */
export const DUREES_CHOIX = [1, 2, 3, 4, 6, 9, 12];

/** Durées proposées pour un paquet acheté surgelé, d'après la date écrite dessus (facultatif, D-040). */
export const SURGELE_CHOIX = [6, 12, 18, 24];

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
  const d = dureeProduit(produit, categorieId, dureeCategorie);
  return d ? { mois: d.mois, source: d.source, fourchette: d.fourchette } : { mois: dureeCategorie, source: null, fourchette: null };
}

/** Durée d'un paquet précis : celle choisie parce qu'il a été acheté surgelé (D-040), sinon celle du produit. */
export function dureePaquet(item, dureeCategorie, perso = null) {
  if (item.surgele_mois) return { mois: item.surgele_mois, source: 'surgele', fourchette: null };
  return dureeConservation(item.produit, item.categorie_id, dureeCategorie, perso);
}

export function enrichir(item, dureeMois, today, seuil) {
  const limite = dateLimite(item.congele_le, dureeMois, item.prolongation_mois || 0);
  const jours = daysBetween(today, limite);
  return { ...item, duree_mois: dureeMois, date_limite: limite, jours_restants: jours, statut: statut(jours, seuil) };
}

/** « 1 paquet », « 3 paquets ». */
export function paquets(n) {
  return `${n} paquet${n > 1 ? 's' : ''}`;
}

/** Poids d'un paquet : « 500 g », « 1 kg », « 1,5 kg ». */
export function poidsTexte(g) {
  if (!g) return '';
  // Espace insécable : « 500 g » ne se coupe jamais en fin de ligne.
  if (g < 1000) return `${g}\u00a0g`;
  return `${String(Math.round(g / 100) / 10).replace('.', ',')}\u00a0kg`;
}

/** « 2 paquets », ou « 2 paquets de 500 g » quand leur poids est connu. */
export function paquetsPoids(n, g) {
  return g ? `${paquets(n)} de ${poidsTexte(g)}` : paquets(n);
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
  depasse: 'Urgent à manger',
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

// ---------- Catégories du congélateur (D-044) ----------
/** « À classer » (l'ancien « Divers », même numéro) : affichée seulement si un produit y est, jamais proposée au choix. */
export const CATEGORIE_A_CLASSER = 6;

// Aliments reconnus en plus de la table des durées. Le début du nom décide, le plus long gagne.
const MOTS_CATEGORIES = {
  1: ['herbe', 'persil', 'basilic', 'ciboulette', 'coriandre', 'menthe', 'aneth', 'estragon', 'ail', 'oignon', 'échalote', 'légume', 'poêlée de légumes', 'mélange de légumes', 'purée de', 'frite', 'potatoes', 'pomme noisette', 'pomme dauphine', 'pomme duchesse', 'pomme de terre', 'patate', 'haricot', 'petit pois', 'épinard',
    'brocoli', 'chou-fleur', 'chou', 'carotte', 'courgette', 'tomate', 'poivron', 'aubergine', 'champignon', 'poireau', 'courge', 'potiron', 'butternut', 'artichaut', 'asperge', 'maïs', 'fève', 'edamame', 'céleri', 'navet', 'ratatouille', 'julienne de légumes'],
  2: ['pizza', 'quiche', 'lasagne', 'gratin', 'hachis', 'curry', 'blanquette', 'chili', 'bolognaise', 'couscous', 'paella', 'tajine', 'pot-au-feu', 'risotto', 'nem', 'samoussa', 'sauce', 'bouillon', 'ravioli', 'cannelloni', 'moussaka', 'bœuf bourguignon', 'boeuf bourguignon', 'plat', 'nugget', 'cordon bleu'],
  3: ['pâté de campagne', 'pâté de foie', 'pâté en croûte', 'viande', 'volaille', 'magret', 'lapin', 'caille', 'paupiette', 'brochette', 'knack', 'foie', 'chorizo', 'coppa', 'boeuf', 'côte de boeuf'],
  4: ['poisson', 'fruit de mer', 'surimi', 'dorade', 'daurade', 'raie', 'lotte', 'anchois', 'poulpe', 'langoustine', 'merlan'],
  5: ['glaçon', 'glace', 'crème glacée', 'sorbet', 'bûche', 'gâteau', 'crêpe', 'dessert', 'fruit', 'fraise', 'framboise', 'myrtille', 'mûre', 'cerise', 'mangue', 'banane', 'pomme', 'poire', 'pêche', 'abricot', 'rhubarbe', 'orange', 'clémentine', 'mandarine', 'pamplemousse', 'citron', 'raisin', 'nectarine', 'prune', 'melon', 'kiwi', 'ananas', 'figue', 'grenade', 'châtaigne', 'compote', 'tiramisu', 'fondant', 'moelleux', 'cookie', 'macaron', 'éclair', 'tarte', 'gaufre'],
  7: ['pain', 'baguette', 'brioche', 'viennoiserie', 'croissant', 'pain au chocolat', 'pain au raisin', 'chausson', 'pâte à', 'pâte feuilletée', 'pâte brisée', 'pâte sablée', 'pâte fraîche', 'pâte', 'bagel', 'bun', 'wrap', 'tortilla', 'focaccia', 'ciabatta', 'fougasse', 'pancake', 'blini', 'muffin'],
  8: ['beurre', 'fromage', 'gruyère', 'emmental', 'comté', 'parmesan', 'mozzarella', 'cheddar', 'raclette', 'reblochon', 'roquefort', 'feta', 'chèvre', 'camembert', 'mimolette', 'cantal', 'beaufort', 'mascarpone', 'ricotta', 'crème', 'lait'],
};
const INDEX_CATEGORIES = Object.entries(MOTS_CATEGORIES).flatMap(([id, l]) => l.map((n) => ({ cle: normaliserNom(n), categorie_id: Number(id) })));

/**
 * Catégorie probable d'un produit tapé (D-042) : celle du nom connu, ou de l'aliment reconnu, qui commence le nom
 * (le plus long gagne : « Lasagnes au saumon » est un plat). null si rien n'est reconnu.
 * `connus` : [{ produit, categorie_id }] ; ils l'emportent à longueur égale. `large` : false = seulement `connus` et la table des durées.
 */
export function categorieProbable(nom, connus = [], { large = true } = {}) {
  const n = normaliserNom(nom);
  let mieux = null;
  const essai = (cle, categorie_id) => {
    if (cle && categorie_id && categorie_id !== CATEGORIE_A_CLASSER && (n === cle || n.startsWith(cle + ' ')) && cle.length > (mieux?.n ?? 0)) mieux = { n: cle.length, categorie_id };
  };
  for (const c of connus) essai(normaliserNom(c.produit), c.categorie_id);
  for (const x of INDEX_DUREES) if (x.categories.length === 1) essai(x.cle, x.categories[0]);
  if (large) for (const x of INDEX_CATEGORIES) essai(x.cle, x.categorie_id);
  return mieux?.categorie_id ?? null;
}

/** Catégorie « Plats préparés » : souvent faits maison, donc jamais proposés d'office aux courses (D-041). */
export const CATEGORIE_PLATS = 2;

/**
 * Articles connus dont le nom contient ce qui est tapé (sans majuscules, accents ni pluriel), le début du nom d'abord.
 * `articles` : [{ produit, … }], du plus au moins utile ; un même nom n'est rendu qu'une fois.
 */
export function chercherArticles(saisie, articles, limite = 8) {
  const q = normaliserNom(saisie);
  if (!q) return [];
  const vus = new Set();
  const debut = [];
  const milieu = [];
  for (const a of articles) {
    const n = normaliserNom(a.produit);
    if (vus.has(n)) continue;
    const liste = n.startsWith(q) ? debut : n.includes(` ${q}`) ? milieu : null;
    if (liste) { vus.add(n); liste.push(a); }
  }
  return [...debut, ...milieu].slice(0, limite);
}

/** Adresse de Nextcloud sans la page ouverte (« …/apps/files », « …/login ») : on peut coller celle du navigateur. */
export function adresseNextcloud(texte) {
  return String(texte ?? '').trim().replace(/[?#].*$/, '')
    .replace(/^(https?:\/\/[^/]+(?:\/[^/]+)*?)\/(?:index\.php|remote\.php|apps|login|settings)(?:\/.*)?$/i, '$1')
    .replace(/\/+$/, '');
}
