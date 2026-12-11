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

/** Texte court affiché sur une ligne : « reste 12 j », « dépassé de 5 j ». */
export function texteRestant(jours) {
  if (jours < 0) return `dépassé de ${-jours} j`;
  if (jours === 0) return "aujourd'hui";
  if (jours < 60) return `reste ${jours} j`;
  return `reste ${Math.round(jours / 30)} mois`;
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
