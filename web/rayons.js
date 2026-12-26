// Rubriques des courses (D-044) : les rayons d'un magasin, dans l'ordre où on les traverse.
// Partagé par le serveur et l'interface. Une rubrique dit où l'article s'ACHÈTE ; la catégorie du congélateur
// (categorie_id) dit où il se RANGE, s'il se congèle.
import { normaliserNom, categorieProbable, CATEGORIE_A_CLASSER } from './logic.js';

/**
 * `produits` : proposés dans la grille. `mots` : aussi reconnus, sans être proposés.
 * Un nom n'est que dans une seule rubrique (un test le vérifie). Le nom reconnu le plus long gagne :
 * « lait de coco » (Épicerie) passe avant « lait » (Crèmerie).
 */
export const RAYONS_COURSES = [
  { id: 'fruits_legumes', icone: '🥕', nom: 'Fruits et légumes',
    produits: ['Pommes', 'Bananes', 'Tomates', 'Salade', 'Pommes de terre', 'Carottes', 'Oignons', 'Courgettes', 'Citrons', 'Champignons', 'Fruits', 'Légumes frais'],
    mots: ['légume', 'ail', 'échalote', 'poireau', 'poivron', 'concombre', 'aubergine', 'brocoli', 'chou', 'chou-fleur', 'endive', 'radis', 'navet', 'betterave', 'céleri', 'fenouil', 'courge', 'potiron', 'butternut', 'patate douce',
      'artichaut', 'asperge', 'avocat', 'laitue', 'mâche', 'roquette', 'épinard frais', 'haricot vert frais', 'orange', 'clémentine', 'mandarine', 'pamplemousse', 'citron vert', 'poire', 'raisin', 'fraise', 'framboise', 'cerise', 'pêche', 'nectarine',
      'abricot', 'prune', 'melon', 'pastèque', 'kiwi', 'mangue', 'ananas', 'myrtille', 'figue', 'grenade', 'rhubarbe', 'herbe', 'persil', 'basilic', 'ciboulette', 'coriandre', 'menthe', 'aneth', 'gingembre', 'thym', 'patate', 'primeur', 'châtaigne'] },
  { id: 'boulangerie', icone: '🥖', nom: 'Boulangerie',
    produits: ['Pain', 'Baguette', 'Pain de mie', 'Viennoiseries', 'Croissants', 'Pains au chocolat', 'Brioche', 'Pains burger'],
    mots: ['boule de pain', 'tradition', 'bagel', 'bun', 'wrap', 'tortilla', 'focaccia', 'ciabatta', 'fougasse', 'chausson', 'pain au raisin', 'pain pita', 'pita', 'galette des rois', 'pâtisserie', 'éclair', 'tarte'] },
  { id: 'viandes', icone: '🥩', nom: 'Viandes',
    produits: ['Steak haché', 'Poulet', 'Jambon', 'Lardons', 'Saucisses', 'Côtes de porc', 'Rôti', 'Viande hachée', 'Escalopes', 'Merguez', 'Saucisson'],
    mots: ['viande', 'steak', 'bavette', 'entrecôte', 'bœuf', 'boeuf', 'veau', 'porc', 'agneau', 'gigot', 'dinde', 'pintade', 'canard', 'magret', 'lapin', 'volaille', 'cuisse', 'aiguillette', 'filet mignon', 'côte de bœuf', 'côte de boeuf', 'côtelette',
      'chipolata', 'boudin', 'knack', 'saucisse de strasbourg', 'bacon', 'coppa', 'chorizo', 'salami', 'rosette', 'mortadelle', 'jambon cru', 'charcuterie', 'rillettes', 'terrine', 'pâté de campagne', 'pâté de foie', 'pâté en croûte', 'foie gras', 'foie',
      'boulette', 'hamburger', 'hachis', 'paupiette', 'brochette', 'andouillette', 'andouille', 'pancetta', 'haché', 'hachée', 'cordon bleu'] },
  { id: 'poisson', icone: '🐟', nom: 'Poisson',
    produits: ['Saumon', 'Cabillaud', 'Crevettes', 'Colin', 'Moules', 'Thon', 'Saumon fumé', 'Lieu noir', 'Surimi', 'Fruits de mer'],
    mots: ['poisson', 'truite', 'maquereau', 'sardine', 'hareng', 'sole', 'merlu', 'merlan', 'lieu', 'dorade', 'daurade', 'raie', 'lotte', 'flétan', 'haddock', 'églefin', 'julienne', 'gambas', 'calamar', 'encornet', 'seiche', 'poulpe', 'huître', 'bulot',
      'palourde', 'saint-jacques', 'coquille saint-jacques', 'noix de saint-jacques', 'crabe', 'homard', 'langoustine', 'langouste', 'anchois', 'tarama', 'dos de cabillaud'] },
  { id: 'cremerie', icone: '🧀', nom: 'Crèmerie',
    produits: ['Lait', 'Œufs', 'Beurre', 'Yaourts', 'Fromage', 'Gruyère râpé', 'Crème fraîche', 'Fromage blanc', 'Mozzarella', 'Pâte à tarte', 'Petits-suisses', 'Crèmes dessert'],
    mots: ['œuf', 'oeuf', 'crème', 'crème liquide', 'margarine', 'yogourt', 'skyr', 'faisselle', 'fromage râpé', 'gruyère', 'emmental', 'comté', 'parmesan', 'camembert', 'brie', 'chèvre', 'bûche de chèvre', 'roquefort', 'raclette', 'reblochon', 'feta',
      'mascarpone', 'ricotta', 'cheddar', 'cantal', 'beaufort', 'mimolette', 'coulommiers', 'saint-nectaire', 'morbier', 'boursin', 'kiri', 'vache qui rit', 'pâte feuilletée', 'pâte brisée', 'pâte sablée', 'pâte à pizza', 'levure fraîche', 'mousse au chocolat',
      'flan', 'liégeois', 'riz au lait', 'tofu', 'lait ribot'] },
  { id: 'surgeles', icone: '❄️', nom: 'Surgelés',
    produits: ['Frites', 'Haricots verts', 'Petits pois', 'Épinards', 'Poêlée de légumes', 'Pizza', 'Poisson pané', 'Nuggets', 'Lasagnes', 'Glace', 'Sorbet', 'Fruits rouges', 'Glaçons'],
    mots: ['surgelé', 'potatoes', 'pomme noisette', 'pomme dauphine', 'pomme duchesse', 'rösti', 'croquette de pomme de terre', 'ratatouille', 'crème glacée', 'bûche glacée', 'esquimau', 'cornet', 'bâtonnet glacé', 'nem', 'samoussa', 'quiche', 'hachis parmentier',
      'plat préparé', 'mélange de légumes', 'purée surgelée', 'vacherin glacé', 'légume surgelé'] },
  { id: 'epicerie', icone: '🥫', nom: 'Épicerie',
    produits: ['Pâtes', 'Riz', 'Farine', 'Sucre', 'Huile', 'Sauce tomate', 'Conserves', 'Sel', 'Poivre', 'Vinaigre', 'Moutarde', 'Chips'],
    mots: ['spaghetti', 'tagliatelle', 'coquillette', 'macaroni', 'penne', 'nouille', 'ravioli', 'gnocchi', 'semoule', 'couscous', 'quinoa', 'boulgour', 'blé', 'lentille', 'pois chiche', 'pois cassé', 'haricot', 'haricot rouge', 'haricot blanc', 'maïs', 'flageolet',
      'purée', 'soupe', 'bouillon', 'velouté', 'sauce', 'sauce soja', 'ketchup', 'mayonnaise', 'cornichon', 'olive', 'câpre', 'épice', 'curry', 'paprika', 'cumin', 'herbe de provence', 'tomate pelée', 'concentré de tomate', 'coulis de tomate', 'pulpe de tomate',
      'thon en boîte', 'sardine en boîte', 'boîte de', 'conserve', 'lait de coco', 'crème de coco', 'levure', 'levure chimique', 'sucre vanillé', 'maïzena', 'fécule', 'polenta', 'croûton', 'chapelure', 'cacahuète', 'pistache', 'noix', 'noix de cajou', 'noisette', 'amande',
      'fruit sec', 'raisin sec', 'pruneau', 'biscuit apéritif', 'biscuit apéro', 'apéritif', 'apéro', 'cracker', 'bretzel', 'gélatine', 'huile d\'olive', 'pesto', 'bolognaise', 'cassoulet', 'choucroute', 'crouton', 'chocolat pâtissier', 'cœur de palmier', 'coeur de palmier', 'sirop d\'érable'] },
  { id: 'petit_dej', icone: '🍪', nom: 'Petit-déj et goûter',
    produits: ['Café', 'Thé', 'Chocolat en poudre', 'Céréales', 'Confiture', 'Compote', 'Biscuits', 'Miel', 'Pâte à tartiner', 'Chocolat', 'Biscottes', 'Gâteaux'],
    mots: ['langue de chat', 'tisane', 'infusion', 'capsule de café', 'dosette', 'capsule', 'filtre à café', 'chicorée', 'cacao', 'nutella', 'muesli', 'granola', 'flocon d\'avoine', 'avoine', 'marmelade', 'gelée', 'beurre de cacahuète', 'cookie', 'madeleine', 'quatre-quarts', 'galette',
      'crêpe', 'gaufre', 'pancake', 'pain d\'épice', 'pain grillé', 'pain de seigle grillé', 'krisprolls', 'barre de céréales', 'barre chocolatée', 'bonbon', 'chewing-gum', 'tablette de chocolat', 'gourde de compote', 'gâteau sec', 'petit-beurre', 'petit écolier', 'boudoir', 'speculoos'] },
  { id: 'boissons', icone: '🥤', nom: 'Boissons',
    produits: ['Eau plate', 'Eau gazeuse', "Jus d'orange", 'Jus de pomme', 'Soda', 'Limonade', 'Sirop', 'Thé glacé', 'Bière', 'Cidre', 'Vin rouge', 'Vin blanc', 'Rosé', 'Champagne'],
    mots: ['eau', 'jus', 'coca', 'coca-cola', 'orangina', 'perrier', 'schweppes', 'ice tea', 'tonic', 'vin', 'crémant', 'prosecco', 'porto', 'muscat', 'rhum', 'whisky', 'vodka', 'gin', 'pastis', 'boisson', 'smoothie', 'nectar', 'panaché', 'lait d\'amande', 'lait de soja', 'lait d\'avoine'] },
  { id: 'entretien', icone: '🧽', nom: 'Entretien',
    produits: ['Lessive', 'Liquide vaisselle', 'Sacs poubelle', 'Éponges', 'Essuie-tout', 'Tablettes lave-vaisselle', 'Assouplissant', 'Nettoyant', 'Javel', 'Papier cuisson', 'Papier aluminium', 'Film alimentaire'],
    mots: ['sopalin', 'lave-vaisselle', 'eau de javel', 'produit vaisselle', 'produit ménager', 'produit d\'entretien', 'produit pour', 'produit wc', 'gel wc', 'bloc wc', 'détartrant', 'anticalcaire', 'dégraissant', 'désodorisant', 'vinaigre ménager', 'vinaigre blanc', 'bicarbonate', 'savon noir',
      'savon de marseille', 'sel régénérant', 'sel lave-vaisselle', 'liquide de rinçage', 'pastille lave-vaisselle', 'pastille wc', 'lingette ménagère', 'lave-glace', 'papier sulfurisé', 'papier alu', 'alu', 'sac congélation', 'sac de congélation', 'sac', 'boîte de conservation', 'serpillière', 'balai', 'gant ménage',
      'gant de ménage', 'pile', 'ampoule', 'allumette', 'bougie', 'insecticide', 'serviette en papier', 'débouche', 'déboucheur', 'nettoyant sol', 'détachant', 'adoucissant'] },
  { id: 'hygiene', icone: '🧴', nom: 'Hygiène et bébé',
    produits: ['Papier toilette', 'Savon', 'Gel douche', 'Shampoing', 'Dentifrice', 'Mouchoirs', 'Déodorant', 'Brosses à dents', 'Cotons', 'Couches', 'Lingettes bébé', 'Lait bébé'],
    mots: ['pq', 'papier wc', 'shampooing', 'après-shampoing', 'bain de bouche', 'fil dentaire', 'coton-tige', 'rasoir', 'mousse à raser', 'serviette hygiénique', 'tampon', 'protège-slip', 'crème solaire', 'crème hydratante', 'crème pour', 'crème mains', 'crème visage', 'lait corporel', 'lait corps',
      'lait pour le corps', 'lait infantile', 'lait de toilette', 'eau micellaire', 'eau de toilette', 'eau de cologne', 'parfum', 'maquillage', 'démaquillant', 'pansement', 'doliprane', 'médicament', 'désinfectant', 'sparadrap', 'petit pot', 'lingette', 'gel hydroalcoolique', 'laque', 'sérum physiologique', 'bébé'] },
  { id: 'animaux', icone: '🐾', nom: 'Animaux',
    produits: ['Croquettes chat', 'Croquettes chien', 'Pâtée chat', 'Pâtée chien', 'Friandises', 'Litière', 'Sacs à litière', 'Antiparasitaire'],
    mots: ['croquette', 'pâtée', 'foin', 'graine pour oiseau', 'granulé', 'os à mâcher', 'antipuce', 'anti-puce', 'vermifuge'] },
];

