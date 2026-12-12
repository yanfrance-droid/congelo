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
export function enrichir(item, dureeMois, today, seuil) {
  const limite = dateLimite(item.congele_le, dureeMois, item.prolongation_mois || 0);
  const jours = daysBetween(today, limite);
  return { ...item, date_limite: limite, jours_restants: jours, statut: statut(jours, seuil) };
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