/** Article que l'appli ne reconnaît pas. Affichée seulement s'il y en a : ce n'est pas une rubrique à choisir. */
export const A_CLASSER = { id: 'a_classer', icone: '❓', nom: 'À classer', produits: [], mots: [] };
export const rayonNom = (id) => (RAYONS_COURSES.find((r) => r.id === id) ?? A_CLASSER).nom;
export const RAYON_IDS = [...RAYONS_COURSES, A_CLASSER].map((r) => r.id);
/** Proposés quand le foyer n'a pas encore d'habitudes. */
export const ARTICLES_COURANTS = ['Lait', 'Œufs', 'Pain', 'Beurre', 'Yaourts', 'Fromage', 'Fruits', 'Légumes frais', 'Pâtes', 'Jambon', 'Papier toilette', 'Eau plate'];

/** Comme normaliserNom, sans tirets ni apostrophes : « lave-vaisselle » = « lave vaisselle ». */
const cle = (s) => normaliserNom(String(s ?? '').replace(/['’\u2019-]/g, ' '));
const INDEX = new Map();
for (const r of RAYONS_COURSES) for (const n of [...r.produits, ...r.mots]) INDEX.set(cle(n), r.id);
const LONGUEUR_MAX = Math.max(...[...INDEX.keys()].map((k) => k.split(' ').length));

/** Aliment (ou objet) connu qui commence le nom, sinon qui y figure : « Filet de citrons » → « citron ». null si rien n'est reconnu. */
function motReconnu(nom) {
  const mots = cle(nom).split(' ').filter(Boolean);
  for (let debut = 0; debut < mots.length; debut++) {
    for (let n = Math.min(LONGUEUR_MAX, mots.length - debut); n > 0; n--) {
      const m = mots.slice(debut, debut + n).join(' ');
      if (INDEX.has(m)) return m;
    }
  }
  return null;
}

/** Rubrique d'un nom, d'après ce mot reconnu. null si rien n'est reconnu. */
export function rayonProbable(nom) {
  const mots = cle(nom).split(' ').filter(Boolean);
  if (!mots.length) return null;
  const a = (...l) => l.some((m) => mots.includes(m));
  if (a('surgele', 'surgelee', 'congele', 'congelee')) return 'surgeles';
  if (a('chat', 'chaton', 'chien', 'chiot') && !cle(nom).startsWith('langue de chat')) return 'animaux';
  if (a('bebe')) return 'hygiene';
  return INDEX.get(motReconnu(nom)) ?? null;
}

const CATEGORIE_DE_RAYON = { fruits_legumes: 1, viandes: 3, poisson: 4, boulangerie: 7, cremerie: 8 };
/** Catégorie du congélateur d'un produit tapé : l'aliment qui commence le nom, sinon celui qui y figure (« Filet de poulet »). null si inconnu. */
export function categorieProduit(nom, connus = []) {
  return categorieProbable(nom, connus) ?? CATEGORIE_DE_RAYON[rayonProbable(nom)] ?? null;
}

const RAYON_DE_CATEGORIE = { 1: 'surgeles', 2: 'surgeles', 3: 'viandes', 4: 'poisson', 5: 'surgeles', 7: 'boulangerie', 8: 'cremerie' };
/** Rubrique d'un article, avec sa catégorie du congélateur s'il en vient : « Poulet curry » rangé en Plats n'est pas une viande. */
export function rayonArticle(produit, categorieId = null) {
  const r = rayonProbable(produit);
  if (categorieId === 2 && ['viandes', 'poisson', 'fruits_legumes'].includes(r)) return 'surgeles';
  return r ?? RAYON_DE_CATEGORIE[categorieId] ?? A_CLASSER.id;
}

// Rubriques dont un article peut aller au congélateur, avec la catégorie prise à défaut d'un aliment reconnu.
// Crèmerie : seulement ce que l'appli sait congeler (beurre, gruyère…), jamais tout le rayon.
const CONGELABLES = { fruits_legumes: 1, viandes: 3, poisson: 4, boulangerie: 7, surgeles: 2, cremerie: null, a_classer: null };
// Fruits et légumes qui supportent mal la congélation : pas proposés au rangement (on peut toujours les ajouter avec « + »).
const NON_CONGELABLES = new Set(['salade', 'laitue', 'mâche', 'roquette', 'endive', 'concombre', 'radis', 'pastèque', 'pomme de terre', 'patate'].map(cle));
/**
 * Catégorie du congélateur d'un article acheté, ou null s'il ne se congèle pas : décide s'il est proposé au rangement.
 * `dejaRange` : catégorie où le foyer range déjà ce produit ; `habituels` : [{ produit, categorie_id }] proposés par l'appli.
 */
export function categorieArticle(produit, rayon, { dejaRange = null, habituels = [] } = {}) {
  if (dejaRange === CATEGORIE_A_CLASSER) dejaRange = null;
  if (dejaRange) return dejaRange;
  if (!(rayon in CONGELABLES)) return null;
  const mot = motReconnu(produit);
  if (rayon === 'fruits_legumes' && NON_CONGELABLES.has(mot)) return null;
  const large = CONGELABLES[rayon] !== null;
  return categorieProbable(produit, habituels, { large }) ?? (large && mot ? categorieProbable(mot) : null) ?? CONGELABLES[rayon];
}
