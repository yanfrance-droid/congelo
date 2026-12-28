// Congélo — interface (smartphone d'abord, PC ensuite). Aucune dépendance.
import { texteRestant, todayParis, addMonths, paquets, STATUTS, dureeTexte, poidsTexte, paquetsPoids, POIDS_RAPIDES, dureeConservation, DUREES_PRODUITS, SOURCES_DUREES, CATEGORIE_A_CLASSER, chercherArticles, normaliserNom, DUREES_CHOIX, SURGELE_CHOIX, dateLimite, adresseNextcloud } from './logic.js';
import { RAYONS_COURSES, A_CLASSER, ARTICLES_COURANTS, rayonProbable, rayonArticle, categorieProduit } from './rayons.js';

// ---------- Utilitaires ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// PC = grand écran ET souris (D-045) : une tablette, même large, garde l'écran tactile. Même condition dans styles.css.
const PC = matchMedia('(min-width: 1024px) and (pointer: fine)');
const isDesk = () => PC.matches;
const fmtDate = (iso) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const vibrate = (ms = 15) => { try { navigator.vibrate?.(ms); } catch { /* non pris en charge */ } };

function deviceId() {
  const gen = () => 'd-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  try {
    let id = localStorage.getItem('congelo.device');
    if (!id) { id = gen(); localStorage.setItem('congelo.device', id); }
    return id;
  } catch {
    window.__dev ??= gen();
    return window.__dev;
  }
}
const DEVICE = deviceId();

// ---------- État ----------
let S = null; // état renvoyé par /api/state
const ui = {
  ouverts: new Set(), // sections <details data-keep> ouvertes : restent ouvertes après un rafraîchissement
  view: 'stock',
  tile: null, // depasse | bientot | ok
  cat: null,
  search: '',
  sort: { col: 'date_limite', dir: 1 },
  histCat: null,
  histMotif: null,
  invCat: null,
  reg: null, // partie des réglages ouverte (null = sommaire)
  lieu: null, // filtre du stock par congélateur (null = tous)
  invLieu: null, // congélateur en cours de vérification
  invActif: null, // produit en cours de correction pendant la vérification : il garde sa place et ses boutons
  invEnBas: false, // … rouvert avec « Modifier », il reste en bas de la liste
  addDate: null, // date choisie (mode inventaire) ; null = aujourd'hui
};

const VIEWS = [
  { id: 'stock', label: 'Stock', ico: '🧊' },
  { id: 'courses', label: 'Courses', ico: '🛒' },
  { id: 'historique', label: 'Historique', ico: '🕘' },
  { id: 'inventaire', label: 'Vérifier', ico: '📋', pcSeulement: true }, // smartphone : bouton dans le Stock
  { id: 'reglages', label: 'Réglages', ico: '⚙️' },
];

// ---------- API ----------
// Délai maximal d'attente du serveur : court pour l'usage courant, long pour les sauvegardes.
const TIMEOUT_MS = 15000;
const TIMEOUT_LONG_MS = 180000;

async function api(method, url, body, { timeout = TIMEOUT_MS } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { 'X-Device-Id': DEVICE, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout?.(timeout), // absent sur les très vieux navigateurs : pas de délai
    });
  } catch (e) {
    setOnline(false);
    if (e?.name === 'TimeoutError') {
      throw Object.assign(new Error(method === 'GET'
        ? 'Le serveur ne répond pas. Vérifiez le Wi-Fi ou Tailscale, puis réessayez.'
        : "Le serveur ne répond pas : l'action a peut-être été enregistrée. Vérifiez la liste avant de recommencer."), { reseau: true });
    }
    const err = new Error('Pas de connexion au serveur. Vérifiez le Wi-Fi ou Tailscale, puis réessayez.');
    err.reseau = true;
    throw err;
  }
  setOnline(true);
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw Object.assign(new Error(data?.error || `Erreur ${res.status}`), { status: res.status });
  return data;
}

function setOnline(ok) {
  $('#net-status').hidden = ok;
}

/** Relit l'état et redessine. `auto` : personne ne l'a demandé (minuterie, retour dans l'appli) → l'écran ne bouge pas (D-048). */
let etatTour = 0; // chaque lecture ou action a son numéro : une réponse en retard n'écrase jamais une plus récente
let etatAffiche = 0;
async function refresh({ auto = false } = {}) {
  const tour = ++etatTour;
  try {
    const etat = await api('GET', '/api/state');
    if (auto && S) {
      await listeCalme();
      if (tour !== etatTour || occupe()) return; // une action ou une saisie a commencé : on repassera
    } else if (tour < etatAffiche) return;
    etatAffiche = tour;
    const premier = !S;
    S = etat;
    render(auto && !premier);
  } catch (e) {
    if (!S) $('#view').innerHTML = `<div class="empty"><div class="big">📡</div><p>${esc(e.message)}</p><button class="btn primary" data-action="retry">Réessayer</button></div>`;
  }
}

/** Exécute une action, rafraîchit, affiche le bandeau avec « Annuler ». */
async function act(method, url, body, message, { undo = true } = {}) {
  const sortie = url.match(/^\/api\/items\/(\d+)\/sortie$/);
  const item = sortie ? S?.stock.find((i) => i.id === Number(sortie[1])) : null;
  try {
    const r = await api(method, url, body);
    vibrate();
    await refresh();
    if (typeof message === 'function') message = message(r);
    const actions = undo ? [{ label: 'Annuler', fn: doUndo }] : [];
    // Dernier paquet sorti (pas jeté) : une touche pour l'ajouter à la liste de courses (D-032).
    // Un plat fait maison n'est pas proposé : il ne s'achète pas (D-041).
    if (item && r?.reste === 0 && !r.sur_liste && body?.motif !== 'jeté') {
      if (!r.fait_maison) actions.unshift({ label: '🛒 Courses', fn: () => ajouterAuxCourses({ produit: item.produit, categorie_id: item.categorie_id, origine: 'dernier' }) });
      message = `${message} · c'était le dernier`;
    }
    // « Tout sorti » : les derniers paquets consommés sont proposés ensemble, en une touche.
    const derniers = r?.derniers ?? [];
    if (derniers.length) {
      actions.unshift({ label: '🛒 Courses', fn: () => ajouterDerniersAuxCourses(derniers) });
      message = `${message} · ${derniers.length === 1 ? `${derniers[0].produit} : c'était le dernier` : `${derniers.length} produits finis`}`;
    }
    if (message) toast(message, actions);
    return r;
  } catch (e) {
    toast(e.message, null, true);
    throw e;
  }
}

// Anti-rafale : une touche à la fois, et deux touches identiques à moins d'une demi-seconde comptent pour une (D-037).
// « Rétablir » juste après « Annuler » reste possible : c'est un autre geste, pas une rafale.
let undoOccupe = false;
const undoDernier = { undo: 0, redo: 0 };
function undoPermis(sens) {
  const t = Date.now();
  if (undoOccupe || t - undoDernier[sens] < 600) return false;
  undoDernier[sens] = t;
  return true;
}
async function doUndo() {
  if (!undoPermis('undo')) return;
  undoOccupe = true;
  try {
    const r = await api('POST', '/api/undo');
    await refresh();
    $('#sheet-root .sheet')?._maj?.();
    toast(`Annulé : ${r.libelle}`, { label: 'Rétablir', fn: doRedo });
  } catch (e) { toast(e.message, null, true); } finally { undoOccupe = false; }
}
async function doRedo() {
  if (!undoPermis('redo')) return;
  undoOccupe = true;
  try {
    const r = await api('POST', '/api/redo');
    await refresh();
    $('#sheet-root .sheet')?._maj?.();
    toast(`Rétabli : ${r.libelle}`, { label: 'Annuler', fn: doUndo });
  } catch (e) { toast(e.message, null, true); } finally { undoOccupe = false; }
}

// ---------- Bandeau (toast) ----------
let toastTimer;
function toast(text, action = null, error = false) {
  const t = $('#toast');
  const actions = (Array.isArray(action) ? action : [action]).filter(Boolean);
  t.className = error ? 'error' : '';
  t.innerHTML = `<span>${esc(text)}</span>${actions.map((a, k) => `<button type="button" data-t="${k}">${esc(a.label)}</button>`).join('')}`;
  t.hidden = false;
  // Panneau ouvert : le panneau se décale vers le haut de la hauteur du message (voir styles.css).
  document.documentElement.style.setProperty('--toast-h', `${t.offsetHeight}px`);
  document.body.classList.add('toast-on');
  t.querySelectorAll('button').forEach((b) => { b.onclick = () => { hideToast(); actions[Number(b.dataset.t)].fn(); }; });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, error ? 6000 : 5000);
}
function hideToast() {
  $('#toast').hidden = true;
  document.body.classList.remove('toast-on');
}

// ---------- Panneaux ----------
function openSheet(html, { onClose } = {}) {
  closeSheet();
  const root = $('#sheet-root');
  document.body.classList.add('sheet-open');
  root.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const sheet = $('.sheet', root);
  $('.scrim', root).onclick = closeSheet;
  root._onClose = onClose;
  // Glisser vers le bas pour fermer.
  let y0 = null;
  sheet.addEventListener('touchstart', (e) => { if (sheet.scrollTop <= 0) y0 = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchend', (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) closeSheet(); y0 = null; });
  return sheet;
}
function closeSheet() {
  const root = $('#sheet-root');
  const cb = root._onClose;
  root._onClose = null;
  root.innerHTML = '';
  document.body.classList.remove('sheet-open');
  cb?.();
}

function confirmDialog(text, okLabel) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'confirm';
    d.innerHTML = `<p>${esc(text)}</p><div class="btn-row"><button class="btn" value="no">Annuler</button><button class="btn danger" value="yes">${esc(okLabel)}</button></div>`;
    document.body.append(d);
    d.querySelectorAll('button').forEach((b) => (b.onclick = () => { d.close(); d.remove(); resolve(b.value === 'yes'); }));
    d.showModal();
  });
}

// ---------- L'écran ne bouge jamais tout seul (D-048) ----------
let dernierDefilement = -Infinity;
window.addEventListener('scroll', () => { dernierDefilement = performance.now(); }, { passive: true });
/** Attend que la liste soit immobile : on ne redessine pas pendant que quelqu'un fait défiler. */
async function listeCalme() {
  while (performance.now() - dernierDefilement < 400) await new Promise((ok) => { setTimeout(ok, 150); });
}
/** Panneau ouvert, balayage ou saisie en cours : le rafraîchissement automatique attend son prochain passage. */
function occupe() {
  if ($('#sheet-root .sheet') || swipeEnCours) return true;
  if (ui.view === 'reglages') return false; // les réglages gardent eux-mêmes la saisie en cours
  return !!document.activeElement?.matches('input:not(#search), select, textarea');
}
/** Écran et filtres affichés : tant que rien n'y change, un nouveau dessin garde la place de la liste. */
const cleEcran = () => JSON.stringify([ui.view, ui.tile, ui.cat, ui.lieu, ui.search, ui.sort, ui.histTab, ui.histPage, ui.histCat, ui.histMotif, ui.histDepuis, ui.bilanMois, ui.invCat, ui.invLieu, ui.reg]);

// Rangées de filtres et tableaux qui défilent sur le côté : repérés par ce qu'ils contiennent.
const surLeCote = (el) => [...el.querySelectorAll('.chips, .table-cadre')].map((e) => [Object.keys(e.querySelector('button')?.dataset ?? {})[0] + e.className, e]);
// Lignes visibles, pour garder celle qu'on lit sous les yeux si une autre est ajoutée ou retirée au-dessus.
const LIGNES = '[data-swipe], [data-row], [data-coche], [data-restore], .inv-item [data-id]';
const cleLigne = (e) => e.dataset.swipe ?? e.dataset.row ?? e.dataset.coche ?? e.dataset.restore ?? e.dataset.id;
function lignesVisibles(el) {
  const m = new Map();
  for (const e of el.querySelectorAll(LIGNES)) {
    const r = e.getBoundingClientRect();
    if (r.bottom > 60 && r.top < window.innerHeight && !m.has(cleLigne(e))) m.set(cleLigne(e), r.top);
  }
  return m;
}

/**
 * Seule façon d'écrire le contenu d'un écran ou de la zone pouce. Renvoie false si rien n'a été touché.
 * `auto` et même contenu : on ne touche à rien. Sinon la page reste où elle était, et les filtres aussi.
 */
function ecrire(el, html, auto = false) {
  if (auto && el._html === html) return false;
  const y = window.scrollY;
  const cle = cleEcran();
  const reperes = auto && y > 0 && el.id === 'view' && el._cle === cle ? lignesVisibles(el) : null;
  const cotes = el._vue === ui.view ? new Map(surLeCote(el).filter(([, e]) => e.scrollLeft > 0).map(([k, e]) => [k, e.scrollLeft])) : new Map();
  const chercher = auto && document.activeElement?.id === 'search' ? document.activeElement.selectionStart : null;
  el.innerHTML = html;
  el._html = html;
  el._cle = cle;
  el._vue = ui.view;
  if (cotes.size) for (const [k, e] of surLeCote(el)) if (cotes.has(k)) e.scrollLeft = cotes.get(k);
  if (chercher !== null && $('#search')) { $('#search').focus({ preventScroll: true }); $('#search').setSelectionRange(chercher, chercher); }
  if (el.id !== 'view' || !y) return true;
  let cible = y;
  if (reperes?.size) {
    // Décalage du plus grand nombre : une ligne partie ailleurs (cochée, vérifiée) n'entraîne pas la page.
    const apres = window.scrollY;
    const ecarts = [];
    for (const e of el.querySelectorAll(LIGNES)) {
      const k = cleLigne(e);
      if (reperes.has(k)) { ecarts.push(e.getBoundingClientRect().top + apres - y - reperes.get(k)); reperes.delete(k); }
    }
    ecarts.sort((a, b) => a - b);
    if (ecarts.length) cible = y + ecarts[Math.floor(ecarts.length / 2)];
  }
  if (Math.abs(window.scrollY - cible) > 1) window.scrollTo(0, cible);
  return true;
}

// ---------- Zone pouce (smartphone) ----------
let bannersHtml = ''; // bandeaux du moment : en haut sur PC, dans la zone pouce sur smartphone
function setDock(html, auto = false) {
  const d = $('#dock');
  if (ecrire(d, isDesk() ? '' : bannersHtml + html, auto)) mesurerDock();
}
function mesurerDock() {
  const d = $('#dock');
  document.documentElement.style.setProperty('--dock-h', `${d.innerHTML ? d.offsetHeight : 0}px`);
}
// Le bouton dit ce qu'il va défaire (« ↶ Ajout Poulet ») : on ne défait jamais à l'aveugle (D-037).
const undoChip = () => (S.undo.canUndo ? `<button class="undo-chip" data-action="undo" aria-label="Annuler : ${esc(S.undo.undoLabel || '')}"><span aria-hidden="true">↶</span><span class="undo-txt">${esc(S.undo.undoLabel || '')}</span></button>` : '');

// ---------- Rendu général ----------
function catById(id) { return S.categories.find((c) => c.id === id); }
/** Catégories à choisir : toutes, sauf « À classer » (D-044). */
const catsChoix = () => S.categories.filter((c) => c.id !== CATEGORIE_A_CLASSER);
/** Produit pas reconnu : les catégories, à toucher. */
const aClasserHtml = (attr, titre, aide) => `<div class="a-classer"><b>❓ ${titre}</b> <span class="small muted">${aide}</span>
      <div class="chips" role="group" aria-label="Classer">${catsChoix().map((x) => `<button class="chip" data-${attr}="${x.id}">${x.icone} ${esc(x.nom)}</button>`).join('')}</div></div>`;
/** Catégories à montrer : « À classer » seulement si un produit y est. */
const catsVisibles = (avecAClasser = S.stock.some((i) => i.categorie_id === CATEGORIE_A_CLASSER)) => (avecAClasser ? S.categories : catsChoix());
const dureeDeCategorie = (c) => ({ [CATEGORIE_A_CLASSER]: 'durée par défaut', 8: 'durée des beurres et fromages' }[c.id] ?? `durée des ${c.nom.toLowerCase()}`);

/** Durée retenue pour ce produit : choisie par le foyer (D-038), du produit (D-029), sinon de la catégorie. */
function dureeDe(produit, categorieId, { sansChoix = false } = {}) {
  return dureeConservation(produit, categorieId, catById(categorieId).duree_mois, sansChoix ? null : S.durees_perso);
}
const moisTexte = (m) => (m === 12 ? '1 an' : `${m} mois`);
/** « Se garde 3 mois » + d'où vient la durée. `choix` : durée choisie dans le panneau, pas encore enregistrée ; `surgele` : paquet acheté surgelé. */
function gardeTexte(produit, categorieId, choix = null, surgele = null) {
  if (surgele) return `Se garde ${moisTexte(surgele)} au congélateur <span class="muted">· ❄️ acheté surgelé</span>`;
  const c = catById(categorieId);
  const d = choix ? { mois: choix, source: 'perso' } : dureeDe(produit, categorieId);
  const mois = moisTexte(d.mois);
  if (d.source === 'perso') return `Se garde ${mois} au congélateur <span class="muted">· votre choix</span>`;
  return d.source
    ? `Se garde ${mois} au congélateur <span class="muted">· conseil ${esc(SOURCES_DUREES[d.source].nom.split(' (')[0])}</span>`
    : `Se garde ${mois} au congélateur <span class="muted">· ${esc(dureeDeCategorie(c))}</span>`;
}
/** Réglages : les durées choisies par le foyer, avec « Oublier » pour revenir au conseil. */
function vosDureesHtml() {
  const l = Object.entries(S.durees_perso ?? {}).map(([cle, mois]) => {
    const [cat, nom] = [Number(cle.split('|')[0]), cle.slice(cle.indexOf('|') + 1)];
    return { cat, nom: nom.charAt(0).toUpperCase() + nom.slice(1), mois };
  }).filter((x) => catById(x.cat)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  if (!l.length) return '<p class="small muted">Vos durées : aucune. Touchez « ⏱ Se garde… » à l\'ajout ou dans la fiche d\'un produit pour en choisir une.</p>';
  return `<h3 class="small">Vos durées <span class="muted">(${l.length})</span></h3>
    <table class="durees-table"><tbody>${l.map((x) => `<tr><td>${catById(x.cat).icone} ${esc(x.nom)}</td><td><b>${moisTexte(x.mois)}</b></td>
      <td><button class="btn" data-oublier-duree="${esc(x.nom)}" data-cat="${x.cat}" aria-label="Oublier la durée de ${esc(x.nom)}">Oublier</button></td></tr>`).join('')}</tbody></table>`;
}

/** Choix de la durée (facultatif) : 1 à 12 mois, et « Conseil » pour revenir à la durée conseillée. */
function dureeChipsHtml(produit, categorieId, choix, attr) {
  const conseil = dureeDe(produit, categorieId, { sansChoix: true }).mois;
  const actuelle = choix ?? dureeDe(produit, categorieId).mois;
  return `<div class="chips poids durees" role="group" aria-label="Se garde combien de temps">
    ${DUREES_CHOIX.map((m) => `<button class="chip" data-${attr}="${m}" aria-pressed="${actuelle === m}">${moisTexte(m)}</button>`).join('')}
    <button class="chip" data-${attr}="conseil" aria-pressed="false">Conseil (${moisTexte(conseil)})</button>
  </div>`;
}

/** Paquet acheté surgelé (facultatif, D-040) : une durée d'après la date du paquet, jamais une date à saisir (règle 6). */
function surgeleChipsHtml(actuel, attr) {
  return `<div class="chips poids surgele" role="group" aria-label="Acheté surgelé, durée d'après le paquet">
    ${SURGELE_CHOIX.map((m) => `<button class="chip" data-${attr}="${m}" aria-pressed="${actuel === m}">${moisTexte(m)}</button>`).join('')}
  </div>`;
}

// ---------- Congélateurs (D-026) ----------
// Avec un seul congélateur, l'appli n'en parle pas : rien ne change par rapport à avant.
const plusieursLieux = () => (S.congelateurs?.length ?? 0) > 1;
const lieuNom = (id) => S.congelateurs.find((f) => f.id === id)?.nom ?? '';
/** Dernier congélateur utilisé sur ce téléphone, sinon le premier. */
function lieuParDefaut() {
  let id = null;
  try { id = Number(localStorage.getItem('congelo.congelateur')); } catch { /* stockage indisponible */ }
  return S.congelateurs.some((f) => f.id === id) ? id : S.congelateurs[0]?.id;
}
function memoriserLieu(id) { try { localStorage.setItem('congelo.congelateur', String(id)); } catch { /* stockage indisponible */ } }
function lieuChips(current, attr, { tous = true, label = 'Congélateurs' } = {}) {
  return `<div class="chips lieux" role="group" aria-label="${label}">
    ${tous ? `<button class="chip" data-${attr}="" aria-pressed="${!current}">📍 Tous</button>` : ''}
    ${S.congelateurs.map((f) => `<button class="chip" data-${attr}="${f.id}" aria-pressed="${current === f.id}">${tous ? '' : '📍 '}${esc(f.nom)}</button>`).join('')}
  </div>`;
}
const lieuTag = (id) => (plusieursLieux() ? ` <span class="lieu">📍 ${esc(lieuNom(id))}</span>` : '');

function render(auto = false) {
  if (!S) return;
  renderCadre(auto);
  renderBanners(auto);
  // La zone pouce n'est vidée qu'en changeant d'écran : la vider à chaque fois raccourcissait la page, qui remontait.
  if (isDesk() || $('#dock')._vue !== ui.view) setDock('');
  ({ stock: viewStock, courses: viewCourses, historique: viewHistorique, inventaire: viewInventaire, reglages: viewReglages })[ui.view](auto);
}

/** Titre, menus et boutons annuler / rétablir : tout sauf le contenu de l'écran. */
function renderCadre(auto = false) {
  const title = VIEWS.find((v) => v.id === ui.view).label;
  $('#view-title').textContent = ui.view === 'stock' ? 'Mon congélateur' : title;
  document.title = `Congélo — ${title}`;

  const nbCourses = S.courses?.liste.filter((c) => c.etat === 'a_acheter').length ?? 0;
  const badge = (v) => (v.id === 'courses' && nbCourses ? `<span class="badge" aria-label="${nbCourses} à acheter">${nbCourses}</span>` : '');
  ecrire($('.side-nav'), VIEWS.map((v) => `<button data-view="${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}><span aria-hidden="true">${v.ico}</span>${v.label}${badge(v)}</button>`).join(''), auto);
  const mob = VIEWS.filter((v) => !v.pcSeulement).map((v) => `<button data-view="${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true">${v.ico}${badge(v)}</span>${v.label}</button>`);
  mob.splice(2, 0, '<span class="spacer"></span>');
  const fab = $('.fab');
  if (fab) fab.setAttribute('aria-label', ui.view === 'courses' ? 'Ajouter aux courses' : 'Ajouter un produit');
  ecrire($('.bottom-nav'), mob.join(''), auto);

  const fenetre = `Rien à annuler depuis ${S.undo.fenetre_min ?? 10} minutes`;
  document.querySelectorAll('.toolbar [data-action="undo"]').forEach((b) => {
    b.disabled = !S.undo.canUndo;
    b.title = S.undo.undoLabel ? `Annuler : ${S.undo.undoLabel} (Ctrl+Z)` : fenetre;
    b.setAttribute('aria-label', S.undo.undoLabel ? `Annuler : ${S.undo.undoLabel}` : 'Annuler');
    b.innerHTML = `<span aria-hidden="true">↶</span>${S.undo.undoLabel ? `<span class="undo-txt">${esc(S.undo.undoLabel)}</span>` : ''}`;
  });
  document.querySelectorAll('.toolbar [data-action="redo"]').forEach((b) => {
    b.disabled = !S.undo.canRedo;
    b.title = S.undo.redoLabel ? `Rétablir : ${S.undo.redoLabel} (Ctrl+Y)` : 'Rien à rétablir';
    b.setAttribute('aria-label', S.undo.redoLabel ? `Rétablir : ${S.undo.redoLabel}` : 'Rétablir');
  });
}

function renderBanners(auto = false) {
  const b = [];
  if (S.sauvegarde.alerte) b.push(`<div class="banner err"><span>⚠️ ${esc(S.sauvegarde.message)}</span><button data-view="reglages" data-partie="sauvegardes">Voir</button></div>`);
  if (S.inventaire.enCours && ui.view !== 'inventaire') {
    const p = S.inventaire.progression;
    b.push(`<div class="banner info"><span>📋 Vérification en cours : ${p.faits} / ${p.total}</span><button data-view="inventaire">Reprendre</button></div>`);
  } else if (S.inventaire.rappel && ui.view === 'stock') {
    b.push(`<div class="banner info"><span>📋 Le congélateur n'a pas été vérifié depuis un moment</span><button data-view="inventaire">Vérifier</button></div>`);
  }
  bannersHtml = b.join('');
  ecrire($('#banners'), isDesk() ? bannersHtml : '', auto);
}

// ---------- Vue Stock ----------
function filteredStock() {
  let items = S.stock;
  if (ui.tile) items = items.filter((i) => i.statut === ui.tile);
  if (ui.cat) items = items.filter((i) => i.categorie_id === ui.cat);
  if (ui.lieu && plusieursLieux()) items = items.filter((i) => i.congelateur_id === ui.lieu);
  if (ui.search) {
    const q = ui.search.toLowerCase();
    items = items.filter((i) => i.produit.toLowerCase().includes(q));
  }
  return items;
}

function tilesHtml() {
  const t = S.tuiles;
  const prochain = (k) => S.stock.find((i) => i.statut === k);
  const detail = (k) => {
    const p = prochain(k);
    return p ? `${esc(p.produit)} · ${texteRestant(p.jours_restants)}` : SOUS_TITRES[k]();
  };
  const tile = (k) => `<button class="tile ${k}" data-tile="${k}" aria-pressed="${ui.tile === k}" ${t[k] ? '' : 'disabled'}>
    <span class="l">${STATUTS[k]}</span><span class="n">${t[k]}</span><span class="d">${t[k] ? detail(k) : 'aucun'}</span></button>`;
  const total = S.stock.reduce((n, i) => n + i.quantite, 0);
  const lieux = plusieursLieux() ? S.congelateurs.map((f) => `<span>📍 ${esc(f.nom)} <b>${f.produits}</b></span>`).join('') : '';
  return `<div class="tiles desk">
    ${tile('depasse')}${tile('bientot')}${tile('ok')}
    <div class="tile total"><span class="l">Au congélateur</span><span class="n">${S.stock.length}</span><span class="d">produits · ${paquets(total)}</span>${lieux ? `<span class="lieux-total">${lieux}</span>` : ''}</div>
  </div>`;
}

function catChips(current, attr, cats = catsVisibles()) {
  return `<div class="chips" role="group" aria-label="Catégories">
    <button class="chip" data-${attr}="" aria-pressed="${!current}">Tout</button>
    ${cats.map((c) => `<button class="chip" data-${attr}="${c.id}" aria-pressed="${current === c.id}">${c.icone} ${esc(c.nom)}</button>`).join('')}
  </div>`;
}

// Une ligne du stock (smartphone) : nom, paquets, délai en mots simples, et un bouton « Sortir 1 » visible.
// Glisser la ligne vers la gauche fait la même chose que le bouton.
function rowHtml(i) {
  const c = catById(i.categorie_id);
  return `<li class="row-wrap"><div class="swipe-hint">Sortir 1 →</div>
    <div class="row stock-row st-${i.statut}" data-swipe="${i.id}">
      <button class="row-main" data-item="${i.id}" aria-label="${esc(i.produit)}, ${paquetsPoids(i.quantite, i.poids_g)}, ${texteRestant(i.jours_restants)}${plusieursLieux() ? `, ${esc(lieuNom(i.congelateur_id))}` : ''} : ouvrir la fiche">
        <span class="cat" aria-hidden="true">${c.icone}</span>
        <span class="main"><span class="name">${esc(i.produit)}${i.surgele_mois ? ' <span title="acheté surgelé">❄️</span>' : ''}${i.prolongation_mois ? ' <span title="déjà gardé plus longtemps">⏳</span>' : ''}</span>
          <span class="when ${i.statut}">${texteRestant(i.jours_restants)}</span>
          <span class="meta">${paquetsPoids(i.quantite, i.poids_g)}${plusieursLieux() ? ` · 📍 ${esc(lieuNom(i.congelateur_id))}` : ''}</span></span>
      </button>
      <button class="row-out" data-out="${i.id}" aria-label="Sortir 1 paquet : ${esc(i.produit)}">Sortir 1</button>
    </div></li>`;
}

const SOUS_TITRES = {
  depasse: () => 'date atteinte',
  bientot: () => `moins de ${S.reglages.seuil_alerte_jours} jours`,
  ok: () => 'rien ne presse',
};

/** Phrase de résumé en haut de l'accueil (lecture seule). */
function resumeHtml() {
  const t = S.tuiles;
  const total = S.stock.reduce((n, i) => n + i.quantite, 0);
  const prod = (n) => `${n} produit${n > 1 ? 's' : ''}`;
  const parLieu = plusieursLieux()
    ? `<br><span class="sep"> · </span>${S.congelateurs.map((f) => `📍 ${esc(f.nom)} ${f.produits}`).join(' · ')}` : '';
  const cpt = (k) => `<div class="cpt ${k} ${t[k] ? '' : 'zero'}"><b>${t[k]}</b><span>${STATUTS[k]}</span></div>`;
  return `<div class="resume"><div class="compteurs">${cpt('depasse')}${cpt('bientot')}${cpt('ok')}</div>
    <p class="muted small">${prod(S.stock.length)} · ${paquets(total)} au congélateur${parLieu}</p></div>`;
}

function viewStock(auto = false) {
  const items = filteredStock();
  const v = $('#view');
  if (isDesk()) return viewStockDesk(items, auto);
  let list;
  if (!S.stock.length) {
    list = `<div class="empty"><div class="big">🧊</div><p>Le congélateur est vide.<br>Touchez <b>＋</b> en bas pour ajouter un produit.</p></div>`;
  } else if (!items.length) {
    list = `<div class="empty"><p>Rien ici avec ces filtres.</p></div>`;
  } else {
    // Trois sections, de la plus urgente à la moins urgente.
    const sections = ['depasse', 'bientot', 'ok'].map((k) => {
      const its = items.filter((i) => i.statut === k);
      if (!its.length) return '';
      const traiter = k === 'depasse' && its.length > 1
        ? `<button class="section-action" data-tile="depasse">Tout traiter</button>` : '';
      return `<li class="section-title ${k}"><span><b>${STATUTS[k]}</b> <span class="muted">· ${SOUS_TITRES[k]()}</span></span>${traiter}</li>
        ${its.map(rowHtml).join('')}`;
    }).join('');
    list = `<ul class="list">${sections}</ul>`;
  }
  const neuf = ecrire(v, `<div class="list-bottom">${S.stock.length ? resumeHtml() : ''}${list}</div>`, auto);
  // « Vérifier » est une action : à part des filtres, toujours visible.
  // Congélateur vide : rien à filtrer, mais on peut commencer par un inventaire.
  setDock(S.stock.length
    ? `<div class="dock-stock"><div class="filtres">${plusieursLieux() ? lieuChips(ui.lieu, 'lieu') : ''}${catChips(ui.cat, 'cat').replace('<button class="chip"', `${undoChip()}<button class="chip"`)}</div>
      <button class="verif-btn" data-view="inventaire" aria-label="Vérifier le congélateur"><span class="e" aria-hidden="true">📋</span>Vérifier</button></div>`
    : `<div class="btn-row vide">${undoChip()}<button class="btn" data-view="inventaire" aria-label="Vérifier le congélateur">📋 Vérifier</button></div>`, auto);
  if (neuf) bindSwipes(v);
}

function viewStockDesk(items, auto) {
  const { col, dir } = ui.sort;
  const sorted = [...items].sort((a, b) => {
    const cle = (x) => (col === 'categorie' ? catById(x.categorie_id).nom : col === 'lieu' ? lieuNom(x.congelateur_id) : (x[col] ?? 0));
    const va = cle(a);
    const vb = cle(b);
    return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr')) * dir;
  });
  const th = (c, l) => `<th class="c-${c}"><button data-sort="${c}">${l}${col === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  ecrire($('#view'), tilesHtml() + `
    <div class="toolbar-row">
      <input type="text" id="search" placeholder="Rechercher un produit…" value="${esc(ui.search)}" aria-label="Rechercher">
      ${catChips(ui.cat, 'cat').replace('class="chips"', 'class="chips" style="padding:0"')}
      ${plusieursLieux() ? lieuChips(ui.lieu, 'lieu').replace('class="chips lieux"', 'class="chips lieux" style="padding:0"') : ''}
      <span style="flex:1"></span>
      <a class="btn" href="/api/export/stock.csv">Export CSV</a>
    </div>
    ${sorted.length ? `<div class="table-cadre"><table class="data stock"><thead><tr>${plusieursLieux() ? th('lieu', 'Congélateur') : ''}${th('categorie', 'Catégorie')}${th('produit', 'Produit')}${th('poids_g', 'Poids (g)')}${th('quantite', 'Qté')}${th('congele_le', 'Congelé le')}${th('date_limite', 'À consommer avant')}<th>État</th><th class="actions"></th></tr></thead><tbody>
    ${sorted.map((i) => {
      const c = catById(i.categorie_id);
      return `<tr data-row="${i.id}" class="st-${i.statut}">
        ${plusieursLieux() ? `<td><select data-edit="congelateur_id" aria-label="Congélateur">${S.congelateurs.map((f) => `<option value="${f.id}" ${f.id === i.congelateur_id ? 'selected' : ''}>${esc(f.nom)}</option>`).join('')}</select></td>` : ''}
        <td class="nowrap" title="${esc(c.nom)}">${c.icone}<span class="cat-nom"> ${esc(c.nom)}</span></td>
        <td><input type="text" value="${esc(i.produit)}" title="${esc(i.produit)}" data-edit="produit" aria-label="Produit" style="width:100%"></td>
        <td><input type="number" min="1" max="20000" value="${i.poids_g ?? ''}" data-edit="poids_g" aria-label="Poids du paquet en grammes" placeholder="—" style="width:90px"></td>
        <td><input type="number" min="1" max="99" value="${i.quantite}" data-edit="quantite" aria-label="Quantité" style="width:70px"></td>
        <td class="c-congele_le"><input type="date" value="${i.congele_le}" max="${S.today}" data-edit="congele_le" aria-label="Congelé le"></td>
        <td class="limite"><span class="nowrap">${fmtDate(i.date_limite)}</span>${i.surgele_mois ? ' <span title="acheté surgelé">❄️</span>' : ''}${i.prolongation_mois ? ` <span class="muted small">(+${i.prolongation_mois} mois)</span>` : ''}</td>
        <td><span class="rest ${i.statut}">${texteRestant(i.jours_restants)}</span></td>
        <td class="actions">
          <button class="btn good" data-out="${i.id}" title="Sortir 1">Sortir 1</button>
          <button class="btn" data-item="${i.id}" title="Ouvrir la fiche : sortir une partie, déplacer, jeter…">Fiche</button>
        </td></tr>`;
    }).join('')}</tbody></table></div>` : `<div class="empty"><p>${S.stock.length ? 'Aucun produit pour ce filtre.' : 'Le congélateur est vide. Cliquez sur « Ajouter ».'}</p></div>`}`, auto);
  const s = $('#search');
  s.oninput = () => { ui.search = s.value; const pos = s.selectionStart; viewStock(); const n = $('#search'); n.focus(); n.setSelectionRange(pos, pos); };
}

// Balayage vers la gauche = sortir 1 unité.
let swipeEnCours = false; // la synchronisation attend la fin d'un balayage
function bindSwipes(root, onSwipe = sortirParBalayage) {
  root.querySelectorAll('.row[data-swipe]').forEach((row) => {
    let x0 = null;
    let y0 = null;
    let dx = 0;
    let moved = false;
    row.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; });
    row.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      const ddx = e.clientX - x0;
      if (!moved && Math.abs(ddx) > 10 && Math.abs(ddx) > Math.abs(e.clientY - y0)) { moved = true; swipeEnCours = true; row.setPointerCapture(e.pointerId); }
      if (moved) { dx = Math.min(0, ddx); row.style.transition = 'none'; row.style.transform = `translateX(${dx}px)`; }
    });
    const end = () => {
      if (x0 === null) return;
      row.style.transition = '';
      const id = Number(row.dataset.swipe);
      swipeEnCours = false;
      if (moved && dx < -90) {
        row.style.transform = 'translateX(-100%)';
        onSwipe(id, row);
      } else {
        row.style.transform = '';
      }
      if (moved) row.dataset.justSwiped = '1';
      x0 = null;
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
  });
}

function sortirParBalayage(id, row) {
  const item = S.stock.find((i) => i.id === id);
  act('POST', `/api/items/${id}/sortie`, {}, `Sorti : 1 × ${item.produit}`).catch(() => { row.style.transform = ''; });
}

// ---------- Liste de courses (D-032) ----------
// Une touche : dans le caddie (ou retour). Balayage : retirer, avec « Annuler ». Rien n'est effacé.
// Sans réseau, les coches sont gardées sur le téléphone et envoyées dès que le serveur répond.
// Rubriques : 12 rayons du magasin, dans l'ordre où on les traverse (D-044) ; « À classer » seulement si un article n'est pas reconnu.
const rubrique = (id) => RAYONS_COURSES.find((r) => r.id === id) ?? A_CLASSER;
const rubriqueId = (c) => rubrique(c.rayon).id;
const rubriquesTabs = (courante) => `<div class="cat-tabs courses-tabs" role="group" aria-label="Rubriques">${RAYONS_COURSES.map((c) => `<button class="cat-tab" data-c="${c.id}" aria-pressed="${c.id === courante}"><span class="e">${c.icone}</span>${esc(c.nom)}</button>`).join('')}</div>`;
/** « 🧊 2 au congélateur · Garage » : avertissement « déjà au congélateur » (D-036). */
function texteAuCongelateur(a) {
  if (!a) return '';
  return `🧊 ${a.portions} au congélateur${plusieursLieux() && a.lieux?.length ? ` · ${a.lieux.map(esc).join(', ')}` : ''}`;
}
/** Paquets de ce produit au congélateur (pour la grille d'ajout), d'après le stock affiché. */
function paquetsAuCongelateur(produit) {
  const n = normaliserNom(produit);
  return (S.stock ?? []).filter((i) => normaliserNom(i.produit) === n).reduce((t, i) => t + i.quantite, 0);
}
/** Articles retenus dans une rubrique (D-041) : ceux du foyer, absents des propositions de départ de cette rubrique. */
function articlesRetenus(rub, limite = 12) {
  const connus = new Set(rubrique(rub).produits.map(normaliserNom));
  return (S.courses_memoire ?? []).filter((a) => rubriqueId(a) === rub && !connus.has(normaliserNom(a.produit))).slice(0, limite);
}
/** Première vue du panneau : les articles les plus souvent achetés, toutes rubriques confondues, complétés par des courants. */
function articlesHabituels(limite = 10) {
  const vus = new Set();
  return [...(S.courses_memoire ?? []), ...ARTICLES_COURANTS.map((produit) => ({ produit, rayon: rayonProbable(produit) }))]
    .filter((a) => { const k = normaliserNom(a.produit); if (vus.has(k)) return false; vus.add(k); return true; }).slice(0, limite);
}
/** Tout ce que l'appli connaît, avec sa rubrique : la mémoire du foyer d'abord, puis les propositions, puis le congélateur. */
function articlesConnus() {
  return [...(S.courses_memoire ?? []),
    ...RAYONS_COURSES.flatMap((r) => r.produits.map((produit) => ({ produit, rayon: r.id }))),
    ...habituelsConnus().map((a) => ({ ...a, rayon: rayonArticle(a.produit, a.categorie_id) }))];
}
/** Rubrique devinée d'un nom tapé : la dernière choisie par le foyer, sinon d'après le nom ; null si inconnu. */
function rubriqueDevinee(nom) {
  const connu = articleConnu(nom)?.rayon;
  return connu && connu !== A_CLASSER.id ? connu : rayonProbable(nom);
}
const articleConnu = (nom) => { const n = normaliserNom(nom); return n ? articlesConnus().find((a) => normaliserNom(a.produit) === n) : undefined; };
const ATTENTE_KEY = 'congelo.courses.attente';
function coursesEnAttente() { try { return JSON.parse(localStorage.getItem(ATTENTE_KEY) || '[]'); } catch { return []; } }
function memoriserAttente(l) { try { localStorage.setItem(ATTENTE_KEY, JSON.stringify(l)); } catch { /* stockage indisponible */ } }

/** La liste telle qu'affichée : celle du serveur, plus les coches pas encore envoyées. */
function listeCourses() {
  const attente = new Map(coursesEnAttente().map((a) => [a.id, a.caddie]));
  return (S.courses?.liste ?? []).map((c) => (attente.has(c.id) ? { ...c, etat: attente.get(c.id) ? 'caddie' : 'a_acheter', enAttente: true } : c));
}

async function ajouterAuxCourses({ produit, categorie_id = null, rayon = null, quantite = 1, origine = 'manuel' }, { silencieux = false } = {}) {
  try {
    const r = await api('POST', '/api/courses', { produit, categorie_id, rayon, quantite, origine });
    vibrate();
    await refresh();
    if (silencieux) return r;
    if (r.deja && origine !== 'manuel') toast(`${produit} est déjà sur la liste`);
    else if (r.au_congelateur && !r.deja) {
      // Déjà au congélateur : on le dit tout de suite, et on peut le retirer en une touche (l'annulation de l'ajout).
      toast(`🛒 ${produit} ajouté · ${texteAuCongelateur(r.au_congelateur).replace('🧊 ', '🧊 déjà ')}`, { label: 'Retirer de la liste', fn: doUndo });
    } else {
      const q = listeCourses().find((c) => c.id === r.id)?.quantite ?? 1;
      toast(`🛒 Ajouté aux courses : ${produit}${q > 1 ? ` (× ${q})` : ''}`, { label: 'Annuler', fn: doUndo });
    }
    return r;
  } catch (e) { toast(e.message, null, true); throw e; }
}

async function ajouterDerniersAuxCourses(articles) {
  try {
    await api('POST', '/api/courses', { articles, origine: 'dernier' });
    vibrate();
    await refresh();
    toast(`🛒 Ajouté aux courses : ${articles.map((a) => a.produit).join(', ')}`, { label: 'Annuler', fn: doUndo });
  } catch (e) { toast(e.message, null, true); }
}

async function cocherCourse(id, caddie) {
  etatTour += 1; // une lecture automatique partie avant cette coche ne doit pas la faire clignoter
  vibrate(caddie ? 25 : 10);
  const attente = coursesEnAttente().filter((a) => a.id !== id);
  attente.push({ id, caddie, base: S.base_id });
  memoriserAttente(attente); // affiché tout de suite, même sans réseau
  if (ui.view === 'courses') viewCourses();
  await envoyerAttente();
}

let envoiEnCours = false;
let alerteServeur = false; // message « serveur en erreur » déjà affiché depuis le dernier envoi réussi
/** Envoie les coches gardées sur le téléphone. S'arrête à la première coupure ou panne du serveur : on réessaiera. */
async function envoyerAttente() {
  if (envoiEnCours) return;
  envoiEnCours = true;
  let envoye = false;
  try {
    for (const a of coursesEnAttente()) {
      try {
        await api('PATCH', `/api/courses/${a.id}`, { caddie: a.caddie, ...(a.base ? { base: a.base } : {}) });
      } catch (e) {
        if (e.reseau) break; // pas de réseau : la coche reste en attente
        if (!(e.status < 500)) {
          // Serveur en panne (erreur 5xx) : la coche n'a pas été enregistrée, elle reste en attente.
          if (!alerteServeur) toast('Le serveur a un problème : vos coches sont gardées sur le téléphone et seront renvoyées.', null, true);
          alerteServeur = true;
          break;
        }
        // Article retiré ailleurs, ou base restaurée depuis la coche : elle n'a plus d'objet, on l'abandonne.
        if (/restaurée/.test(e.message)) toast(e.message, null, true);
      }
      memoriserAttente(coursesEnAttente().filter((x) => !(x.id === a.id && x.caddie === a.caddie)));
      envoye = true;
      alerteServeur = false;
    }
  } finally {
    envoiEnCours = false;
  }
  if (envoye) await syncCourses(true);
  else if (ui.view === 'courses') viewCourses();
}

function retirerCourse(id, row) {
  const c = listeCourses().find((x) => x.id === id);
  act('POST', `/api/courses/${id}/retirer`, {}, `Retiré des courses : ${c?.produit ?? ''}`).catch(() => { if (row) row.style.transform = ''; });
}

/** Synchronisation pendant les courses : légère, et jamais pendant une saisie, un balayage ou un panneau ouvert. */
let dernierCourses = '';
async function syncCourses(force = false) {
  if (coursesEnAttente().length && !force) await envoyerAttente();
  const tour = etatTour;
  let r;
  try { r = await api('GET', '/api/courses'); } catch { return; }
  if (!force) {
    await listeCalme();
    if (tour !== etatTour) return; // une action est passée devant : la prochaine lecture sera à jour
  }
  const sig = JSON.stringify([r.liste, r.suggestions]);
  S.courses = { liste: r.liste, suggestions: r.suggestions, caddie: r.caddie };
  S.base_id = r.base_id;
  S.undo = r.undo;
  // Rien de nouveau depuis le dernier affichage : on ne touche pas à l'écran.
  // (dernierCourses n'avance qu'à l'affichage : un changement reçu pendant une saisie s'affiche ensuite.)
  if (!force && sig === dernierCourses) return;
  // Champ d'ajout PC vide et sélectionné : on peut redessiner, puis on lui rend la main.
  const champPc = document.activeElement?.matches('[data-form="course-pc"] input[name="nom"]') && !document.activeElement.value;
  if (ui.view === 'courses' && (champPc || !occupe())) {
    render(true);
    if (champPc) $('[data-form="course-pc"] input[name="nom"]')?.focus();
  }
}

const SUGG_MASQUEES_KEY = 'congelo.courses.masquees';
function suggestionsVisibles() {
  let masquees = {};
  try { masquees = JSON.parse(localStorage.getItem(SUGG_MASQUEES_KEY) || '{}'); } catch { /* stockage indisponible */ }
  const limite = Date.now() - 7 * 864e5; // une suggestion écartée revient au bout d'une semaine
  return (S.courses?.suggestions ?? []).filter((x) => !(masquees[x.produit.toLowerCase()] > limite));
}
function masquerSuggestion(produit) {
  let m = {};
  try { m = JSON.parse(localStorage.getItem(SUGG_MASQUEES_KEY) || '{}'); } catch { /* stockage indisponible */ }
  m[produit.toLowerCase()] = Date.now();
  try { localStorage.setItem(SUGG_MASQUEES_KEY, JSON.stringify(m)); } catch { /* stockage indisponible */ }
}

const catCourse = (c) => rubrique(rubriqueId(c));
function courseRowHtml(c, { avecCat = false } = {}) {
  const k = catCourse(c);
  const auCong = c.etat === 'a_acheter' ? c.au_congelateur : null;
  const meta = [avecCat ? `${k.icone} ${esc(k.nom)}` : '', auCong ? `<b class="au-cong">${texteAuCongelateur(auCong)}</b>` : (c.origine === 'dernier' ? 'plus au congélateur' : ''), c.enAttente ? '⏳ pas encore envoyé' : ''].filter(Boolean).join(' · ');
  const dans = c.etat === 'caddie';
  return `<li class="row-wrap"><div class="swipe-hint retirer">Retirer →</div>
    <div class="row course-row ${dans ? 'dans' : ''}" data-swipe="${c.id}">
      <button class="row-main" data-course="${c.id}" aria-pressed="${dans}" aria-label="${esc(c.produit)}${c.quantite > 1 ? `, ${c.quantite}` : ''} : ${dans ? 'remettre à acheter' : 'mettre dans le caddie'}">
        <span class="check" aria-hidden="true">${dans ? '✓' : ''}</span>
        <span class="main"><span class="name">${esc(c.produit)}</span>
          ${meta ? `<span class="meta">${meta}</span>` : ''}</span>
      </button>
      ${ui.courseQte === c.id
    ? `<div class="stepper" role="group" aria-label="Quantité de ${esc(c.produit)}">
        <button data-cajout="-1" data-id="${c.id}" aria-label="Un de moins" ${c.quantite <= 1 ? 'disabled' : ''}>−</button>
        <button class="v" data-cq="${c.id}" aria-label="${c.quantite} : fermer">${c.quantite}</button>
        <button data-cajout="1" data-id="${c.id}" aria-label="Un de plus" ${c.quantite >= 99 ? 'disabled' : ''}>＋</button></div>`
    : `${k === A_CLASSER && !dans ? `<button class="btn garder" data-classer="${c.id}" aria-label="Classer ${esc(c.produit)} dans une rubrique">Classer</button>` : ''}${auCong ? `<button class="btn garder" data-garder="${c.id}" aria-label="Acheter quand même : ${esc(c.produit)}">Garder</button>` : ''}
      <button class="btn qte ${c.quantite > 1 ? '' : 'un'}" data-cq="${c.id}" aria-label="Quantité de ${esc(c.produit)} : ${c.quantite}, modifier">× ${c.quantite}</button>`}
    </div></li>${ui.courseQte === c.id ? `<li class="rub-ligne"><button class="btn" data-classer="${c.id}" aria-label="Rubrique de ${esc(c.produit)} : ${esc(k.nom)}, changer">${k.icone} ${esc(k.nom)} · <u>changer de rubrique</u></button></li>` : ''}`;
}

function viewCourses(auto = false) {
  const v = $('#view');
  const liste = listeCourses();
  const aAcheter = liste.filter((c) => c.etat === 'a_acheter');
  const caddie = liste.filter((c) => c.etat === 'caddie');
  const attente = coursesEnAttente().length;
  dernierCourses = JSON.stringify([S.courses?.liste, S.courses?.suggestions]);
  if (isDesk()) return viewCoursesDesk(v, aAcheter, caddie, attente, auto);
  const sugg = suggestionsVisibles();
  const total = liste.length;
  let html;
  if (!total) {
    html = `<div class="empty"><div class="big">🛒</div><p>La liste est vide.<br>Touchez <b>＋</b> pour ajouter un article${sugg.length ? ',<br>ou une suggestion en bas' : ''}.</p></div>`;
  } else {
    const groupes = [...new Set(aAcheter.map(rubriqueId))];
    html = `<div class="courses-resume" aria-live="polite">
        <div class="barre"><span style="width:${Math.round((caddie.length / total) * 100)}%"></span></div>
        <p class="small"><b>${caddie.length} / ${total}</b> dans le caddie${aAcheter.length ? ` · encore ${aAcheter.length}` : ' · tout y est 🎉'}${attente ? ` · <span class="attente">⏳ ${attente} coche${attente > 1 ? 's' : ''} en attente de réseau</span>` : ''}</p>
      </div>
      <ul class="list courses">
        ${groupes.map((g) => {
          const k = rubrique(g);
          return `<li class="groupe"><ul class="list"><li class="section-title"><span>${k.icone} <b>${esc(k.nom)}</b></span></li>${aAcheter.filter((c) => rubriqueId(c) === g).map((c) => courseRowHtml(c)).join('')}</ul></li>`;
        }).join('')}
      </ul>
      <ul class="list courses">
        ${caddie.length ? `<li class="section-title caddie-titre"><span>🛒 <b>Dans le caddie</b> <span class="muted">· ${caddie.length}</span></span></li>${caddie.map((c) => courseRowHtml(c, { avecCat: true })).join('')}` : ''}
      </ul>`;
  }
  const neuf = ecrire(v, `<div class="list-bottom">${html}</div>`, auto);
  const suggHtml = sugg.length ? `<div class="chips sugg" role="group" aria-label="Suggestions">${sugg.map((x, k) => `<button class="chip sugg-chip" data-sugg="${k}" title="${x.raison === 'fini' ? 'Plus au congélateur' : "Plus qu'un paquet"}">＋ ${esc(x.produit)} <span class="muted">· ${x.raison === 'fini' ? 'fini' : 'presque'}</span></button>`).join('')}</div>` : '';
  if (!total) { setDock(suggHtml + undoChip(), auto); return; }
  setDock(`${suggHtml}<div class="courses-dock">${undoChip()}<button class="btn primary wide" data-action="courses-fin" ${caddie.length ? '' : 'disabled'}>${caddie.length ? `✓ Terminer les courses (${caddie.length})` : 'Cochez ce qui est dans le caddie'}</button></div>`);
  if (neuf) bindSwipes(v, retirerCourse);
}

/** PC : liste à cocher, quantités modifiables, ajout au clavier, suggestions, impression. */
function viewCoursesDesk(v, aAcheter, caddie, attente, auto) {
  const sugg = suggestionsVisibles();
  const ligne = (c) => {
    const k = catCourse(c);
    return `<tr class="${c.etat === 'caddie' ? 'dans' : ''}">
      <td><input type="checkbox" data-coche="${c.id}" ${c.etat === 'caddie' ? 'checked' : ''} aria-label="${esc(c.produit)} dans le caddie"></td>
      <td class="nom">${esc(c.produit)}${c.etat === 'a_acheter' && c.au_congelateur ? ` <span class="small au-cong">${texteAuCongelateur(c.au_congelateur)}</span> <button class="btn garder" data-garder="${c.id}" aria-label="Acheter quand même : ${esc(c.produit)}">Garder</button>` : ''}</td>
      <td><input type="number" min="1" max="99" value="${c.quantite}" data-cqte="${c.id}" aria-label="Quantité de ${esc(c.produit)}" style="width:70px"></td>
      <td><select data-crayon="${c.id}" aria-label="Rubrique de ${esc(c.produit)}">${(k === A_CLASSER ? [A_CLASSER, ...RAYONS_COURSES] : RAYONS_COURSES).map((r) => `<option value="${r.id}" ${r.id === k.id ? 'selected' : ''}>${r.icone} ${esc(r.nom)}</option>`).join('')}</select></td>
      <td><button class="btn" data-cretirer="${c.id}" aria-label="Retirer ${esc(c.produit)}">Retirer</button></td></tr>`;
  };
  ecrire(v, `<div class="courses-desk">
    <div class="card">
      <form class="other-form" data-form="course-pc">
        <input type="text" name="nom" maxlength="60" placeholder="Ajouter un article… (Entrée)" aria-label="Article à ajouter" autocomplete="off" list="articles-connus">
        <datalist id="articles-connus">${[...new Map(articlesConnus().map((a) => [normaliserNom(a.produit), a.produit])).values()].map((p) => `<option value="${esc(p)}"></option>`).join('')}</datalist>
        <select name="cat" aria-label="Rubrique"><option value="">Rubrique : automatique</option>${RAYONS_COURSES.map((c) => `<option value="${c.id}">${c.icone} ${esc(c.nom)}</option>`).join('')}</select>
        <button class="btn primary">＋ Ajouter</button>
      </form>
      ${sugg.length ? `<div class="chips sugg" style="margin-top:10px">${sugg.map((x, k) => `<button class="chip sugg-chip" data-sugg="${k}">＋ ${esc(x.produit)} <span class="muted">· ${x.raison === 'fini' ? 'fini' : 'presque'}</span></button>`).join('')}</div>` : ''}
    </div>
    <div class="card">
      <div class="desk-bar"><h2>À acheter <span class="muted small">(${aAcheter.length})</span></h2>
        <div class="btn-row"><button class="btn" data-action="courses-print">🖨 Imprimer</button>
        <button class="btn primary" data-action="courses-fin" ${caddie.length ? '' : 'disabled'}>✓ Terminer les courses${caddie.length ? ` (${caddie.length})` : ''}</button></div></div>
      ${attente ? `<p class="small attente">⏳ ${attente} coche(s) en attente de réseau</p>` : ''}
      ${aAcheter.length ? `<table class="table courses-table"><tbody>${aAcheter.map(ligne).join('')}</tbody></table>` : '<p class="muted">Rien à acheter.</p>'}
      ${caddie.length ? `<h3>🛒 Dans le caddie (${caddie.length})</h3><table class="table courses-table"><tbody>${caddie.map(ligne).join('')}</tbody></table>` : ''}
    </div></div>`, auto);
}

function printCourses() {
  let el = $('#print-area');
  if (!el) { el = document.createElement('div'); el.id = 'print-area'; el.className = 'print-only'; document.body.append(el); }
  const liste = listeCourses().filter((c) => c.etat === 'a_acheter');
  const groupes = [...new Set(liste.map(rubriqueId))];
  el.innerHTML = `<h1>Liste de courses — ${fmtDate(S.today)}</h1>` + groupes.map((g) => {
    const k = rubrique(g);
    return `<h2>${k.icone} ${esc(k.nom)}</h2><table><tbody>${liste.filter((c) => rubriqueId(c) === g)
      .map((c) => `<tr><td style="width:30px"><span class="box"></span></td><td>${esc(c.produit)}</td><td style="width:60px">${c.quantite > 1 ? `× ${c.quantite}` : ''}</td></tr>`).join('')}</tbody></table>`;
  }).join('');
  window.print();
}

/** Ranger un article dans une rubrique, en une touche. La rubrique est retenue pour la prochaine fois. */
const classerCourse = (id, produit, rayon) => act('PATCH', `/api/courses/${id}`, { rayon }, `${produit} → ${rubrique(rayon).icone} ${rubrique(rayon).nom}`);
function openClasser(id) {
  const c = listeCourses().find((x) => x.id === id);
  if (!c) return;
  const sheet = openSheet(`<h2>${esc(c.produit)} : quelle rubrique ?</h2>
    <p class="add-step">Une touche suffit, l'appli s'en souviendra</p>${rubriquesTabs(rubriqueId(c))}
    <div class="btn-row" style="margin-top:12px"><button class="btn wide" data-a="close">Fermer</button></div>`);
  sheet.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) { try { ui.courseQte = null; await classerCourse(id, c.produit, t.dataset.c); } catch { return; /* message déjà affiché */ } }
    closeSheet();
  });
}

/** Ajout aux courses : une touche sur un produit l'ajoute aussitôt (retoucher = un de plus). */
function openCourseAdd() {
  let cat = null; // rubrique affichée ; null = les articles habituels, toutes rubriques confondues
  const surListe = () => new Map(listeCourses().filter((c) => c.etat === 'a_acheter').map((c) => [c.produit.toLowerCase(), c.quantite]));
  let saisie = ''; // ce qui est tapé dans « Autre article »
  let tape = null; // dernier article tapé : { id, produit, rayon, corriger } — sa rubrique se corrige d'une touche
  const bouton = ({ produit: p, rayon: rub, categorie_id = null }) => {
    const n = surListe().get(p.toLowerCase());
    const stock = paquetsAuCongelateur(p);
    const b = `<button class="prod ${n ? 'sur-liste' : ''}" data-p="${esc(p)}" data-r="${rub}" data-k="${categorie_id ?? ''}" aria-pressed="${!!n}" ${stock ? `title="Déjà ${stock} au congélateur"` : ''}>${rub === cat || n ? '' : `${rubrique(rub).icone} `}${esc(p)}${n ? `<span class="count">✓${n > 1 ? ` ×${n}` : ''}</span>` : ''}${stock && !n ? `<span class="count stock">🧊${stock}</span>` : ''}</button>`;
    return n ? `<div class="prod-liste">${b}<button class="moins" data-moins="${esc(p)}" aria-label="${n > 1 ? `Un de moins : ${esc(p)}` : `Retirer de la liste : ${esc(p)}`}">−</button></div>` : b;
  };
  /** La rubrique choisie, avec les articles retenus d'abord ; pendant la frappe, les articles connus de toutes les rubriques. */
  const grille = () => {
    if (normaliserNom(saisie)) {
      const trouves = chercherArticles(saisie, articlesConnus());
      return trouves.length ? `<div class="prod-grid">${trouves.map((a) => bouton({ ...a, rayon: rubriqueId(a) })).join('')}</div>`
        : '<p class="small muted nouveau">Nouvel article : il vous sera proposé la prochaine fois.</p>';
    }
    if (cat === null) return `<p class="add-step">Articles habituels</p><div class="prod-grid">${articlesHabituels().map((a) => bouton({ ...a, rayon: rubriqueId(a) })).join('')}</div>`;
    const vos = articlesRetenus(cat);
    return `${vos.length ? `<p class="add-step">Vos articles</p><div class="prod-grid">${vos.map((a) => bouton(a)).join('')}</div><p class="add-step">Autres idées</p>` : ''}
      <div class="prod-grid">${rubrique(cat).produits.map((produit) => bouton({ produit, rayon: cat })).join('')}</div>`;
  };
  /** Où est allé l'article tapé : inconnu, on touche sa rubrique ; reconnu, « Changer » au besoin. Jamais obligatoire. */
  const tapeHtml = () => {
    if (!tape) return '';
    const k = rubrique(tape.rayon);
    return tape.corriger
      ? `<div class="classe tape"><span>${k === A_CLASSER ? `❓ « ${esc(tape.produit)} » est ajouté. Sa rubrique ?` : `« ${esc(tape.produit)} » :`} <b>Touchez-la en haut.</b></span><button class="btn" data-a="plus-tard">Plus tard</button></div>`
      : `<div class="classe"><span>« ${esc(tape.produit)} » est dans <b>${k.icone} ${esc(k.nom)}</b></span><button class="btn" data-a="changer">Changer</button></div>`;
  };
  const html = () => `<h2>Ajouter aux courses</h2>
    <p class="add-step">Chaque touche en ajoute un, <b>−</b> en enlève un</p>
    ${rubriquesTabs(cat)}
    ${tapeHtml()}
    <div class="grille">${grille()}</div>
    <form class="other-form" data-a="other"><input type="text" name="nom" placeholder="Autre article…" maxlength="60" autocomplete="off" aria-label="Autre article"><button class="btn" type="submit">Ajouter</button></form>
    <div class="btn-row" style="margin-top:12px"><button class="btn primary wide" data-a="close">Terminé</button></div>`;
  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  const ajoute = async (produit, ou, { auClavier = false } = {}) => {
    const p = produit.charAt(0).toUpperCase() + produit.slice(1);
    saisie = '';
    try {
      const r = await ajouterAuxCourses({ produit: p, ...ou });
      tape = auClavier ? { id: r.id, produit: p, rayon: r.rayon, corriger: r.rayon === A_CLASSER.id } : null;
      if ($('#sheet-root .sheet')) { redraw(); if (tape) sheet.scrollTop = 0; }
    } catch { /* message déjà affiché */ }
  };
  // Un de moins ; le dernier retire l'article de la liste. Dans les deux cas, « Annuler ».
  const enleve = async (produit) => {
    const c = listeCourses().find((x) => x.etat === 'a_acheter' && x.produit.toLowerCase() === produit.toLowerCase());
    if (!c) return;
    try {
      if (c.quantite > 1) await act('PATCH', `/api/courses/${c.id}`, { ajout: -1 }, `${c.produit} : × ${c.quantite - 1}`);
      else await act('POST', `/api/courses/${c.id}/retirer`, {}, `Retiré des courses : ${c.produit}`);
    } catch { /* message déjà affiché */ }
    if ($('#sheet-root .sheet')) redraw();
  };
  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) {
      saisie = '';
      if (tape?.corriger) {
        const { id, produit } = tape;
        tape = null;
        classerCourse(id, produit, t.dataset.c).catch(() => {}).then(() => { if (sheet.isConnected) redraw(); });
        return;
      }
      cat = cat === t.dataset.c ? null : t.dataset.c; // retoucher la rubrique revient aux articles habituels
      tape = null;
      redraw();
      return;
    }
    if (t.dataset.a === 'changer') { tape.corriger = true; redraw(); return; }
    if (t.dataset.a === 'plus-tard') { tape = null; redraw(); return; }
    if (t.dataset.p) { ajoute(t.dataset.p, { rayon: t.dataset.r === A_CLASSER.id ? null : t.dataset.r, categorie_id: Number(t.dataset.k) || null }); return; }
    if (t.dataset.moins) { enleve(t.dataset.moins); return; }
    if (t.dataset.a === 'close') closeSheet();
  });
  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = e.target.nom.value.trim();
    // Reconnu : dans sa rubrique, même si une autre est affichée. Sinon : dans celle affichée, ou « À classer ».
    if (nom) { ajoute(nom, { rayon: rubriqueDevinee(nom) ?? cat }, { auClavier: true }); e.target.nom.value = ''; }
  });
  sheet._maj = () => { if (tape && !listeCourses().some((c) => c.id === tape.id)) tape = null; if (!saisie) redraw(); }; // après « Annuler » : les quantités affichées suivent
  // Seule la grille change pendant la frappe : le clavier reste ouvert.
  sheet.addEventListener('input', (e) => {
    if (e.target.name !== 'nom') return;
    saisie = e.target.value;
    sheet.querySelector('.grille').innerHTML = grille();
  });
}

/** Fin des courses : ce qui peut aller au congélateur est proposé, rien n'est coché : l'utilisateur choisit ce qu'il range. */
function openCoursesFin() {
  const caddie = listeCourses().filter((c) => c.etat === 'caddie');
  if (!caddie.length) return;
  const congelables = caddie.filter((c) => c.categorie_id);
  // Rien par défaut : on ne range que ce qu'on a choisi (évite les erreurs de stock).
  // Pour chaque article choisi : nombre de paquets, congélateur, poids et « Acheté surgelé », tous facultatifs (D-041).
  const choisis = new Map();
  let lieu = lieuParDefaut(); // le dernier choisi, proposé pour les articles suivants
  const reglagesHtml = (c, r) => `<div class="fin-reglages" data-finid="${c.id}">
      <div class="stepper" role="group" aria-label="Nombre de paquets : ${esc(c.produit)}">
        <button data-finq="-1" aria-label="Un paquet de moins" ${r.quantite <= 1 ? 'disabled' : ''}>−</button>
        <span class="v" aria-live="polite">${r.quantite} paquet${r.quantite > 1 ? 's' : ''}</span>
        <button data-finq="1" aria-label="Un paquet de plus" ${r.quantite >= 99 ? 'disabled' : ''}>＋</button>
      </div>
      ${plusieursLieux() ? lieuChips(r.lieu, 'finlieu', { tous: false, label: 'Dans quel congélateur' }) : ''}
      <div class="btn-row"><button class="chip" data-finouvre="poids" aria-expanded="${r.ouvert === 'poids'}" aria-pressed="${!!r.poids}">⚖️ ${r.poids ? poidsTexte(r.poids) : 'Poids'}</button>
        <button class="chip" data-finouvre="surgele" aria-expanded="${r.ouvert === 'surgele'}" aria-pressed="${!!r.surgele}">❄️ Acheté surgelé${r.surgele ? ` · ${moisTexte(r.surgele)}` : ''}</button></div>
      ${r.ouvert === 'poids' ? `<div class="chips poids" role="group" aria-label="Poids d'un paquet"><button class="chip" data-finpoids="" aria-pressed="${!r.poids}">Sans</button>
        ${POIDS_RAPIDES.map((g) => `<button class="chip" data-finpoids="${g}" aria-pressed="${r.poids === g}">${poidsTexte(g)}</button>`).join('')}</div>
        <input type="number" min="1" max="20000" inputmode="numeric" placeholder="Autre poids en grammes, ex. 750" value="${r.poids && !POIDS_RAPIDES.includes(r.poids) ? r.poids : ''}" aria-label="Autre poids en grammes">` : ''}
      ${r.ouvert === 'surgele' ? `<p class="small muted">${r.surgele ? `À manger avant le <b>${fmtDate(dateLimite(todayParis(), r.surgele))}</b>. Si le paquet indique une date plus proche, choisissez moins.`
    : 'Regardez la date sur le paquet : combien de temps reste-t-il, au moins ?'}</p>${surgeleChipsHtml(r.surgele, 'finsurgele')}
        ${r.surgele ? '<button class="chip" data-finsurgele="non" aria-pressed="false">Non, congelé maison</button>' : ''}` : ''}
    </div>`;
  const html = () => `<h2>Fin des courses 🎉</h2>
    <p class="small muted" style="margin-top:0">${caddie.length} article${caddie.length > 1 ? 's' : ''} dans le caddie.${congelables.length ? ' Touchez ce que vous rangez au congélateur : congelé aujourd\'hui, rien à saisir.' : ''}</p>
    ${congelables.length ? `<p class="add-step">À ranger au congélateur ? <span class="muted">(touchez pour choisir)</span></p>
      <ul class="fin-liste">${congelables.map((c) => `<li><button class="fin-item" data-fin="${c.id}" aria-pressed="${choisis.has(c.id)}">
        <span class="check" aria-hidden="true">${choisis.has(c.id) ? '✓' : ''}</span>${catById(c.categorie_id).icone} ${esc(c.produit)}${c.quantite > 1 ? ` <b>× ${c.quantite}</b>` : ''}</button>${choisis.has(c.id) ? reglagesHtml(c, choisis.get(c.id)) : ''}</li>`).join('')}</ul>
      ${choisis.size ? '<p class="small muted">Vous partagez une barquette en sachets ? Comptez les sachets.</p>' : ''}` : ''}
    <button class="btn primary wide" data-a="fin">${choisis.size ? `✓ Terminer et ranger ${choisis.size} produit${choisis.size > 1 ? 's' : ''}` : '✓ Terminer les courses'}</button>
    <div class="btn-row" style="margin-top:8px"><button class="btn wide" data-a="close">Pas encore</button></div>`;
  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  // Autre poids : retenu en tapant, sans redessiner (le clavier reste ouvert).
  sheet.addEventListener('input', (e) => {
    const r = choisis.get(Number(e.target.closest('[data-finid]')?.dataset.finid));
    const g = Math.round(Number(e.target.value));
    if (r) r.poids = g >= 1 && g <= 20000 ? g : null;
  });
  sheet.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.fin) {
      const id = Number(t.dataset.fin);
      if (choisis.has(id)) choisis.delete(id);
      else choisis.set(id, { quantite: caddie.find((c) => c.id === id).quantite, lieu, poids: null, surgele: null, ouvert: null });
      redraw();
      if (choisis.has(id)) sheet.querySelector(`[data-finid="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    const r = choisis.get(Number(t.closest('[data-finid]')?.dataset.finid));
    if (r) {
      const d = t.dataset;
      if (d.finq) r.quantite = Math.max(1, Math.min(99, r.quantite + Number(d.finq)));
      else if (d.finlieu) { r.lieu = Number(d.finlieu); lieu = r.lieu; }
      else if (d.finouvre) r.ouvert = r.ouvert === d.finouvre ? null : d.finouvre;
      else if (d.finpoids !== undefined) { r.poids = Number(d.finpoids) || null; r.ouvert = null; }
      else if (d.finsurgele) { r.surgele = d.finsurgele === 'non' ? null : Number(d.finsurgele); if (!r.surgele) r.ouvert = null; }
      redraw();
      return;
    }
    if (t.dataset.a === 'close') { closeSheet(); return; }
    if (t.dataset.a === 'fin') {
      t.disabled = true;
      if (coursesEnAttente().length) await envoyerAttente();
      const n = choisis.size;
      try {
        const lieux = [...new Set([...choisis.values()].map((r) => lieuNom(r.lieu)))];
        const ranger = [...choisis].map(([id, r]) => ({ id, quantite: r.quantite, congelateur_id: r.lieu, poids_g: r.poids, surgele_mois: r.surgele }));
        await act('POST', '/api/courses/terminer', { ranger, congelateur_id: lieu },
          `🎉 Courses terminées${n ? ` : ${n} produit${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''} au congélateur${plusieursLieux() ? ` (${lieux.join(', ')})` : ''}` : ''}`);
        if (n) memoriserLieu(lieu);
        closeSheet();
      } catch { t.disabled = false; }
    }
  });
}

// ---------- Panneau d'ajout ----------
// Ajout : 1. catégorie, 2. le produit (sélectionné, rien n'est encore ajouté),
// 3. paquets et date si besoin, puis le gros bouton « Ajouter … » valide (D-022).
function openAdd({ inventaire = false, etat = {} } = {}) {
  // « etat » : le choix en cours, retrouvé au retour du choix de la date.
  // `vue` : catégorie affichée ; null = les habituels, toutes catégories confondues (3 touches partout, D-042).
  // `cat` : catégorie du produit choisi.
  const filtre = ui.cat === CATEGORIE_A_CLASSER ? null : ui.cat;
  let vue = etat.vue !== undefined ? etat.vue : (etat.cat ?? filtre ?? null);
  let cat = etat.cat ?? filtre ?? S.categories[0].id;
  let libre = etat.libre ?? false; // produit tapé : sa catégorie est devinée, on peut la corriger
  let qty = etat.qty ?? 1;
  let sel = etat.sel ?? null; // produit choisi, pas encore ajouté
  let poids = etat.poids ?? null; // poids d'un paquet en grammes, facultatif
  let poidsAutre = etat.poidsAutre ?? false; // champ « autre poids » ouvert
  let lieu = etat.lieu ?? lieuParDefaut(); // congélateur : le dernier utilisé sur ce téléphone, déjà choisi
  let duree = etat.duree ?? null; // durée choisie (facultative, D-038) ; null = celle retenue pour ce produit
  let dureeOuverte = etat.dureeOuverte ?? false;
  let surgele = etat.surgele ?? null; // acheté surgelé : durée de ce paquet, en mois (facultatif, D-040)
  let surgeleOuvert = etat.surgeleOuvert ?? false;
  // Produit trouvé pendant la vérification : sa date lui est propre, elle ne reste pas pour les ajouts suivants (D-039).
  let trouveLe = etat.trouveLe ?? null;
  const dateChoisie = () => (inventaire ? trouveLe : ui.addDate);
  const counts = {};
  let closeTimer;

  const goTexte = () => `＋ Ajouter ${esc(sel)} (${paquetsPoids(qty, poids)})${plusieursLieux() ? ` · ${esc(lieuNom(lieu))}` : ''}${inventaire ? ` · congelé ${trouveLe ? `le ${fmtDate(trouveLe)}` : "aujourd'hui"}` : ''}`;
  const dateLabel = () => (ui.addDate ? `📅 Congelé le ${fmtDate(ui.addDate)} · changer` : "📅 Congelé aujourd'hui · changer");
  const quandHtml = () => {
    const today = todayParis();
    const opts = [["Aujourd'hui", ''], ['Il y a 1 mois', addMonths(today, -1)], ['Il y a 3 mois', addMonths(today, -3)], ['Il y a 6 mois', addMonths(today, -6)]];
    const autre = trouveLe && !opts.some(([, d]) => d === trouveLe);
    return `<p class="add-step">Congelé quand ? <span class="muted">Un produit trouvé est souvent là depuis un moment.</span></p>
    <div class="chips quand" role="group" aria-label="Congelé quand">
      ${opts.map(([l, d]) => `<button class="chip" data-quand="${d}" aria-pressed="${(trouveLe ?? '') === d}">${l}</button>`).join('')}
      <button class="chip autre" data-a="date" aria-pressed="${!!autre}">${autre ? `📅 ${fmtDate(trouveLe)}` : '📅 Autre date…'}</button>
    </div>`;
  };
  const html = () => `
    <h2>${inventaire ? 'Ajouter un produit trouvé' : 'Ajouter au congélateur'}</h2>
    <p class="add-step">1. Catégorie ${vue === null ? '<span class="muted">(si le produit n\'est pas dessous)</span>' : ''}</p>
    <div class="cat-tabs huit"><button class="cat-tab" data-c="0" aria-pressed="${vue === null}"><span class="e">⭐</span>Habituels</button>${catsChoix().map((c) => `<button class="cat-tab" data-c="${c.id}" aria-pressed="${c.id === (sel && libre ? cat : vue)}"><span class="e">${c.icone}</span>${esc(c.nom)}</button>`).join('')}</div>
    <p class="add-step">2. ${vue === null ? 'Produits habituels' : 'Produit'}</p>
    <div class="prod-grid">${(vue === null ? S.habituels_tous : (S.habituels[vue] || []).map((produit) => ({ produit, categorie_id: vue }))).map(({ produit: p, categorie_id: k }) => `<button class="prod" data-p="${esc(p)}" data-k="${k}" aria-pressed="${sel === p && cat === k}">${vue === null ? `${catById(k).icone} ` : ''}${esc(p)}${counts[k + p] ? `<span class="count">×${counts[k + p]}</span>` : ''}</button>`).join('')}</div>
    <form class="other-form" data-a="other"><input type="text" name="nom" placeholder="Autre produit${vue === null ? '' : ` (${esc(catById(vue).nom.toLowerCase())})`}…" maxlength="60" autocomplete="off" aria-label="Autre produit"><button class="btn" type="submit">Choisir</button></form>
    ${sel && libre ? (cat === CATEGORIE_A_CLASSER ? aClasserHtml('c', `« ${esc(sel)} » : quelle catégorie ?`, 'Facultatif : sinon il ira dans « À classer ».')
      : `<p class="small muted classe">« ${esc(sel)} » ira dans <b>${catById(cat).icone} ${esc(catById(cat).nom)}</b>. Pas la bonne catégorie ? Touchez la bonne en haut.</p>`) : ''}
    ${inventaire && sel ? dejaConnusHtml(sel, lieu) : ''}
    <p class="add-step">3. Poids d'un paquet <span class="muted">(facultatif)</span></p>
    <div class="chips poids" role="group" aria-label="Poids d'un paquet">
      <button class="chip" data-poids="" aria-pressed="${!poids && !poidsAutre}">Sans</button>
      ${POIDS_RAPIDES.map((g) => `<button class="chip" data-poids="${g}" aria-pressed="${poids === g && !poidsAutre}">${poidsTexte(g)}</button>`).join('')}
      <button class="chip" data-poids="autre" aria-pressed="${poidsAutre}">Autre…</button>
    </div>
    ${poidsAutre ? `<div class="other-form"><input type="number" id="poids-autre" min="1" max="20000" inputmode="numeric" placeholder="Poids en grammes, ex. 750" value="${poids ?? ''}" aria-label="Autre poids en grammes"></div>` : ''}
    <p class="add-step">4. ${inventaire ? 'Paquets' : 'Paquets et date'}</p>
    <div class="add-opts">
      <div class="stepper" role="group" aria-label="Nombre de paquets">
        <button data-q="-1" aria-label="Un paquet de moins" ${qty <= 1 ? 'disabled' : ''}>−</button>
        <span class="v" aria-live="polite">${paquets(qty)}</span>
        <button data-q="1" aria-label="Un paquet de plus">＋</button>
      </div>
      ${inventaire ? '' : `<button class="date-pill ${ui.addDate ? 'other' : ''}" data-a="date">${dateLabel()}</button>`}
    </div>
    ${inventaire ? quandHtml() : ''}
    ${plusieursLieux() ? `<p class="add-step">5. Dans quel congélateur ?</p>${lieuChips(lieu, 'addlieu', { tous: false, label: 'Dans quel congélateur' })}` : ''}
    ${sel ? `${surgele
        ? `<p class="garde-btn small">⏱ ${gardeTexte(sel, cat, null, surgele)}</p>`
        : `<button class="garde-btn small" data-a="duree" aria-expanded="${dureeOuverte}">⏱ ${gardeTexte(sel, cat, duree)} · <u>changer</u></button>
      ${dureeOuverte ? dureeChipsHtml(sel, cat, duree, 'duree') : ''}`}
      <div class="surgele-zone"><button class="chip" data-a="surgele" aria-pressed="${surgeleOuvert}" aria-expanded="${surgeleOuvert}">❄️ Acheté surgelé</button>
      ${surgeleOuvert ? `<p class="small muted">${surgele
          ? `À manger avant le <b>${fmtDate(dateLimite(dateChoisie() || todayParis(), surgele))}</b>. Si le paquet indique une date plus proche, choisissez moins.`
          : 'Regardez la date sur le paquet : combien de temps reste-t-il, au moins ?'}</p>${surgeleChipsHtml(surgele, 'surgele')}` : ''}</div>` : ''}
    <button class="btn primary wide add-go" data-a="go" ${sel ? '' : 'disabled'}>${sel ? goTexte() : 'Choisissez un produit'}</button>
    <div class="btn-row" style="margin-top:8px"><button class="btn wide" data-a="close">Terminé</button></div>`;

  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  const showGo = () => sheet.querySelector('[data-a="go"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const scheduleClose = () => { clearTimeout(closeTimer); if (!inventaire && !isDesk()) closeTimer = setTimeout(() => { if (sheet.isConnected) closeSheet(); }, 8000); }; // ce panneau seulement, jamais celui ouvert ensuite
  const oublierDuree = () => { duree = null; dureeOuverte = false; surgele = null; surgeleOuvert = false; };
  const choose = (produit, k, { tape = false } = {}) => {
    clearTimeout(closeTimer);
    const p = produit.charAt(0).toUpperCase() + produit.slice(1);
    sel = sel === p && cat === k ? null : p; // retoucher le produit choisi le désélectionne
    cat = k;
    libre = tape;
    oublierDuree();
    redraw();
    const connus = sheet.querySelector('.connus');
    if (connus) connus.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else if (sel) showGo();
  };
  // « Il est ici » : le produit est déplacé (ou remis) avec sa vraie date, rien n'est ajouté en double.
  const retrouver = async ({ ici, id, n }) => {
    const ref = ici === 'absent' ? { archive_id: Number(id) } : { item_id: Number(id) };
    try {
      await act('POST', '/api/inventaire/retrouver', { ...ref, quantite: Number(n), congelateur_id: lieu }, `Retrouvé : ${sel}${plusieursLieux() ? ` · ${lieuNom(lieu)}` : ''}, avec sa date d'origine`);
    } catch { await refresh(); /* message déjà affiché ; l'écran montre l'état réel */ }
    if (!$('#sheet-root .sheet')) return;
    sel = null;
    redraw();
  };
  const add = async () => {
    if (!sel) return;
    clearTimeout(closeTimer);
    const produit = sel;
    const n = qty;
    const g = poids;
    try {
      await act('POST', '/api/items', { produit, categorie_id: cat, quantite: n, congele_le: dateChoisie() || undefined, poids_g: g, inventaire, congelateur_id: lieu, ...(surgele ? { surgele_mois: surgele } : duree !== null ? { duree_mois: duree } : {}) },
        `Ajouté : ${n > 1 ? `${n} × ` : ''}${produit}${g ? ` (${poidsTexte(g)})` : ''}${plusieursLieux() ? ` · ${lieuNom(lieu)}` : ''}`);
      if (!inventaire) memoriserLieu(lieu);
      counts[cat + produit] = (counts[cat + produit] || 0) + n;
      // Le produit et le poids restent choisis : pour un autre paquet (ex. 200 g après 500 g), il suffit de changer le poids.
      qty = 1;
      trouveLe = null;
      oublierDuree(); // la durée choisie est retenue pour ce produit (« votre choix ») ; « Acheté surgelé » ne valait que pour ce paquet
      if ($('#sheet-root .sheet')) { redraw(); scheduleClose(); }
    } catch { /* message déjà affiché, le choix reste */ }
  };

  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) {
      // Retoucher la catégorie affichée revient aux habituels. Un produit tapé reste choisi : on corrige seulement sa catégorie.
      const c = Number(t.dataset.c);
      vue = !c || (vue === c && !libre) ? null : c;
      if (!libre || !c) sel = null;
      if (c) cat = c;
      oublierDuree();
      clearTimeout(closeTimer);
      redraw();
    }
    else if (t.dataset.surgele) { clearTimeout(closeTimer); surgele = Number(t.dataset.surgele); duree = null; dureeOuverte = false; redraw(); showGo(); }
    else if (t.dataset.duree) {
      clearTimeout(closeTimer);
      duree = t.dataset.duree === 'conseil' ? dureeDe(sel, cat, { sansChoix: true }).mois : Number(t.dataset.duree);
      redraw();
    }
    else if (t.dataset.quand !== undefined) { trouveLe = t.dataset.quand || null; redraw(); }
    else if (t.dataset.ici) retrouver(t.dataset);
    else if (t.dataset.addlieu) { lieu = Number(t.dataset.addlieu); clearTimeout(closeTimer); redraw(); }
    else if (t.dataset.q) { qty = Math.max(1, Math.min(99, qty + Number(t.dataset.q))); clearTimeout(closeTimer); redraw(); }
    else if (t.dataset.poids !== undefined) {
      clearTimeout(closeTimer);
      poidsAutre = t.dataset.poids === 'autre';
      poids = poidsAutre ? poids : (Number(t.dataset.poids) || null);
      redraw();
      if (poidsAutre) $('#poids-autre')?.focus();
    }
    else if (t.dataset.p) choose(t.dataset.p, Number(t.dataset.k));
    else if (t.dataset.a === 'go') add();
    else if (t.dataset.a === 'close') closeSheet();
    else if (t.dataset.a === 'duree') { clearTimeout(closeTimer); dureeOuverte = !dureeOuverte; redraw(); }
    else if (t.dataset.a === 'surgele') { clearTimeout(closeTimer); surgeleOuvert = !surgeleOuvert; surgele = null; redraw(); showGo(); }
    else if (t.dataset.a === 'date') {
      const retour = () => openAdd({ inventaire, etat: { vue, cat, libre, qty, sel, poids, poidsAutre, lieu, duree, dureeOuverte, surgele, surgeleOuvert, trouveLe } });
      openDatePicker(retour, inventaire ? { valeur: trouveLe, choisir: (d) => { trouveLe = d; }, unSeul: true } : undefined);
    }
  });
  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = e.target.nom?.value.trim();
    // Catégorie affichée, sinon celle que le nom laisse deviner, sinon « À classer » (jamais une catégorie au hasard).
    if (nom) { sel = null; choose(nom, vue ?? categorieProduit(nom, habituelsConnus()) ?? CATEGORIE_A_CLASSER, { tape: true }); }
  });
  // Autre poids : mis à jour en tapant, sans redessiner (le clavier reste ouvert) ; seul le bouton « Ajouter » change.
  sheet.addEventListener('input', (e) => {
    clearTimeout(closeTimer); // on est en train de taper : le panneau reste ouvert
    if (e.target.id !== 'poids-autre') return;
    const g = Math.round(Number(e.target.value));
    poids = g >= 1 && g <= 20000 ? g : null;
    const go = sheet.querySelector('[data-a="go"]');
    if (go && sel) go.innerHTML = goTexte();
  });
}

/** Produits du congélateur connus, avec leur catégorie. */
const habituelsConnus = () => Object.entries(S.habituels).flatMap(([id, l]) => l.map((produit) => ({ produit, categorie_id: Number(id) })));

/** Produits du même nom que l'appli connaît déjà : rangés ailleurs, pas encore vérifiés, ou notés absents tout à l'heure. */
function dejaConnusHtml(nom, lieu) {
  const inv = S.inventaire;
  if (!inv.enCours) return '';
  const cle = normaliserNom(nom);
  const multi = plusieursLieux();
  const lignes = [
    ...S.stock.filter((i) => !(i.verifie_le && i.verifie_le >= inv.enCours.debut))
      .map((i) => ({ ...i, type: 'stock', ou: i.congelateur_id === lieu ? `déjà dans la liste, ${catById(i.categorie_id).nom}` : `noté dans ${lieuNom(i.congelateur_id)}` })),
    ...(inv.ecarts ?? []).map((a) => ({ ...a, type: 'absent', ou: `noté absent tout à l'heure${multi && a.congelateur_id ? ` (${lieuNom(a.congelateur_id)})` : ''}` })),
  ].filter((x) => normaliserNom(x.produit) === cle);
  if (!lignes.length) return '';
  return `<div class="connus" role="group" aria-label="Déjà connu de l'appli"><b>C'est peut-être celui-ci ?</b>
    ${lignes.map((x) => {
      const bouton = (n, texte, cls) => `<button class="btn ${cls}" data-ici="${x.type}" data-id="${x.id}" data-n="${n}">${texte}</button>`;
      const partie = x.quantite > 1 && !(x.type === 'stock' && x.congelateur_id === lieu);
      return `<div class="connu"><span>${esc(x.produit)} · ${paquetsPoids(x.quantite, x.poids_g)}<span class="sub muted small">${esc(x.ou)} · congelé le ${fmtDate(x.congele_le)}</span></span>
        <div class="btn-row">${bouton(x.quantite, x.quantite > 1 ? `📍 Les ${x.quantite} sont ici` : '📍 Il est ici', 'good')}${partie ? bouton(1, '1 seul est ici', '') : ''}</div></div>`;
    }).join('')}
    <p class="muted small">Sinon, continuez : il sera ajouté comme un autre paquet.</p></div>`;
}

/** `unSeul` : la date vaut pour ce produit seulement (vérification) ; sinon elle reste choisie pour les ajouts suivants. */
function openDatePicker(back, { valeur = ui.addDate, choisir = (d) => { ui.addDate = d; }, unSeul = false } = {}) {
  const today = todayParis();
  const opts = [["Aujourd'hui", null], ['Il y a 1 mois', addMonths(today, -1)], ['Il y a 3 mois', addMonths(today, -3)], ['Il y a 6 mois', addMonths(today, -6)]];
  const sheet = openSheet(`
    <h2>Date de congélation</h2>
    <p class="muted small">${unSeul ? 'La date de ce produit seulement. Un ordre de grandeur suffit.' : "Pour saisir ce qui est déjà dans le congélateur. La date reste choisie pour les ajouts suivants, puis revient à aujourd'hui à la fermeture de l'appli."}</p>
    <div class="btn-row" style="flex-direction:column">${opts.map(([l, d], k) => `<button class="btn ${(valeur || null) === d ? 'primary' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="field" style="margin-top:12px"><label for="month">Choisir un mois</label><input type="month" id="month" max="${today.slice(0, 7)}"></div>
    <div class="field"><label for="day">ou une date précise</label><input type="date" id="day" max="${today}"></div>
    <button class="btn primary wide" data-a="use" disabled>Choisissez un mois ou une date</button>`);
  // Mois et date précise ne s'appliquent qu'avec le bouton : les téléphones signalent un changement
  // avant la fin du choix (iPhone : date du jour remplie à l'ouverture, roue des mois cran par cran).
  let pending = null;
  const use = $('[data-a="use"]', sheet);
  const setPending = (iso) => {
    // Même date signalée une 2e fois en quittant le champ : réécrire le bouton pendant l'appui ferait ignorer la touche (Safari).
    if (iso === pending) return;
    pending = iso;
    use.disabled = !pending;
    use.textContent = pending ? `Utiliser : ${fmtDate(pending)}` : 'Choisissez un mois ou une date';
  };
  const month = $('#month', sheet);
  const day = $('#day', sheet);
  const onMonth = () => { if (month.value) { day.value = ''; setPending(`${month.value}-01`); } else if (!day.value) setPending(null); };
  const onDay = () => { if (day.value) { month.value = ''; setPending(day.value); } else if (!month.value) setPending(null); };
  for (const ev of ['input', 'change']) { month.addEventListener(ev, onMonth); day.addEventListener(ev, onDay); }
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]');
    if (b) { choisir(opts[b.dataset.k][1]); back(); return; }
    if (e.target.closest('[data-a="use"]') && pending) {
      if (pending > today) { toast('La date de congélation ne peut pas être dans le futur.', null, true); return; }
      choisir(pending);
      back();
    }
  });
}

// ---------- Panneau d'un produit ----------
// Fiche d'un produit : l'essentiel en clair, puis 4 actions nettes. La correction est repliée en haut.
function openItem(id) {
  const i = S.stock.find((x) => x.id === id);
  if (!i) return;
  const c = catById(i.categorie_id);
  const plusieurs = i.quantite > 1;
  const sheet = openSheet(`
    <h2>${c.icone} ${esc(i.produit)}</h2>
    <p class="facts"><b>${paquetsPoids(i.quantite, i.poids_g)}</b> · à manger avant le <b>${fmtDate(i.date_limite)}</b>
      <br><span class="when ${i.statut}">${texteRestant(i.jours_restants)}</span>${i.prolongation_mois ? ` · <span class="muted">déjà gardé ${i.prolongation_mois} mois de plus</span>` : ''}
      <br><span class="muted small">Congelé le ${fmtDate(i.congele_le)} · ${esc(c.nom)}</span>
      <br><button class="garde-btn small" data-a="duree" aria-expanded="false">⏱ ${gardeTexte(i.produit, i.categorie_id, null, i.surgele_mois)}${i.duree_fourchette ? ` <span class="muted">(${esc(i.duree_fourchette)})</span>` : ''} · <u>changer</u></button>
      ${plusieursLieux() ? `<br>📍 Rangé dans : <b>${esc(lieuNom(i.congelateur_id))}</b>` : ''}</p>
    ${i.categorie_id === CATEGORIE_A_CLASSER ? aClasserHtml('fcat', 'Dans quelle catégorie ?', 'Une touche suffit.') : ''}
    <div class="durees-fiche" hidden>
      <p class="small muted">❄️ Acheté surgelé ? ${plusieurs ? 'Pour ces paquets' : 'Pour ce paquet'}, combien de temps à partir du ${fmtDate(i.congele_le)}, sans dépasser la date écrite dessus :</p>${surgeleChipsHtml(i.surgele_mois, 'fsurgele')}
      ${i.surgele_mois
        ? '<button class="btn wide" data-fsurgele="non">Non, congelé maison</button>'
        : `<p class="small muted">Congelé maison : pour tous les paquets de ce produit, et les prochains :</p>${dureeChipsHtml(i.produit, i.categorie_id, null, 'fduree')}`}</div>
    <details class="field"><summary class="small pli corriger"><span>✏️ Corriger une erreur (nom, catégorie, date, paquets, poids)</span></summary>
      <div class="field"><label for="ed-nom">Nom</label><input type="text" id="ed-nom" value="${esc(i.produit)}" maxlength="60"></div>
      <div class="field"><label for="ed-cat">Catégorie</label><select id="ed-cat">${catsVisibles(i.categorie_id === CATEGORIE_A_CLASSER).map((x) => `<option value="${x.id}" ${x.id === i.categorie_id ? 'selected' : ''}>${x.icone} ${esc(x.nom)}</option>`).join('')}</select></div>
      <div class="field"><label for="ed-date">Date de congélation</label><input type="date" id="ed-date" value="${i.congele_le}" max="${S.today}"></div>
      <div class="field"><label for="ed-poids">Poids d'un paquet en grammes (vide si inconnu)</label><input type="number" id="ed-poids" value="${i.poids_g ?? ''}" min="1" max="20000" inputmode="numeric" placeholder="ex. 500"></div>
      <div class="field"><label for="ed-qty">Nombre de paquets</label><input type="number" id="ed-qty" value="${i.quantite}" min="1" max="99" inputmode="numeric"></div>
      <button class="btn primary wide" data-a="save">Enregistrer la correction</button></details>
    <div class="actions-col">
      ${plusieurs
        ? `<button class="btn good" data-a="out1">✔ Sortir 1 paquet</button>
           <button class="btn good" data-a="outall">✔ Tout sortir (${paquets(i.quantite)})</button>`
        : '<button class="btn good" data-a="outall">✔ Sortir du congélateur</button>'}
      ${i.poids_g ? `<button class="btn" data-a="partie" aria-expanded="false">✂️ Sortir une partie du paquet…</button>
      <div class="partie" hidden>
        <p class="small muted">Un paquet fait ${poidsTexte(i.poids_g)}. Combien en sortez-vous ? Le reste reste au congélateur, avec la même date.</p>
        <div class="chips poids" role="group" aria-label="Quantité sortie">
          ${[100, 200, 250, 500].filter((g) => g < i.poids_g).map((g) => `<button class="chip" data-a="partie-g" data-g="${g}">${poidsTexte(g)}</button>`).join('')}
        </div>
        <form class="other-form" data-a="partie-autre"><input type="number" name="g" min="1" max="${i.poids_g - 1}" inputmode="numeric" placeholder="Autre, en grammes" aria-label="Autre quantité en grammes"><button class="btn" type="submit">Sortir</button></form>
      </div>` : ''}
      <button class="btn warn" data-a="prolonger">⏳ Garder 1 mois de plus</button>
      ${plusieursLieux() ? `<div class="deplacer"><span class="small muted">Déplacer vers :</span>${S.congelateurs.filter((f) => f.id !== i.congelateur_id).map((f) => `<button class="btn" data-a="deplacer" data-lieu="${f.id}">📍 ${esc(f.nom)}</button>`).join('')}</div>` : ''}
      ${plusieurs
        ? `<div class="btn-row jeter"><button class="btn danger" data-a="jete1">🗑 Jeter 1 paquet</button>
           <button class="btn danger" data-a="jete">🗑 Tout jeter (${i.quantite})</button></div>`
        : '<button class="btn danger" data-a="jete">🗑 Jeter</button>'}
    </div>`);
  // Sortir une partie d'un paquet : la fiche se rouvre sur le paquet entamé.
  const sortirPartie = async (g) => {
    if (!(g >= 1 && g < i.poids_g)) { toast(`Entre 1 et ${i.poids_g - 1} g (un paquet fait ${poidsTexte(i.poids_g)}).`, null, true); return; }
    try {
      const r = await act('POST', `/api/items/${id}/sortie`, { grammes: g }, `Sorti : ${poidsTexte(g)} de ${i.produit} · reste ${poidsTexte(i.poids_g - g)}`);
      if (S.stock.some((x) => x.id === r.id)) openItem(r.id); else closeSheet();
    } catch { /* message affiché */ }
  };
  sheet.addEventListener('submit', (e) => {
    if (e.target.dataset.a !== 'partie-autre') return;
    e.preventDefault();
    sortirPartie(Math.round(Number(e.target.g.value)));
  });
  sheet.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    const a = btn?.dataset.a;
    if (btn?.dataset.fsurgele) {
      const mois = Number(btn.dataset.fsurgele) || null;
      try {
        await act('PATCH', `/api/items/${id}`, { surgele_mois: mois }, mois ? `${i.produit} : acheté surgelé, se garde ${moisTexte(mois)}` : `${i.produit} : congelé maison`);
        openItem(id);
      } catch { /* message affiché */ }
      return;
    }
    if (btn?.dataset.fcat) {
      const k = catById(Number(btn.dataset.fcat));
      try { await act('PATCH', `/api/items/${id}`, { categorie_id: k.id }, `${i.produit} → ${k.icone} ${k.nom}`); openItem(id); } catch { /* message affiché */ }
      return;
    }
    if (btn?.dataset.fduree) {
      // Durée choisie depuis la fiche : vaut pour tous les paquets de ce produit (date limite recalculée), annulable.
      const v = btn.dataset.fduree;
      const mois = v === 'conseil' ? null : Number(v);
      try {
        await act('PUT', '/api/durees', { produit: i.produit, categorie_id: i.categorie_id, duree_mois: mois },
          `${i.produit} : se garde ${moisTexte(mois ?? dureeDe(i.produit, i.categorie_id, { sansChoix: true }).mois)}`);
        openItem(id);
      } catch { /* message affiché */ }
      return;
    }
    if (!a) return;
    if (a === 'duree') {
      const panneau = sheet.querySelector('.durees-fiche');
      panneau.hidden = !panneau.hidden;
      btn.setAttribute('aria-expanded', String(!panneau.hidden));
      return;
    }
    if (a === 'partie') {
      const panneau = sheet.querySelector('.partie');
      panneau.hidden = !panneau.hidden;
      btn.setAttribute('aria-expanded', String(!panneau.hidden));
      if (!panneau.hidden) panneau.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (a === 'partie-g') { sortirPartie(Number(btn.dataset.g)); return; }
    try {
      if (a === 'deplacer') {
        const vers = Number(btn.dataset.lieu);
        await act('PATCH', `/api/items/${id}`, { congelateur_id: vers }, `${i.produit} → ${lieuNom(vers)}`);
        return closeSheet();
      }
      if (a === 'out1') { await act('POST', `/api/items/${id}/sortie`, {}, `Sorti : 1 × ${i.produit}`); return S.stock.some((x) => x.id === id) ? openItem(id) : closeSheet(); }
      if (a === 'outall') { await act('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, `Sorti : ${i.produit}`); return closeSheet(); }
      if (a === 'jete1') { await act('POST', `/api/items/${id}/sortie`, { motif: 'jeté' }, `Jeté : 1 × ${i.produit}`); return S.stock.some((x) => x.id === id) ? openItem(id) : closeSheet(); }
      if (a === 'jete') { await act('POST', `/api/items/${id}/sortie`, { quantite: 'tout', motif: 'jeté' }, `Jeté : ${i.produit}`); return closeSheet(); }
      if (a === 'prolonger') { await act('POST', `/api/items/${id}/prolonger`, {}, `${i.produit} : gardé 1 mois de plus`); return openItem(id); }
      if (a === 'save') {
        // Seulement ce qui a été changé : le reste a pu bouger sur un autre téléphone (D-039).
        const saisi = { produit: $('#ed-nom').value, categorie_id: Number($('#ed-cat').value), congele_le: $('#ed-date').value, quantite: Number($('#ed-qty').value), poids_g: Number($('#ed-poids').value) || null };
        const change = Object.fromEntries(Object.entries(saisi).filter(([k, v]) => v !== (i[k] ?? null)));
        if (!Object.keys(change).length) { toast('Rien à corriger : aucune modification.'); return; }
        if (change.quantite !== undefined) change.quantite_vue = i.quantite;
        await act('PATCH', `/api/items/${id}`, change, 'Correction enregistrée');
        closeSheet();
      }
    } catch (err) {
      // Changé ou sorti entre-temps sur un autre téléphone : le message reste affiché, la fiche montre l'état réel.
      if (a === 'save' && [404, 409].includes(err.status)) {
        await refresh();
        if (S.stock.some((x) => x.id === id)) openItem(id); else closeSheet();
      }
    }
  });
}

// ---------- Liste d'alerte (depuis une tuile) ----------
function openAlert(kind) {
  const items = S.stock.filter((i) => i.statut === kind);
  if (!items.length) { closeSheet(); return; }
  const titre = `<span class="dot ${kind}"></span>${STATUTS[kind]}`;
  const sheet = openSheet(`
    <h2>${titre} · ${items.length}</h2>
    <div class="list">${items.map((i) => {
      const c = catById(i.categorie_id);
      return `<div class="alert-item"><div class="top"><span><b>${c.icone} ${esc(i.produit)}</b> · ${paquetsPoids(i.quantite, i.poids_g)}${i.prolongation_mois ? ' ⏳' : ''}${lieuTag(i.congelateur_id)}<br><span class="when ${i.statut} small">${texteRestant(i.jours_restants)}</span></span></div>
        <div class="btn-row"><button class="btn good" data-a="conso" data-id="${i.id}">✔ Sorti</button><button class="btn warn" data-a="plus1" data-id="${i.id}">⏳ Garder 1 mois</button><button class="btn danger" data-a="jete" data-id="${i.id}">🗑 Jeté</button></div></div>`;
    }).join('')}</div>
    ${kind === 'depasse' && items.length > 1 ? `<h3>Les ${items.length} d'un coup</h3><div class="btn-row"><button class="btn good" data-a="all-conso">✔ Tout sorti</button><button class="btn danger" data-a="all-jete">🗑 Tout jeté</button></div>` : ''}`);
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const id = Number(b.dataset.id);
    const item = S.stock.find((x) => x.id === id);
    try {
      if (b.dataset.a === 'conso') await act('POST', `/api/items/${id}/sortie`, { quantite: 'tout' }, `Sorti : ${item.produit}`);
      if (b.dataset.a === 'jete') await act('POST', `/api/items/${id}/sortie`, { quantite: 'tout', motif: 'jeté' }, `Jeté : ${item.produit}`);
      if (b.dataset.a === 'plus1') await act('POST', `/api/items/${id}/prolonger`, {}, `${item.produit} : gardé 1 mois de plus`);
      if (b.dataset.a === 'all-conso') await act('POST', '/api/sorties', { ids: items.map((x) => x.id), motif: 'consommé' }, `${items.length} produits sortis`);
      if (b.dataset.a === 'all-jete') await act('POST', '/api/sorties', { ids: items.map((x) => x.id), motif: 'jeté' }, `${items.length} produits jetés`);
      openAlert(kind);
    } catch { /* message affiché */ }
  });
}

// ---------- Vider un congélateur : panne, dégivrage (D-043) ----------
/** Tout est choisi d'office. On décoche ce qui a un autre sort ; après chaque action, ce qui reste est choisi à nouveau. */
function openVider(lieu) {
  const contenu = () => S.stock.filter((i) => i.congelateur_id === lieu)
    .sort((a, b) => a.categorie_id - b.categorie_id || a.produit.localeCompare(b.produit, 'fr'));
  const ailleurs = S.congelateurs.filter((f) => f.id !== lieu);
  let choisis = new Set(contenu().map((i) => i.id));
  let aide = false;
  const html = () => {
    const items = contenu();
    const n = choisis.size;
    const off = n ? '' : 'disabled';
    return `<h2>Vider : ${esc(lieuNom(lieu))}</h2>
    <p class="small" style="margin-top:0">${ailleurs.length ? 'Encore dur : déplacez. ' : ''}Décongelé mais bien froid : sortez, à manger vite. Un doute : jetez.</p>
    <details class="aide-panne" ${aide ? 'open' : ''}><summary class="pli">Panne : que garder, que jeter ?</summary>
      <ul class="small">
        <li><b>Porte fermée</b>, un congélateur plein reste froid environ 48 heures (24 heures s'il est à moitié plein). Ne l'ouvrez pas pour vérifier.</li>
        <li><b>Encore dur, avec des cristaux de glace</b> : il peut aller dans un autre congélateur.</li>
        <li><b>Décongelé mais encore bien froid</b> (4 °C au plus) : au réfrigérateur, à cuire et à manger vite. Ne le recongelez pas tel quel.</li>
        <li><b>Resté plus de 2 heures au-dessus de 4 °C</b>, glace fondue, ou doute : à jeter. L'odeur et l'aspect ne suffisent pas, et ne goûtez pas pour vérifier.</li>
      </ul>
      <p class="small muted">D'après <a href="https://www.foodsafety.gov/food-safety-charts/food-safety-during-power-outage" target="_blank" rel="noopener">FoodSafety.gov</a> (gouvernement des États-Unis).</p></details>
    <ul class="fin-liste">${items.map((i) => `<li><button class="fin-item" data-v="${i.id}" aria-pressed="${choisis.has(i.id)}">
      <span class="check" aria-hidden="true">${choisis.has(i.id) ? '✓' : ''}</span><span>${catById(i.categorie_id).icone} ${esc(i.produit)} <span class="small muted">${paquetsPoids(i.quantite, i.poids_g)}</span></span></button></li>`).join('')}</ul>
    <div class="vider-actions">
      <div class="vider-choix"><b aria-live="polite">${n} choisi${n > 1 ? 's' : ''} sur ${items.length}</b>
        <button class="btn" data-a="${n === items.length ? 'aucun' : 'tout'}">${n === items.length ? 'Tout décocher' : 'Tout cocher'}</button></div>
      ${ailleurs.length ? `<div class="deplacer"><span class="small muted">Déplacer vers :</span>${ailleurs.map((f) => `<button class="btn" data-vers="${f.id}" ${off}>📍 ${esc(f.nom)}</button>`).join('')}</div>` : ''}
      <div class="btn-row jeter"><button class="btn good" data-a="sortir" ${off}>✔ Sortir (${n})</button>
        <button class="btn danger" data-a="jeter" ${off}>🗑 Jeter (${n})</button></div>
    </div>`;
  };
  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  const reste = () => { choisis = new Set(contenu().map((i) => i.id)); redraw(); };
  sheet.classList.add('vider');
  sheet._maj = reste; // après « Annuler », les produits revenus réapparaissent
  sheet.addEventListener('toggle', (e) => { if (e.target.matches?.('.aide-panne')) aide = e.target.open; }, true);
  let occupe = false;
  sheet.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t || occupe) return;
    const { v, a, vers } = t.dataset;
    if (v) { const id = Number(v); if (!choisis.delete(id)) choisis.add(id); redraw(); return; }
    if (a === 'tout' || a === 'aucun') { choisis = new Set(a === 'tout' ? contenu().map((i) => i.id) : []); redraw(); return; }
    if (!vers && a !== 'sortir' && a !== 'jeter') return;
    const ids = [...choisis];
    const s = (r) => (r.traites > 1 ? 's' : '');
    occupe = true;
    let ok = true;
    try {
      if (vers) {
        await act('POST', '/api/deplacements', { ids, de: lieu, congelateur_id: Number(vers) }, (r) => `${r.traites} produit${s(r)} → ${lieuNom(Number(vers))}`);
        // Les prochains ajouts n'iront pas dans le congélateur qu'on vient de vider.
        if (lieuParDefaut() === lieu) memoriserLieu(Number(vers));
      } else await act('POST', '/api/sorties', { ids, de: lieu, motif: a === 'jeter' ? 'jeté' : 'consommé' }, (r) => `${r.traites} produit${s(r)} ${a === 'jeter' ? 'jeté' : 'sorti'}${s(r)}`);
    } catch { ok = false; await refresh(); /* message déjà affiché ; la liste montre l'état réel */ }
    occupe = false;
    if (!sheet.isConnected) return;
    if (!contenu().length) closeSheet();
    else if (ok) reste();
    else { choisis = new Set(contenu().filter((i) => choisis.has(i.id)).map((i) => i.id)); redraw(); } // échec : le choix est gardé
  });
}

// ---------- Vue Historique ----------
const MOTIFS = { 'consommé': 'Sorti', 'jeté': 'Jeté', 'écart inventaire': 'Absent à la vérification' };
const motifTexte = (m) => MOTIFS[m] ?? m;

/** « 2 paquets de 500 g », ou « 200 g d'un paquet » quand il a été pris en plusieurs fois. */
const sortieTexte = (a) => (a.partie ? `${poidsTexte(a.poids_g)} d'un paquet` : paquetsPoids(a.quantite, a.poids_g));
/** Corriger « Sorti » en « Jeté », ou l'inverse : le Bilan suit (D-042). Un bouton au téléphone, une liste dans la cellule sur PC. */
const motifModifiable = (a) => !a.partie && ['consommé', 'jeté'].includes(a.motif);
function motifCellule(a) {
  if (!motifModifiable(a)) return esc(motifTexte(a.motif));
  return `<select data-motif-pc="${a.id}" data-nom="${esc(a.produit)}" aria-label="Sorti ou jeté : ${esc(a.produit)}">${['consommé', 'jeté'].map((m) => `<option value="${m}" ${m === a.motif ? 'selected' : ''}>${motifTexte(m)}</option>`).join('')}</select>`;
}
function changerMotif(id, motif, nom) {
  act('PATCH', `/api/archives/${id}`, { motif }, `${motif === 'jeté' ? 'Jeté, pas mangé' : 'Mangé, pas jeté'} : ${nom}`).catch(() => {}).then(() => viewHistorique());
}
function motifBouton(a) {
  if (!motifModifiable(a)) return '';
  const vers = a.motif === 'jeté' ? 'consommé' : 'jeté';
  const texte = vers === 'jeté' ? 'Plutôt jeté' : 'Plutôt mangé';
  return `<button class="btn" data-motif="${vers}" data-id="${a.id}" data-nom="${esc(a.produit)}" aria-label="${texte} : ${esc(a.produit)}">${texte}</button>`;
}

/** Onglets de l'Historique : Sorties / Bilan (zone pouce sur smartphone, en haut sur PC). */
const histOnglets = () => `<div class="chips reg-tabs" role="tablist" aria-label="Historique">
  <button class="chip" role="tab" data-histtab="sorties" aria-selected="${ui.histTab !== 'bilan'}" aria-pressed="${ui.histTab !== 'bilan'}">🕘 Sorties</button>
  <button class="chip" role="tab" data-histtab="bilan" aria-selected="${ui.histTab === 'bilan'}" aria-pressed="${ui.histTab === 'bilan'}">📊 Bilan</button>
</div>`;

const HIST_PAGE = 300;

let histTour = 0; // seule la dernière demande de l'utilisateur s'affiche, même si une plus ancienne répond après
async function viewHistorique(auto = false) {
  if (ui.histTab === 'bilan') return viewBilan(auto);
  const v = $('#view');
  const tour = auto ? histTour : ++histTour;
  // Par pages de 300 : une de plus est demandée pour savoir s'il en reste (« Voir les sorties plus anciennes »).
  const page = ui.histPage ?? 0;
  const q = new URLSearchParams({ limit: HIST_PAGE + 1, offset: page * HIST_PAGE });
  if (ui.histCat) q.set('categorie_id', ui.histCat);
  if (ui.histMotif) q.set('motif', ui.histMotif);
  if (ui.histDepuis) q.set('depuis', ui.histDepuis);
  let rows;
  try { rows = await api('GET', `/api/archives?${q}`); } catch (e) {
    if (!auto && tour === histTour && ui.view === 'historique') ecrire(v, `<div class="empty">${esc(e.message)}</div>`);
    return; // réseau perdu pendant la lecture : la liste reste affichée, « Hors ligne » le signale en haut
  }
  if (auto) await listeCalme();
  if (ui.view !== 'historique' || tour !== histTour) return;
  const encore = rows.length > HIST_PAGE;
  if (encore) rows = rows.slice(0, HIST_PAGE);
  const plus = (encore ? `<button class="btn wide hist-plus" data-histpage="${page + 1}">Voir les sorties plus anciennes</button>` : '')
    + (page > 0 ? `<button class="btn wide hist-plus" data-histpage="0">Revenir aux plus récentes</button>` : '');
  const motifs = `<div class="chips">${[['', 'Tout'], ['consommé', 'Sortis'], ['jeté', 'Jetés'], ['écart inventaire', 'Absents (vérification)']].map(([k, l]) => `<button class="chip" data-hmotif="${k}" aria-pressed="${(ui.histMotif || '') === k}">${l}</button>`).join('')}</div>`;
  const vide = !rows.length && !page && !ui.histCat && !ui.histMotif && !ui.histDepuis; // rien à filtrer : pas de filtres
  if (vide) {
    setDock(histOnglets(), auto);
    ecrire(v, `${isDesk() ? histOnglets() : ''}<div class="empty"><div class="big">🕘</div><p>Rien n'est encore sorti du congélateur.</p></div>`, auto);
    return;
  }
  if (isDesk()) {
    ecrire(v, `${histOnglets()}<div class="toolbar-row">${catChips(ui.histCat, 'hcat', catsVisibles(S.historique_a_classer)).replace('class="chips"', 'class="chips" style="padding:0"')}
      <label class="small muted">Depuis <input type="date" id="h-depuis" value="${ui.histDepuis || ''}" style="width:auto;min-height:40px"></label>
      <span style="flex:1"></span><a class="btn" href="/api/export/archives.csv">Export CSV</a></div>${motifs}
      ${rows.length ? `<div class="table-cadre"><table class="data historique"><thead><tr><th>Sorti le</th>${plusieursLieux() ? '<th>Congélateur</th>' : ''}<th class="c-categorie"><span>Catégorie</span></th><th>Produit</th><th>Poids</th><th>Paquets</th><th>Comment</th><th class="c-congele_le">Congelé le</th><th>Resté au congélateur</th><th class="actions"></th></tr></thead><tbody>
      ${rows.map((a) => `<tr><td>${fmtDateTime(a.sorti_le)}</td>${plusieursLieux() ? `<td>${esc(a.congelateur ?? '')}</td>` : ''}<td title="${esc(a.categorie)}">${a.icone}<span class="cat-nom"> ${esc(a.categorie)}</span></td><td class="nom">${esc(a.produit)}</td><td>${poidsTexte(a.poids_g)}</td><td>${a.partie ? 'une partie' : a.quantite}</td><td>${motifCellule(a)}</td><td class="c-congele_le">${fmtDate(a.congele_le)}</td><td>${dureeTexte(a.jours_au_congelateur)}</td>
        <td class="actions"><button class="btn" data-restore="${a.id}" title="Le produit revient au congélateur avec sa date de congélation">Remettre</button>
          <button class="btn danger" data-hsuppr="${a.id}" data-nom="${esc(a.produit)}" title="Erreur de saisie : la ligne disparaît de l'historique, le produit ne revient pas">Supprimer</button></td></tr>`).join('')}</tbody></table></div>${plus}` : '<div class="empty">Aucune sortie pour ce filtre.</div>'}`, auto);
    $('#h-depuis').onchange = (e) => { ui.histDepuis = e.target.value || null; ui.histPage = 0; viewHistorique(); };
    return;
  }
  const byDay = {};
  for (const a of rows) (byDay[a.sorti_le.slice(0, 10)] ??= []).push(a);
  setDock(catChips(ui.histCat, 'hcat', catsVisibles(S.historique_a_classer)) + motifs.replace('class="chips"', 'class="chips" style="padding:0"') + histOnglets(), auto);
  ecrire(v, (rows.length ? `<p class="muted small intro">Tout ce qui est sorti du congélateur. Une erreur ? « Remettre » si le produit est encore au congélateur, « Plutôt jeté » s'il n'a pas été mangé, « Supprimer » pour effacer la ligne.</p>` + Object.entries(byDay).map(([d, list]) => `
    <div class="group-title">${fmtDate(d)}</div>
    <ul class="list">${list.map((a) => `<li class="row hist-row" style="cursor:default">
      <span class="cat" aria-hidden="true">${a.icone}</span>
      <span class="main"><span class="name">${esc(a.produit)} · ${sortieTexte(a)}</span>
      <span class="sub">${esc(motifTexte(a.motif))} · resté ${dureeTexte(a.jours_au_congelateur)} au congélateur${plusieursLieux() && a.congelateur ? ` · 📍 ${esc(a.congelateur)}` : ''}</span></span>
      <span class="hist-actions">
        <button class="btn" data-restore="${a.id}" aria-label="Remettre au congélateur : ${esc(a.produit)}">Remettre</button>${motifBouton(a)}
        <button class="btn danger" data-hsuppr="${a.id}" data-nom="${esc(a.produit)}" aria-label="Supprimer de l'historique : ${esc(a.produit)}">Supprimer</button>
      </span></li>`).join('')}</ul>`).join('') + plus
    : '<div class="empty"><p>Aucune sortie pour ce filtre.</p></div>'), auto);
}

// ---------- Bilan (D-034) ----------
// Mangé en bleu, jeté en orange : paire validée pour le daltonisme (clair et sombre). Les chiffres sont
// toujours écrits aussi (légende, valeurs, tableau) : la couleur n'est jamais seule à porter l'information.
const moisCourt = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
const moisLong = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function barresHtml(items, { valeur, libelle, serie, unite }) {
  const max = Math.max(1, ...items.map(valeur));
  return `<ul class="barres">${items.map((x) => `<li>
    <span class="b-nom">${libelle(x)}</span>
    <span class="b-piste"><span class="b-barre ${serie}" style="width:calc((100% - 84px) * ${Math.max(0.02, valeur(x) / max).toFixed(3)})"></span><span class="b-val">${unite(x)}</span></span>
  </li>`).join('')}</ul>`;
}

function colonnesHtml(mois) {
  const max = Math.max(1, ...mois.map((r) => r.mange + r.jete));
  const pas = max <= 4 ? 1 : max <= 10 ? 5 : Math.ceil(max / 2 / 5) * 5; // graduations rondes
  const haut = Math.max(pas, Math.ceil(max / pas) * pas);
  const graduations = [];
  for (let g = 0; g <= haut; g += pas) graduations.push(g);
  return `<div class="cols" style="--cols:${mois.length}">
    <div class="cols-grille" aria-hidden="true">${graduations.map((g) => `<span style="bottom:${(g / haut) * 100}%"><i>${g}</i></span>`).join('')}</div>
    <div class="cols-zone">${mois.map((r) => {
      const hM = (r.mange / haut) * 100;
      const hJ = (r.jete / haut) * 100;
      const txt = `${moisLong(r.mois)} : ${pluriel(r.mange, 'paquet')} mangé${r.mange > 1 ? 's' : ''}, ${r.jete} jeté${r.jete > 1 ? 's' : ''}`;
      return `<button class="col" data-tip="${esc(txt)}" aria-label="${esc(txt)}">
        <span class="col-pile">${r.jete ? `<span class="seg jete ${r.mange ? '' : 'seul'}" style="height:${hJ}%"></span>` : ''}${r.mange ? `<span class="seg mange ${r.jete ? '' : 'haut'}" style="height:${hM}%"></span>` : ''}</span>
        <span class="col-mois">${moisCourt(r.mois)}</span></button>`;
    }).join('')}</div>
  </div>`;
}

async function viewBilan(auto = false) {
  const v = $('#view');
  const tour = auto ? histTour : ++histTour;
  const periode = ui.bilanMois ?? 12;
  let b;
  try { b = await api('GET', `/api/bilan?mois=${periode}`); } catch (e) {
    if (!auto && tour === histTour && ui.view === 'historique') ecrire(v, `<div class="empty">${esc(e.message)}</div>`);
    return;
  }
  if (auto) await listeCalme();
  if (ui.view !== 'historique' || ui.histTab !== 'bilan' || tour !== histTour) return;
  const periodes = `<div class="chips" role="group" aria-label="Période">${[3, 6, 12].map((m) => `<button class="chip" data-bilanmois="${m}" aria-pressed="${periode === m}">${m} mois</button>`).join('')}</div>`;
  const cat = (id) => catById(id) ?? { icone: '🛒', nom: 'À classer' };
  const cm = b.ce_mois;
  const evol = b.mois_precedent && cm.gaspillage !== null && b.mois_precedent.gaspillage !== null
    ? (() => { const d = cm.gaspillage - b.mois_precedent.gaspillage; return d === 0 ? 'comme le mois dernier' : `${d < 0 ? '↓' : '↑'} ${Math.abs(d)} point${Math.abs(d) > 1 ? 's' : ''} par rapport au mois dernier`; })()
    : '';
  // Vide seulement s'il n'y a ni sortie ni courses sur la période (les courses ont leur propre partie).
  const rien = !b.total.mange && !b.total.jete && !b.total.absent && !b.courses?.articles;
  const conseil = b.plus_jetes[0]?.fois >= 2 ? `<p class="small conseil">💡 ${esc(b.plus_jetes[0].produit)} : jeté ${b.plus_jetes[0].fois} fois. En congeler moins à la fois, ou en plus petits paquets ?</p>` : '';
  const c = b.courses;
  const html = rien ? `<div class="empty"><div class="big">📊</div><p>Rien à montrer sur ${periode} mois : ni sortie, ni vérification, ni courses.<br>Le bilan se remplit tout seul au fil des sorties et des courses.</p></div>` : `
    <div class="card bilan-card"><h2>Ce mois-ci <span class="muted small">· ${moisLong(cm.mois)}</span></h2>
      <div class="stats">
        <div class="stat"><span class="v">${cm.mange}</span><span class="l"><i class="pastille mange"></i>paquets mangés</span></div>
        <div class="stat"><span class="v">${cm.jete}</span><span class="l"><i class="pastille jete"></i>paquets jetés</span></div>
        <div class="stat"><span class="v">${cm.gaspillage ?? '—'}${cm.gaspillage !== null ? ' %' : ''}</span><span class="l">de gaspillage</span></div>
      </div>
      ${evol ? `<p class="small muted">Gaspillage : ${evol}.</p>` : ''}
      ${cm.absent ? `<p class="small muted">Et ${pluriel(cm.absent, 'paquet')} introuvable${cm.absent > 1 ? 's' : ''} à la vérification.</p>` : ''}
    </div>
    <div class="card bilan-card"><h2>Mois par mois <span class="muted small">· ${b.total.gaspillage ?? 0} % jeté sur ${periode} mois</span></h2>
      <div class="legende"><span><i class="pastille mange"></i>Mangé</span><span><i class="pastille jete"></i>Jeté</span><span class="muted">en paquets</span></div>
      ${colonnesHtml(b.mois)}
      ${b.total.absent ? `<p class="small muted">Et ${pluriel(b.total.absent, 'paquet')} introuvable${b.total.absent > 1 ? 's' : ''} à la vérification sur ${periode} mois (hors gaspillage).</p>` : ''}
      <div class="bilan-tip" role="status" aria-live="polite" hidden></div>
      <details class="tableau" ${ui.ouverts.has('bilan-tableau') ? 'open' : ''} data-keep="bilan-tableau"><summary class="small plus pli">Voir les chiffres</summary>
        <table class="table"><thead><tr><th>Mois</th><th>Mangé</th><th>Jeté</th><th>Gaspillage</th></tr></thead><tbody>
        ${b.mois.map((r) => `<tr><td>${moisLong(r.mois)}</td><td>${r.mange}</td><td>${r.jete}</td><td>${r.mange + r.jete ? `${Math.round((r.jete / (r.mange + r.jete)) * 100)} %` : '—'}</td></tr>`).join('')}</tbody></table></details>
    </div>
    <div class="bilan-grille">
      <div class="card bilan-card"><h2>Les plus mangés</h2>
        ${b.plus_manges.length ? barresHtml(b.plus_manges, { valeur: (x) => x.portions, libelle: (x) => `${cat(x.categorie_id).icone} ${esc(x.produit)}`, serie: 'mange', unite: (x) => pluriel(x.portions, 'paquet') }) : '<p class="muted small">Rien encore.</p>'}
      </div>
      <div class="card bilan-card"><h2>Les plus jetés</h2>
        ${b.plus_jetes.length ? barresHtml(b.plus_jetes, { valeur: (x) => x.portions, libelle: (x) => `${cat(x.categorie_id).icone} ${esc(x.produit)}`, serie: 'jete', unite: (x) => pluriel(x.portions, 'paquet') }) + conseil : '<p class="muted small">Rien de jeté sur la période 👏</p>'}
      </div>
      <div class="card bilan-card"><h2>Temps au congélateur <span class="muted small">· avant d'être mangé, en moyenne</span></h2>
        ${b.duree_moyenne.length ? barresHtml(b.duree_moyenne, { valeur: (x) => x.jours, libelle: (x) => `${cat(x.categorie_id).icone} ${esc(cat(x.categorie_id).nom)}`, serie: 'mange', unite: (x) => dureeTexte(x.jours) }) : '<p class="muted small">Rien encore.</p>'}
      </div>
      <div class="card bilan-card"><h2>Courses</h2>
        ${c.articles ? `<div class="stats">
          <div class="stat"><span class="v">${c.fois}</span><span class="l">fois les courses</span></div>
          <div class="stat"><span class="v">${c.articles}</span><span class="l">articles achetés</span></div>
          <div class="stat"><span class="v">${c.ranges}</span><span class="l">rangés au congélateur</span></div>
        </div>
        <p class="small muted" style="margin-bottom:4px">Achetés le plus souvent</p>
        ${barresHtml(c.plus_achetes, { valeur: (x) => x.fois, libelle: (x) => `${rubrique(x.rayon).icone} ${esc(x.produit)}`, serie: 'mange', unite: (x) => `${x.fois} fois` })}` : '<p class="muted small">Aucune course terminée sur la période. Elles apparaîtront ici après « Terminer les courses ».</p>'}
      </div>
    </div>`;
  const neuf = ecrire(v, isDesk()
    ? `${histOnglets()}<div class="toolbar-row">${periodes.replace('class="chips"', 'class="chips" style="padding:0"')}</div>${html}`
    : `<div class="list-bottom bilan">${html}</div>`, auto);
  if (!isDesk()) setDock(periodes + histOnglets(), auto);
  if (!neuf) return; // même contenu : les colonnes réagissent déjà au toucher
  // Survol ou toucher d'une colonne : le détail du mois s'affiche (aussi au clavier).
  const tip = v.querySelector('.bilan-tip');
  v.querySelectorAll('.col').forEach((col) => {
    const montrer = () => {
      if (!tip) return;
      v.querySelectorAll('.col.actif').forEach((x) => x.classList.remove('actif'));
      col.classList.add('actif');
      tip.textContent = col.dataset.tip;
      tip.hidden = false;
    };
    col.addEventListener('pointerenter', montrer);
    col.addEventListener('focus', montrer);
    col.addEventListener('click', montrer);
  });
}

// ---------- Vue Inventaire ----------
function viewInventaire(auto = false) {
  const v = $('#view');
  const inv = S.inventaire;
  if (!inv.enCours) {
    const per = catsVisibles().map((c) => {
      const items = S.stock.filter((i) => i.categorie_id === c.id);
      return { c, n: items.length, q: items.reduce((s, i) => s + i.quantite, 0), alert: items.filter((i) => i.statut !== 'ok').length };
    });
    ecrire(v, `
      <div class="card explain"><h2>Vérifier le congélateur</h2>
        <p><b>À quoi ça sert ?</b> À remettre l'appli d'accord avec ce qu'il y a vraiment dans le congélateur, par exemple quand quelqu'un a pris un produit sans le noter.</p>
        <p><b>Comment ?</b> Ouvrez le congélateur. L'appli montre les produits d'une catégorie ; pour chacun, touchez :</p>
        <ul class="small">
          <li><b>✔ Il y est</b> : rien ne change ;</li>
          <li><b>−1 / +1</b> : il y a un paquet de moins ou de plus, touchez autant de fois qu'il faut ;</li>
          <li><b>✗ Absent</b> : il n'y est plus (il passe dans l'historique).</li>
        </ul>
        ${plusieursLieux() ? '<p class="small">Avec plusieurs congélateurs, choisissez en bas celui devant lequel vous êtes, puis passez au suivant.</p>' : ''}
        <p class="small">« Tout bon » valide une catégorie d'un coup. Comptez 5 minutes. Ce n'est pas obligatoire : faites-le de temps en temps.</p>
        <p class="muted small">${inv.dernier ? `Dernière vérification : ${fmtDateTime(inv.dernier)}.` : 'Jamais vérifié pour l\'instant.'}</p>
        <button class="btn primary wide desk-block" data-action="inv-start">📋 Commencer la vérification</button></div>
      <div class="card"><h2>Contenu par catégorie</h2>
        ${per.map((p) => `<div class="cat-summary"><span class="e">${p.c.icone}</span><span class="main"><b>${esc(p.c.nom)}</b><br><span class="muted small">${p.n} produit${p.n > 1 ? 's' : ''} · ${p.q} paquet${p.q > 1 ? 's' : ''}</span></span>${p.alert ? `<span class="rest bientot" style="font-size:.78rem;font-weight:700;padding:3px 8px;border-radius:999px">${p.alert} à manger bientôt</span>` : ''}</div>`).join('')}
        <p class="small" style="margin-bottom:0"><b>Total : ${S.stock.length} produits, ${S.stock.reduce((s, i) => s + i.quantite, 0)} paquets</b>
        ${plusieursLieux() ? `<br><span class="muted">${S.congelateurs.map((f) => `📍 ${esc(f.nom)} : ${f.produits}`).join(' · ')}</span>` : ''}</p></div>
      <div class="desk-only btn-row"><button class="btn" data-action="print">🖨 Imprimer la feuille de vérification</button><a class="btn" href="/api/export/stock.csv">Export CSV</a></div>`, auto);
    setDock(`<button class="btn primary wide" data-action="inv-start">📋 Commencer la vérification</button>`, auto);
    return;
  }
  const debut = inv.enCours.debut;
  const cat = catsVisibles().some((c) => c.id === ui.invCat) ? ui.invCat : S.categories[0].id;
  const multi = plusieursLieux();
  if (!S.congelateurs.some((f) => f.id === ui.invLieu)) ui.invLieu = lieuParDefaut();
  const lieu = ui.invLieu;
  const ici = (i) => !multi || i.congelateur_id === lieu; // on vérifie un congélateur à la fois
  // Le produit qu'on est en train de corriger ne bouge pas sous le doigt : il descend quand on passe au suivant.
  const items = S.stock.filter((i) => i.categorie_id === cat && ici(i))
    .map((i) => {
      const done = !!i.verifie_le && i.verifie_le >= debut;
      const actif = i.id === ui.invActif;
      return { ...i, done, actif, bas: done && (!actif || ui.invEnBas) };
    })
    .sort((a, b) => a.bas - b.bas || a.produit.localeCompare(b.produit, 'fr'));
  const p = inv.progression;
  const pct = p.total ? Math.round((p.faits / p.total) * 100) : 100;
  const tabsHtml = `<div class="cat-tabs">${catsVisibles().map((c) => {
      const all = S.stock.filter((i) => i.categorie_id === c.id && ici(i));
      const ok = all.filter((i) => i.verifie_le && i.verifie_le >= debut).length;
      return `<button class="cat-tab" data-invcat="${c.id}" aria-label="${esc(c.nom)} : ${ok} sur ${all.length}" aria-pressed="${c.id === cat}"><span class="e">${c.icone}</span>${ok}/${all.length}</button>`;
    }).join('')}</div>`;
  const itemsHtml = items.map((i) => `<div class="inv-item ${i.done && !i.actif ? 'done' : ''}">
      <span class="main"><b>${esc(i.produit)}</b> · <span aria-live="polite">${paquetsPoids(i.quantite, i.poids_g)}</span><span class="sub muted small">congelé le ${fmtDate(i.congele_le)}</span></span>
      ${i.done && !i.actif ? `<span class="inv-done">✔ vérifié</span><button class="btn inv-modif" data-inv="modifier" data-id="${i.id}" aria-label="Modifier ${esc(i.produit)}">Modifier</button>` : `<span class="inv-actions">
        ${i.done
          ? `<button class="btn good" data-inv="fini" data-id="${i.id}">✔ C'est bon</button>`
          : `<button class="btn good" data-inv="present" data-id="${i.id}" aria-label="Présent">✔ Il y est</button>`}
        <button class="btn" data-inv="moins" data-id="${i.id}" aria-label="Une de moins" ${i.quantite <= 1 ? 'disabled' : ''}>−1</button>
        <button class="btn" data-inv="plus" data-id="${i.id}" aria-label="Une de plus">+1</button>
        <button class="btn danger" data-inv="absent" data-id="${i.id}" aria-label="Absent">✗ Absent</button></span>`}
    </div>`).join('') || `<div class="empty small">Aucun produit dans cette catégorie${multi ? ` (${esc(lieuNom(lieu))})` : ''}.</div>`;
  const actionsHtml = `<div class="btn-row">
      <button class="btn good" data-action="inv-catok" ${items.some((i) => !i.done) ? '' : 'disabled'}>✔ Tout bon</button>
      <button class="btn" data-action="inv-oublie">＋ Pas dans la liste</button>
      <button class="btn primary" data-action="inv-finish">Terminer</button>
    </div>`;
  ecrire(v, `
    <div class="card"><b>Vérification en cours</b> <span class="muted small">depuis ${fmtDateTime(debut)}</span>
      <div class="progress" aria-label="Progression"><div style="width:${pct}%"></div></div>
      <span class="small">${p.faits} / ${p.total} vérifiés</span></div>
    <div class="list-bottom verif">
    <p class="muted small">Regardez dans le congélateur. Pour chaque produit : <b>Il y est</b>, <b>−1 / +1</b> autant de fois qu'il faut si le nombre de paquets a changé, ou <b>Absent</b> s'il n'est plus là. Un produit trouvé mais absent de la liste : « ＋ Pas dans la liste ».</p>
    <div class="list">${itemsHtml}</div></div>
    <div class="desk-block">${multi ? lieuChips(lieu, 'invlieu', { tous: false, label: 'Congélateur vérifié' }) : ''}${tabsHtml}${actionsHtml}</div>`, auto);
  setDock((multi ? lieuChips(lieu, 'invlieu', { tous: false, label: 'Congélateur vérifié' }) : '') + tabsHtml + actionsHtml, auto);
  return;
}

// Les touches rapides (−1, −1, −1) partent l'une après l'autre : chacune compte, et l'écran finit sur le bon nombre.
let invFile = Promise.resolve();
function invVerifier(id, kind) {
  if (kind === 'modifier' || kind === 'fini') {
    ui.invActif = kind === 'modifier' ? id : null;
    ui.invEnBas = kind === 'modifier';
    viewInventaire();
    return;
  }
  invFile = invFile.then(async () => {
    const i = S.stock.find((x) => x.id === id);
    if (!i) return;
    const ecart = { moins: -1, plus: 1 }[kind];
    if (ecart && i.quantite + ecart < 1) return; // dernier paquet : c'est « Absent »
    if (!ecart) ui.invActif = null;
    else if (ui.invActif !== id) { ui.invActif = id; ui.invEnBas = false; }
    // −1 / +1 : pas de message, il cacherait les boutons ; le nombre change sur la ligne et la touche inverse suffit à revenir.
    if (ecart) hideToast();
    const msg = { present: `Présent : ${i.produit}`, absent: `Absent : ${i.produit}` }[kind];
    await act('POST', '/api/inventaire/verifier', { item_id: id, action: ecart ? 'quantite' : kind, ...(ecart ? { ecart } : {}) }, msg);
  }).catch(() => {}); // message déjà affiché
}

async function invFinish() {
  try {
    const r = await api('POST', '/api/inventaire/terminer');
    await refresh();
    const s = r.resume;
    const depasses = S.stock.filter((i) => i.statut === 'depasse');
    openSheet(`<h2>Vérification terminée ✔</h2>
      <div class="stats"><div><b>${s.verifies}</b>vérifiés</div><div><b>${s.corriges}</b>corrigés</div><div><b>${s.absents}</b>absents</div><div><b>${s.ajoutes}</b>ajoutés</div></div>
      ${r.ecarts.length ? `<h3>Écarts</h3><ul class="small">${r.ecarts.map((e) => `<li>${esc(e.produit)} × ${e.quantite}</li>`).join('')}</ul><p class="muted small">Les produits absents sont dans l'historique (« Remettre » en cas d'erreur).</p>` : ''}
      ${r.nonVerifies ? `<p class="small">${r.nonVerifies} produit(s) non vérifié(s) ont été laissés tels quels.</p>` : ''}
      ${depasses.length ? `<button class="btn danger wide" data-a="dep">🔴 ${depasses.length} produit${depasses.length > 1 ? 's urgents' : ' urgent'} à manger</button>` : ''}
      <button class="btn primary wide" style="margin-top:8px" data-a="ok">Fermer</button>`)
      .addEventListener('click', (e) => {
        const a = e.target.closest('button')?.dataset.a;
        if (a === 'ok') closeSheet();
        if (a === 'dep') openAlert('depasse');
      });
  } catch (e) { toast(e.message, null, true); }
}

function printSheet() {
  let el = $('#print-area');
  if (!el) { el = document.createElement('div'); el.id = 'print-area'; el.className = 'print-only'; document.body.append(el); }
  const multi = plusieursLieux();
  el.innerHTML = `<h1>Vérification du congélateur — ${fmtDate(S.today)}</h1>` + catsVisibles().map((c) => {
    const items = S.stock.filter((i) => i.categorie_id === c.id)
      .sort((a, b) => lieuNom(a.congelateur_id).localeCompare(lieuNom(b.congelateur_id), 'fr'));
    return `<h2>${c.icone} ${esc(c.nom)} (${items.length})</h2><table><thead><tr><th>✔</th>${multi ? '<th>Congélateur</th>' : ''}<th>Produit</th><th>Qté</th><th>Qté réelle</th><th>Congelé le</th><th>À consommer avant</th></tr></thead><tbody>
      ${items.map((i) => `<tr><td><span class="box"></span></td>${multi ? `<td>${esc(lieuNom(i.congelateur_id))}</td>` : ''}<td>${esc(i.produit)}</td><td>${i.quantite}</td><td></td><td>${fmtDate(i.congele_le)}</td><td>${fmtDate(i.date_limite)}</td></tr>`).join('') || `<tr><td colspan="${multi ? 7 : 6}">—</td></tr>`}</tbody></table>`;
  }).join('') + '<h2>Produits trouvés en plus</h2><table><tbody>' + '<tr><td style="height:24px"></td><td></td><td></td></tr>'.repeat(6) + '</tbody></table>';
  window.print();
}

// ---------- Vue Réglages ----------
const fmtTaille = (o) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);

// Un sommaire, puis une partie à la fois (D-046). Sur PC, le sommaire reste à gauche.
const REGLAGES = [
  { id: 'lieux', ico: '📍', nom: 'Mes congélateurs' },
  { id: 'durees', ico: '⏱', nom: 'Durées de conservation' },
  { id: 'rappels', ico: '🔔', nom: 'Rappels' },
  { id: 'sauvegardes', ico: '💾', nom: 'Sauvegardes' },
  { id: 'apparence', ico: '🎨', nom: 'Apparence' },
];
const THEMES = [['auto', '📱 Auto'], ['clair', '☀️ Clair'], ['sombre', '🌙 Sombre']];
const partieReglages = () => ui.reg ?? (isDesk() ? 'lieux' : null);

/** « aujourd'hui à 03:00 », « hier à 03:00 », sinon la date. */
function quandTexte(iso) {
  const jour = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const d = new Date(iso);
  const ecart = Math.round((jour(d) - jour(new Date())) / 86400000);
  const nom = { '-1': 'hier', 0: "aujourd'hui", 1: 'demain' }[ecart];
  return nom ? `${nom} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : fmtDateTime(iso);
}

/** État des sauvegardes en une phrase. `b` (facultatif) : /api/sauvegardes, qui vérifie aussi Nextcloud en direct. */
function etatSauvegardes(b) {
  const s = S.sauvegarde;
  const vx = b ? Object.values(b.voyants) : [];
  const derniere = s.derniere ? `Dernière : ${quandTexte(s.derniere)}` : 'Aucune pour l\'instant';
  if (s.alerte || vx.some((x) => x.etat === 'echec')) return { led: 'echec', titre: '⚠️ Un problème de sauvegarde', detail: derniere };
  if (b && vx.every((x) => x.etat === 'inactif')) return { led: 'inactif', titre: 'Les sauvegardes sont arrêtées', detail: derniere };
  if (!s.derniere) return { led: 'attente', titre: 'Pas encore de sauvegarde', detail: b?.prochaine ? `La première : ${quandTexte(b.prochaine)}` : derniere };
  return { led: 'ok', titre: '✅ Tout est sauvegardé', detail: derniere };
}
const LED_TXT = { ok: 'OK', echec: 'problème', attente: 'en attente', inactif: 'désactivée' };
const ledHtml = (etat, nom) => `<span class="led ${etat}" role="img" aria-label="${nom} : ${LED_TXT[etat]}"></span>`;

function sommaireHtml(actuelle) {
  const perso = Object.keys(S.durees_perso ?? {}).length;
  const r = S.reglages;
  const sauv = etatSauvegardes();
  const resume = {
    lieux: S.congelateurs.map((f) => esc(f.nom)).join(', '),
    durees: `Par catégorie${perso ? ` · ${perso} choisie${perso > 1 ? 's' : ''} par vous` : ''}`,
    rappels: `« ${STATUTS.bientot} » : ${r.seuil_alerte_jours} jours · Vérifier : ${r.inventaire_rappel_mois ? `${r.inventaire_rappel_mois} mois` : 'jamais'}`,
    sauvegardes: sauv.led === 'ok' ? sauv.detail : sauv.titre,
    apparence: THEMES.find(([k]) => k === (window.congeloTheme?.get() ?? 'auto'))[1].replace(/^\S+ /, ''),
  };
  return `<nav class="reg-menu" aria-label="Réglages">${REGLAGES.map((x) => `<button data-reglage="${x.id}" ${x.id === actuelle ? 'aria-current="page"' : ''}>
    <span class="e" aria-hidden="true">${x.ico}</span><span class="main"><b>${x.nom}</b><span class="sub">${resume[x.id]}</span></span>${x.id === 'sauvegardes' ? ledHtml(sauv.led, 'Sauvegardes') : ''}</button>`).join('')}</nav>`;
}

const nombreHtml = (cle, valeur, min, max, unite, label) => `<span class="unit"><input type="number" inputmode="numeric" min="${min}" max="${max}" value="${valeur}" data-reg="${cle}" style="width:80px" aria-label="${esc(label)}"> ${unite}</span>`;

const PARTIES = {
  lieux: () => `<div class="card"><h2>Mes congélateurs</h2>
      <p class="muted small" style="margin-top:0">Pour savoir où est rangé chaque produit. Touchez un nom pour le changer. Un congélateur se retire quand il est vide ; son historique est gardé.</p>
      <p class="small"><b>Panne ou dégivrage ?</b> « Vider » déplace, sort ou jette son contenu d'un coup.</p>
      ${S.congelateurs.map((f) => `<div class="field-row lieu-row">
        <input type="text" value="${esc(f.nom)}" maxlength="30" data-lieunom="${f.id}" aria-label="Nom du congélateur ${esc(f.nom)}">
        <span class="small muted">${f.produits} produit${f.produits > 1 ? 's' : ''}</span>
        ${f.produits
          ? `<button class="btn" data-lieuvider="${f.id}" aria-label="Vider le congélateur ${esc(f.nom)} (panne, dégivrage)">Vider…</button>`
          : `<button class="btn" data-lieuretirer="${f.id}" ${S.congelateurs.length <= 1 ? 'disabled' : ''} aria-label="Retirer le congélateur ${esc(f.nom)}">Retirer</button>`}</div>`).join('')}
      <form class="other-form" data-form="lieu-nouveau" style="margin-top:10px"><input type="text" name="nom" maxlength="30" placeholder="Nouveau congélateur…" aria-label="Nom du nouveau congélateur" autocomplete="off"><button class="btn" type="submit">＋ Ajouter</button></form></div>`,

  durees: ({ r, keep }) => `<div class="card"><h2>Durées de conservation</h2>
      <p class="muted small" style="margin-top:0">La date « à manger avant » se calcule toute seule. Les produits courants ont leur propre durée conseillée ; les autres prennent celle de leur catégorie.</p>
      ${r.categories.filter((c) => catsVisibles().some((x) => x.id === c.id)).map((c) => `<div class="field-row"><span>${c.icone} ${esc(c.nom)}</span>${nombreHtml(`duree:${c.id}`, c.duree_mois, 1, 36, 'mois', `Durée ${c.nom} en mois`)}</div>`).join('')}
      ${vosDureesHtml()}
      <details class="durees" ${keep('durees')}><summary class="small pli">Durées conseillées par produit, et leurs sources</summary>
        <p class="small muted">Durées pour garder le goût et la texture : à −18 °C, un aliment reste sain au-delà. Valeur basse de la fourchette de la source. Un « bœuf haché » ou un « pavé de saumon » est reconnu comme un haché ou un saumon. Un produit acheté surgelé : touchez « ❄️ Acheté surgelé » à l'ajout, ou « changer » dans sa fiche, et choisissez d'après la date du paquet.</p>
        <table class="durees-table"><tbody>${DUREES_PRODUITS.filter(([, mois]) => mois).map(([noms, mois, cats, src, fourchette]) => `<tr><td>${esc(noms.slice(0, 3).join(', ').replace(/^./, (x) => x.toUpperCase()))}${noms.length > 3 ? '…' : ''}</td><td><b>${mois === 12 ? '1 an' : `${mois} mois`}</b></td><td class="muted">${esc(fourchette)}</td></tr>`).join('')}</tbody></table>
        <p class="small">Sources : ${Object.values(SOURCES_DUREES).map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${esc(x.nom)}</a>`).join(' · ')}</p>
      </details></div>`,

  rappels: ({ r }) => `<div class="card"><h2>Rappels</h2>
      <div class="field-row long"><span>Classer en « ${STATUTS.bientot} » quand il reste moins de</span>${nombreHtml('seuil_alerte_jours', r.seuil_alerte_jours, 1, 180, 'jours', 'Seuil Bientôt en jours')}</div>
      <div class="field-row long"><span>Rappeler de vérifier le congélateur tous les <span class="muted small">(0 = jamais)</span></span>${nombreHtml('inventaire_rappel_mois', r.inventaire_rappel_mois, 0, 12, 'mois', 'Rappel de vérification en mois')}</div></div>`,

  apparence: () => `<div class="card"><h2>Apparence</h2>
      <p class="muted small" style="margin-top:0">Réglage propre à cet appareil.</p>
      <div class="theme-choix" role="group" aria-label="Thème">
        ${THEMES.map(([k, l]) => `<button class="btn" data-theme-choix="${k}" aria-pressed="${(window.congeloTheme?.get() ?? 'auto') === k}">${l}</button>`).join('')}
      </div>
      <p class="muted small">Auto : comme le réglage de l'appareil.</p></div>`,

  sauvegardes: sauvegardesHtml,
};

/** Deux niveaux : l'état et un bouton ; le reste replié sous « Options avancées ». */
function sauvegardesHtml({ r, b, keep }) {
  const vx = b.voyants;
  const etat = etatSauvegardes(b);
  const sw = (key, on, label) => `<div class="field-row"><span>${label}</span><label class="switch"><input type="checkbox" data-reg="${key}" ${on ? 'checked' : ''} aria-label="${esc(label)}"><span></span></label></div>`;
  const voyant = (x, cle, nom) => (x.etat === 'inactif' ? '' : `<div class="voyant ${x.etat}" data-voyant="${cle}">${ledHtml(x.etat, nom)}<span><b>${nom} : ${LED_TXT[x.etat]}</b>${x.etat === 'ok' ? '' : `
    <br><span class="small">${esc(x.message)}${x.le ? ` (${fmtDateTime(x.le)})` : ''}</span>`}</span></div>`);
  const isoFichier = (f) => f.slice(8, 24).replace('_', 'T').replace(/T(\d\d)-(\d\d)$/, 'T$1:$2');
  const ligneSauv = (x, source) => {
    const quand = fmtDateTime(source === 'maj' ? x.le : isoFichier(x.fichier));
    return `<div class="field-row"><span class="small"><b>${quand}</b> · ${fmtTaille(x.taille_octets)}
      ${x.meta ? `<br><span class="muted">${x.meta.produits_au_congelateur} produits, ${x.meta.archives} archives${x.meta.courses ? `, ${x.meta.courses} article${x.meta.courses > 1 ? 's' : ''} de courses` : ''}${x.meta.nom_origine ? ` · ${esc(x.meta.nom_origine)}` : ''}</span>` : ''}</span>
      <button class="btn" data-restore-backup="${esc(x.fichier)}" data-source="${source}" data-quand="${esc(quand)}">Restaurer</button></div>`;
  };
  const groupeSauv = (titre, items, source, aide = '') => (items.length ? `<h3>${titre} <span class="muted small">(${items.length})</span></h3>
    ${aide ? `<p class="muted small" style="margin-top:0">${aide}</p>` : ''}
    ${items.slice(0, 5).map((x) => ligneSauv(x, source)).join('')}
    ${items.length > 5 ? `<details ${keep(`plus-${source}-${titre}`)}><summary class="small plus pli">Voir les ${items.length - 5} autres</summary>${items.slice(5).map((x) => ligneSauv(x, source)).join('')}</details>` : ''}` : '');
  const DECL = { automatique: 'Sauvegarde automatique', manuel: 'Sauvegarde manuelle', avant_restauration: 'Copie avant restauration', avant_raz: 'Copie avant remise à zéro',
    demarrage: 'Sauvegarde au démarrage', restauration: 'Restauration', telechargement: 'Copie téléchargée', import: 'Copie importée' };
  const DEST = { local: 'serveur', nextcloud: 'Nextcloud', ordinateur: 'cet appareil', maj: 'avant mise à jour' };
  const ligneJournal = (j) => `<tr class="${j.resultat === 'ok' ? 'ok' : 'ko'}"><td class="nowrap">${fmtDateTime(j.le)}</td>
    <td>${j.resultat === 'ok' ? '✔' : '✖'} ${esc(DECL[j.declenchement] ?? j.declenchement)} · ${esc(DEST[j.destination] ?? j.destination)}${j.message ? `<br><span class="small ${j.resultat === 'ok' ? 'muted' : ''}">${esc(j.message)}</span>` : ''}</td></tr>`;
  const jours = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const nc = r.nextcloud_actif === '1';
  const auto = r.sauvegarde_auto === '1';
  const bloc = (cle, ico, titre, contenu) => `<details class="bloc" data-sauv="${cle}" ${keep(`sauv-${cle}`)}><summary class="pli"><span>${ico} ${titre}</span></summary><div class="bloc-corps">${contenu}</div></details>`;
  return `<div class="card" data-sauv="etat"><h2>Sauvegardes</h2>
      <p class="etat-sauv ${etat.led}"><b>${etat.titre}</b><br><span class="small">${etat.detail}${b.prochaine && S.sauvegarde.derniere ? ` · Prochaine : ${quandTexte(b.prochaine)}` : ''}</span></p>
      ${S.sauvegarde.alerte ? `<p class="small when depasse">${esc(S.sauvegarde.message)}</p>` : ''}
      ${voyant(vx.local, 'local', 'Sur le serveur')}${voyant(vx.nextcloud, 'nextcloud', 'Nextcloud')}
      <button class="btn primary wide" data-action="backup-now" style="margin-top:8px">💾 Sauvegarder maintenant</button></div>

    <h3 class="reg-titre">Options avancées</h3>
    ${bloc('restaurer', '↩️', 'Restaurer une sauvegarde', `
      <p class="muted small">Toutes les sauvegardes peuvent être restaurées. L'état actuel est sauvegardé juste avant : une restauration se défait en restaurant cette copie.</p>
      ${groupeSauv('Sur le serveur', b.local.filter((x) => !x.fichier.includes('-import')), 'local')}
      ${groupeSauv('Sur Nextcloud', b.nextcloud, 'nextcloud')}
      ${groupeSauv('Copies importées', b.local.filter((x) => x.fichier.includes('-import')), 'local')}
      ${groupeSauv('Avant les mises à jour', b.maj ?? [], 'maj', 'Faites par le script de mise à jour du serveur.')}
      ${b.local.length + b.nextcloud.length + (b.maj ?? []).length ? '' : '<p class="muted small">Aucune sauvegarde pour l\'instant.</p>'}`)}
    ${bloc('ordinateur', '⬇️', 'Copie sur cet appareil', `
      <p class="muted small">Une copie complète (stock, historique, courses, réglages) à garder sur un ordinateur ou une clé USB. Si le serveur et Nextcloud tombent en panne, elle permet de tout retrouver.</p>
      <div class="btn-row">
        <a class="btn" href="/api/sauvegardes/copie" download data-action="copie">⬇️ Télécharger une copie</a>
        <label class="btn" for="import-fichier" tabindex="0">⬆️ Importer une copie…</label>
        <input type="file" id="import-fichier" accept=".gz,.db,application/gzip,application/octet-stream" hidden>
      </div>
      <p class="muted small">Une copie importée est vérifiée puis ajoutée à « Restaurer une sauvegarde » : rien n'est remplacé tant que vous ne touchez pas « Restaurer ».</p>`)}
    ${bloc('planif', '🕒', 'Sauvegarde automatique', `
      ${sw('sauvegarde_auto', auto, 'Sauvegarde automatique')}
      ${auto ? `<div class="field-row"><span>Fréquence</span><select data-reg="sauvegarde_frequence" aria-label="Fréquence" style="width:auto">${[['jour', 'Tous les jours'], ['semaine', 'Chaque semaine']].map(([k, l]) => `<option value="${k}" ${r.sauvegarde_frequence === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${r.sauvegarde_frequence === 'semaine' ? `<div class="field-row"><span>Jour</span><select data-reg="sauvegarde_jour" aria-label="Jour" style="width:auto">${jours.map((j, k) => `<option value="${k + 1}" ${Number(r.sauvegarde_jour) === k + 1 ? 'selected' : ''}>${j}</option>`).join('')}</select></div>` : ''}
      <div class="field-row"><span>Heure</span><input type="time" data-reg="sauvegarde_heure" aria-label="Heure" value="${r.sauvegarde_heure}" style="width:auto"></div>` : ''}
      ${sw('local_actif', r.local_actif === '1', 'Sauvegarde locale (serveur)')}
      <div class="field-row"><span>Sauvegardes locales conservées</span>${nombreHtml('local_conservation', r.local_conservation, 3, 90, '', 'Sauvegardes locales conservées')}</div>`)}
    ${bloc('nextcloud', '☁️', 'Nextcloud', `
      ${sw('nextcloud_actif', nc, 'Sauvegarde Nextcloud')}
      <details class="aide" ${keep('aide-nc')}><summary class="pli">❓ Aide : adresse, utilisateur, voyant rouge</summary>
        <ul class="small">
          <li><b>Adresse</b> : celle de Nextcloud dans le navigateur, avec le port s'il y en a un (ex. <code>http://192.168.0.59:8080</code>). Collée en entier, elle est raccourcie toute seule.</li>
          <li><b>Utilisateur</b> : votre identifiant de connexion Nextcloud. En cas de doute : Nextcloud → Fichiers → <b>Paramètres des fichiers</b> (en bas à gauche) → adresse WebDAV, qui se termine par <code>…/files/<b>identifiant</b></code>.</li>
          <li><b>Dossier</b> : créé tout seul s'il n'existe pas.</li>
          <li><b>Code à 6 chiffres</b> : Congélo ne le demande jamais. Avec la double authentification, le mot de passe d'application le remplace.</li>
        </ul>
        <p class="small"><b>Voyant rouge ?</b> « 401 » : identifiant ou mot de passe refusé ; si vous avez choisi « Non », essayez « Oui ». « 404 » : adresse ou utilisateur faux. « injoignable » : adresse ou port faux, ou Nextcloud éteint. Une fois corrigé, touchez <b>💾 Sauvegarder maintenant</b>.</p>
      </details>
      <form id="nc" data-form="nextcloud" data-double="${ncDouble()}" ${nc ? '' : 'hidden'}>
        <div class="field"><label for="nc-url">Adresse Nextcloud</label><input type="url" id="nc-url" value="${esc(r.nextcloud_url)}" placeholder="http://192.168.0.59:8080"></div>
        <div class="field"><label for="nc-user">Utilisateur</label><input type="text" id="nc-user" value="${esc(r.nextcloud_utilisateur)}" autocomplete="off" autocapitalize="none"></div>
        <div class="field"><span class="label" id="nc-double">Double authentification (un code en plus du mot de passe) ?</span>
          <div class="theme-choix deux" role="group" aria-labelledby="nc-double">${[['oui', '🔐 Oui'], ['non', 'Non']].map(([k, l]) => `<button type="button" class="btn" data-nc-double="${k}" aria-pressed="${ncDouble() === k}">${l}</button>`).join('')}</div>
          <p class="muted small">Vous ne savez pas ? Gardez « Oui » : cela marche dans tous les cas.</p></div>
        <div class="nc-aide si-oui"><b>Il faut un mot de passe d'application</b>, créé par Nextcloud pour Congélo :
          <ol>
            <li>Touchez le bouton ci-dessous et connectez-vous à Nextcloud.</li>
            <li>En bas de la page, « Appareils et sessions » : tapez <b>Congélo</b>, puis <b>Créer un nouveau mot de passe d'application</b>.</li>
            <li>Copiez-le (il n'est affiché qu'une fois), revenez ici et collez-le.</li>
          </ol>
          <button type="button" class="btn wide" data-action="nc-securite">Ouvrir la page Sécurité de Nextcloud</button>
          <p class="muted small">Ou à la main : votre avatar → Paramètres personnels → Sécurité.</p></div>
        <div class="nc-aide si-non"><b>Votre mot de passe Nextcloud habituel suffit.</b>
          <p class="muted small">Il est gardé chiffré sur le serveur. Si vous le changez un jour dans Nextcloud, il faudra le remettre ici.</p></div>
        <div class="field"><label for="nc-pass"><span class="si-oui">Mot de passe d'application</span><span class="si-non">Mot de passe Nextcloud</span></label><input type="password" id="nc-pass" placeholder="${r.nextcloud_mdp_enregistre ? '••••••• enregistré (laisser vide pour garder)' : ''}" autocomplete="new-password"></div>
        <div class="field"><label for="nc-dir">Dossier</label><input type="text" id="nc-dir" value="${esc(r.nextcloud_dossier)}"></div>
        <div class="field"><label for="nc-keep">Sauvegardes Nextcloud conservées</label><input type="number" inputmode="numeric" id="nc-keep" min="3" max="365" value="${r.nextcloud_conservation}"></div>
        <button class="btn primary wide">🔌 Enregistrer et tester</button>
      </form>`)}
    ${bloc('journal', '📜', 'Journal', `
      ${b.journal.length ? `<table class="journal"><tbody>${b.journal.slice(0, 10).map(ligneJournal).join('')}</tbody></table>
        ${b.journal.length > 10 ? `<details ${keep('journal-tout')}><summary class="small plus pli">Voir les ${b.journal.length - 10} autres</summary><table class="journal"><tbody>${b.journal.slice(10).map(ligneJournal).join('')}</tbody></table></details>` : ''}` : '<p class="muted small">Rien pour l\'instant.</p>'}
      ${b.base ? `<p class="small muted" data-info="base">Base : <b>${fmtTaille(b.base.taille_octets)}</b> · ${b.base.archives} sortie${b.base.archives > 1 ? 's' : ''} archivée${b.base.archives > 1 ? 's' : ''} (gardées pour toujours)<br>Entretien automatique chaque semaine, après la sauvegarde : ${b.base.entretien_le ? `dernier le ${fmtDateTime(b.base.entretien_le)}` : 'pas encore fait'}.</p>` : ''}`)}
    ${bloc('raz', '🧹', 'Remise à zéro', `
      <p class="small muted">Vide le congélateur, tout l'historique et la liste de courses (par exemple après des essais). Les réglages sont gardés. Une sauvegarde est faite juste avant.</p>
      <button class="btn danger wide" data-raz="1">Remettre l'appli à zéro…</button>`)}
    <div class="card desk-block" style="margin-top:14px"><h2>Exports</h2><div class="btn-row"><a class="btn" href="/api/export/stock.csv">Stock (CSV)</a><a class="btn" href="/api/export/archives.csv">Archives (CSV)</a></div></div>`;
}

let regTour = 0; // seule la dernière demande s'affiche, même si une plus ancienne répond après (Nextcloud lent)
async function viewReglages(auto = false) {
  const v = $('#view');
  const partie = partieReglages();
  const tour = auto ? regTour : ++regTour;
  const actuel = () => tour === regTour && ui.view === 'reglages';
  const version = `<p class="muted small" style="text-align:center">Congélo v${esc(S.version)}</p>`;
  const poser = (html) => ecrire(v, isDesk() ? `<div class="reg-pc">${sommaireHtml(partie)}<div class="reg-partie">${html}${version}</div></div>` : html, auto);
  const lireSauvegardes = () => api('GET', '/api/sauvegardes', undefined, { timeout: TIMEOUT_LONG_MS });

  if (!partie) { // sommaire : tout de suite, puis le voyant des sauvegardes vérifié en direct
    ecrire(v, `<div class="list-bottom reg-sommaire">${version}${sommaireHtml()}</div>`, auto);
    v.dataset.partie = '';
    setDock('', auto);
    try {
      const etat = etatSauvegardes(await lireSauvegardes());
      const bouton = actuel() && !partieReglages() && v.querySelector('[data-reglage="sauvegardes"]');
      if (bouton) { bouton.querySelector('.led').outerHTML = ledHtml(etat.led, 'Sauvegardes'); bouton.querySelector('.sub').textContent = etat.led === 'ok' ? etat.detail : etat.titre; }
    } catch { /* l'état connu reste affiché */ }
    return;
  }
  setDock('<button class="btn wide" data-reglage="">‹ Tous les réglages</button>', auto);
  if (v.dataset.partie !== partie || !v.querySelector('.card')) poser('<p class="empty muted">Chargement…</p>');
  let r;
  let b;
  try { [r, b] = await Promise.all([api('GET', '/api/reglages'), partie === 'sauvegardes' ? lireSauvegardes() : null]); } catch (e) { if (actuel() && !auto) poser(`<div class="empty">${esc(e.message)}</div>`); return; }
  if (auto) await listeCalme();
  if (!actuel()) return;
  const y = window.scrollY;
  const focus = v.contains(document.activeElement) ? document.activeElement.dataset.reg : null;
  // Connexion Nextcloud en cours de saisie : gardée telle quelle (on part souvent copier le mot de passe dans Nextcloud).
  const saisie = $('#nc')?.dataset.saisie ? [...$('#nc').querySelectorAll('input')].map((i) => [i.id, i.value]) : null;
  const neuf = poser(PARTIES[partie]({ r, b, keep: (k) => `data-keep="${k}" ${ui.ouverts.has(k) ? 'open' : ''}` }));
  v.dataset.partie = partie;
  if (!neuf) return; // rien de nouveau : l'écran et la saisie en cours restent tels quels
  if (saisie && $('#nc')) {
    $('#nc').hidden = false;
    $('#nc').dataset.saisie = '1';
    v.querySelector('[data-reg="nextcloud_actif"]').checked = true;
    for (const [id, valeur] of saisie) $(`#${id}`).value = valeur;
  }
  window.scrollTo(0, y); // la connexion Nextcloud en cours de saisie vient de se rouvrir : la page a retrouvé sa longueur
  if (focus) v.querySelector(`[data-reg="${focus}"]`)?.focus({ preventScroll: true });
}

/** Ouvre une partie des réglages, ou le sommaire. Le bouton « retour » du téléphone ramène au sommaire. */
function allerReglage(id) {
  quitterSaisie();
  if (!id && history.state?.reglage) { history.back(); return; }
  if (id && !isDesk() && !history.state?.reglage) history.pushState({ reglage: id }, '');
  ui.reg = id || null;
  window.scrollTo(0, 0);
  viewReglages();
}
window.addEventListener('popstate', () => {
  if (ui.view !== 'reglages' || !ui.reg || isDesk()) return;
  quitterSaisie();
  ui.reg = null;
  window.scrollTo(0, 0);
  viewReglages();
});
/** Safari ne quitte pas toujours le champ quand on touche un bouton : on le quitte nous-mêmes, le réglage s'enregistre. */
function quitterSaisie() {
  if ($('#view').contains(document.activeElement)) document.activeElement.blur();
  if ($('#nc')?.dataset.saisie) toast('Connexion Nextcloud non enregistrée : il fallait toucher « Enregistrer et tester ».', null, true);
}

// Chaque réglage s'enregistre dès qu'on le change, avec « Annuler » : plus de bouton « Enregistrer » à oublier (D-046).
const REG_SAUVEGARDE = ['sauvegarde_auto', 'sauvegarde_frequence', 'sauvegarde_jour', 'sauvegarde_heure', 'local_actif', 'local_conservation', 'nextcloud_actif'];
let regFile = Promise.resolve(); // l'un après l'autre : le dernier choix gagne toujours
function enregistrerReglage(champ) {
  const cle = champ.dataset.reg;
  const coche = champ.type === 'checkbox';
  const nombre = champ.type === 'number';
  const nom = champ.getAttribute('aria-label');
  const remettre = () => { if (coche) champ.checked = !champ.checked; else if (champ.tagName === 'SELECT') viewReglages(); else champ.value = champ.defaultValue; };
  if (cle === 'nextcloud_actif' && champ.checked && !ncComplet()) { // rien à enregistrer tant que la connexion n'est pas remplie
    $('#nc').hidden = false;
    $('#nc').dataset.saisie = '1';
    $('#nc-url').focus();
    return;
  }
  if (cle === 'nextcloud_actif' && !champ.checked) {
    delete $('#nc').dataset.saisie;
    if (!champ.defaultChecked) { $('#nc').hidden = true; return; } // activé puis désactivé sans avoir enregistré
  }
  if (nombre || champ.type === 'time') {
    if (champ.value === champ.defaultValue) return;
    const n = Number(champ.value);
    if (champ.value === '' || (nombre && !(Number.isInteger(n) && n >= Number(champ.min) && n <= Number(champ.max)))) {
      remettre();
      toast(nombre ? `${nom} : entre ${champ.min} et ${champ.max}. Rien n'a changé.` : 'Heure non valable. Rien n\'a changé.', null, true);
      return;
    }
  }
  const valeur = coche ? champ.checked : nombre || cle === 'sauvegarde_jour' ? Number(champ.value) : champ.value;
  const corps = cle.startsWith('duree:') ? { durees: { [cle.slice(6)]: valeur } } : REG_SAUVEGARDE.includes(cle) ? { sauvegarde: { [cle]: valeur } } : { [cle]: valeur };
  const texte = coche ? (valeur ? 'activée' : 'désactivée') : champ.tagName === 'SELECT' ? champ.selectedOptions[0].text : nombre ? `${valeur} ${champ.parentElement.innerText.trim()}`.trim() : valeur;
  regFile = regFile.then(async () => {
    try {
      const r = await api('PUT', '/api/reglages', corps);
      champ.defaultValue = champ.value;
      vibrate();
      S = await api('GET', '/api/state');
      renderCadre(); // sans redessiner la page : on est peut-être déjà en train de taper dans le champ suivant
      toast(`${nom.replace(/ en (mois|jours)$/, '')} : ${texte}${cle.startsWith('sauvegarde_') && r.prochaine ? ` · prochaine ${quandTexte(r.prochaine)}` : ''}`, { label: 'Annuler', fn: doUndo });
      if (ui.view !== 'reglages') render();
      else if (!nombre && champ.type !== 'time') viewReglages(); // interrupteur ou liste : d'autres lignes apparaissent ou disparaissent
    } catch (e) { remettre(); toast(e.message, null, true); }
  });
}
// Double authentification : ne change que l'aide affichée (Nextcloud reçoit un mot de passe dans les deux cas), choix propre à cet appareil.
const NC_DOUBLE_KEY = 'congelo.nc-double';
function ncDouble() { try { return localStorage.getItem(NC_DOUBLE_KEY) === 'non' ? 'non' : 'oui'; } catch { return 'oui'; } }
function choisirNcDouble(k) {
  try { localStorage.setItem(NC_DOUBLE_KEY, k); } catch { /* stockage indisponible */ }
  $('#nc').dataset.double = k;
  document.querySelectorAll('[data-nc-double]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ncDouble === k)));
}
const ncComplet = () => !!($('#nc-url').value && $('#nc-user').value && /enregistré/.test($('#nc-pass').placeholder));

async function enregistrerNextcloud(form) {
  const bouton = form.querySelector('button');
  bouton.disabled = true;
  const s = {
    nextcloud_actif: true, nextcloud_url: $('#nc-url').value, nextcloud_utilisateur: $('#nc-user').value,
    nextcloud_dossier: $('#nc-dir').value, nextcloud_conservation: Number($('#nc-keep').value),
  };
  if ($('#nc-pass').value) s.nextcloud_mdp = $('#nc-pass').value;
  try {
    const r = await api('PUT', '/api/reglages', { sauvegarde: s });
    delete form.dataset.saisie;
    S = await api('GET', '/api/state');
    renderCadre();
    if (r.mdp_efface) toast("Enregistré. Adresse ou utilisateur Nextcloud changé : ressaisissez le mot de passe.", null, true);
    else {
      toast('Enregistré. Test de la connexion…');
      const t = await api('POST', '/api/sauvegardes/tester-nextcloud', undefined, { timeout: TIMEOUT_LONG_MS });
      toast(`✔ ${t.message}`);
    }
  } catch (e) { toast(e.message, null, true); }
  bouton.disabled = false;
  if (ui.view === 'reglages') viewReglages(); // le voyant se met à jour
}
document.addEventListener('change', (e) => { if (e.target.dataset?.reg) enregistrerReglage(e.target); });
document.addEventListener('input', (e) => { const f = e.target.closest?.('#nc'); if (f) f.dataset.saisie = '1'; });
document.addEventListener('submit', (e) => { if (e.target.dataset.form === 'nextcloud') { e.preventDefault(); enregistrerNextcloud(e.target); } });

// ---------- Événements ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a');
  if (!t) return;
  const d = t.dataset;
  if (d.themeChoix) {
    window.congeloTheme?.set(d.themeChoix);
    document.querySelectorAll('[data-theme-choix]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoix === d.themeChoix)));
    if (isDesk()) viewReglages(); // le sommaire, à gauche, affiche le choix
    return;
  }
  if (d.ncDouble) { choisirNcDouble(d.ncDouble); return; }
  if (d.histtab) { ui.histTab = d.histtab; window.scrollTo(0, 0); viewHistorique(); return; }
  if (d.bilanmois) { ui.bilanMois = Number(d.bilanmois); viewBilan(); return; }
  if (d.reglage !== undefined) { allerReglage(d.reglage); return; }
  if (d.view) { quitterSaisie(); ui.reg = d.partie ?? null; ui.view = d.view; ui.search = ''; window.scrollTo(0, 0); render(); return; }
  if (d.tile) {
    if (isDesk()) { ui.tile = ui.tile === d.tile ? null : d.tile; viewStock(); } else openAlert(d.tile);
    return;
  }
  if (d.cat !== undefined && !t.closest('.sheet')) { ui.cat = d.cat ? Number(d.cat) : null; viewStock(); return; }
  if (d.lieu !== undefined && !t.closest('.sheet')) { ui.lieu = d.lieu ? Number(d.lieu) : null; viewStock(); return; }
  if (d.invlieu) { ui.invLieu = Number(d.invlieu); ui.invActif = null; viewInventaire(); return; }
  if (d.hcat !== undefined) { ui.histCat = d.hcat ? Number(d.hcat) : null; ui.histPage = 0; viewHistorique(); return; }
  if (d.hmotif !== undefined) { ui.histMotif = d.hmotif || null; ui.histPage = 0; viewHistorique(); return; }
  if (d.histpage !== undefined) { ui.histPage = Number(d.histpage); window.scrollTo(0, 0); viewHistorique(); return; }
  if (d.invcat) { ui.invCat = Number(d.invcat); ui.invActif = null; viewInventaire(); return; }
  if (d.sort) { ui.sort = { col: d.sort, dir: ui.sort.col === d.sort ? -ui.sort.dir : 1 }; viewStock(); return; }
  if ((d.item || d.out) && t.closest('.row')?.dataset.justSwiped) { delete t.closest('.row').dataset.justSwiped; return; }
  if (d.item && !t.closest('.sheet')) {
    openItem(Number(d.item));
    return;
  }
  if (d.course) { const c = listeCourses().find((x) => x.id === Number(d.course)); if (c) { ui.courseQte = null; cocherCourse(c.id, c.etat !== 'caddie'); } return; }
  if (d.oublierDuree) {
    act('PUT', '/api/durees', { produit: d.oublierDuree, categorie_id: Number(d.cat), duree_mois: null }, `${d.oublierDuree} : durée conseillée`)
      .then(() => render()).catch(() => {});
    return;
  }
  if (d.garder) {
    // « Garder » : on l'achète quand même, l'avertissement « déjà au congélateur » disparaît pour cet article.
    const c = listeCourses().find((x) => x.id === Number(d.garder));
    act('PATCH', `/api/courses/${d.garder}`, { garder: true }, `On l'achète quand même : ${c?.produit ?? ''}`).catch(() => {});
    return;
  }
  if (d.classer) { openClasser(Number(d.classer)); return; }
  if (d.cq) { ui.courseQte = ui.courseQte === Number(d.cq) ? null : Number(d.cq); viewCourses(); $('.rub-ligne')?.scrollIntoView({ block: 'nearest' }); return; }
  if (d.cajout) { act('PATCH', `/api/courses/${d.id}`, { ajout: Number(d.cajout) }).catch(() => {}); return; } // sans message : le nombre change sous le doigt
  if (d.cretirer) { retirerCourse(Number(d.cretirer)); return; }
  if (d.sugg !== undefined) {
    const x = suggestionsVisibles()[Number(d.sugg)];
    if (x) ajouterAuxCourses({ produit: x.produit, categorie_id: x.categorie_id, origine: 'suggestion' }).catch(() => {});
    return;
  }
  if (d.out) { const i = S.stock.find((x) => x.id === Number(d.out)); act('POST', `/api/items/${d.out}/sortie`, {}, `Sorti : 1 × ${i.produit}`).catch(() => {}); return; }
  if (d.inv) { invVerifier(Number(d.id), d.inv); return; }
  if (d.restore) {
    act('POST', `/api/archives/${d.restore}/restaurer`, {}, 'Remis au congélateur avec sa date d\'origine').then(() => viewHistorique()).catch(() => {});
    return;
  }
  if (d.motif) {
    changerMotif(d.id, d.motif, d.nom);
    return;
  }
  if (d.hsuppr) {
    act('POST', `/api/archives/${d.hsuppr}/supprimer`, {}, `Supprimé de l'historique : ${d.nom}`).then(() => viewHistorique()).catch(() => {});
    return;
  }
  if (d.lieuvider) { openVider(Number(d.lieuvider)); return; }
  if (d.lieuretirer) {
    const nom = lieuNom(Number(d.lieuretirer));
    act('POST', `/api/congelateurs/${d.lieuretirer}/retirer`, {}, `Congélateur retiré : ${nom}`).catch(() => {});
    return;
  }
  if (d.raz) {
    const ok = await confirmDialog("Remettre l'appli à zéro ? Le congélateur, tout l'historique et la liste de courses (avec les articles retenus) seront vidés pour tout le foyer. Les réglages sont gardés. Une sauvegarde est faite juste avant : vous pourrez revenir en arrière en la restaurant.", 'Tout effacer');
    if (!ok) return;
    try {
      const r = await api('POST', '/api/raz', { confirmation: 'RAZ' }, { timeout: TIMEOUT_LONG_MS });
      ui.view = 'stock'; await refresh(); toast(r.message);
    } catch (err) { toast(err.message, null, true); }
    return;
  }
  if (d.restoreBackup) {
    const ok = await confirmDialog(`Restaurer la sauvegarde du ${d.quand || d.restoreBackup} ? Toute la base sera remplacée. L'état actuel sera d'abord sauvegardé, vous pourrez donc revenir en arrière.`, 'Restaurer');
    if (!ok) return;
    try { const r = await api('POST', '/api/sauvegardes/restaurer', { source: d.source, fichier: d.restoreBackup }, { timeout: TIMEOUT_LONG_MS }); await refresh(); toast(r.message); } catch (err) { toast(err.message, null, true); }
    return;
  }
  switch (d.action) {
    case 'add': if (ui.view === 'courses') openCourseAdd(); else openAdd(); break;
    case 'courses-fin': openCoursesFin(); break;
    case 'courses-print': printCourses(); break;
    case 'undo': doUndo(); break;
    case 'redo': doRedo(); break;
    case 'retry': refresh(); break;
    case 'inv-start':
      await act('POST', '/api/inventaire/demarrer', {}, 'Vérification commencée', { undo: false }).catch(() => {});
      ui.view = 'inventaire'; ui.invCat = S.categories[0].id; ui.invActif = null; render(); break;
    case 'inv-catok': ui.invActif = null; act('POST', '/api/inventaire/categorie-ok', { categorie_id: ui.invCat || S.categories[0].id, congelateur_id: plusieursLieux() ? ui.invLieu : undefined }, 'Catégorie vérifiée').catch(() => {}); break;
    case 'inv-oublie': openAdd({ inventaire: true, etat: { lieu: ui.invLieu ?? undefined, cat: ui.invCat ?? undefined } }); break;
    case 'inv-finish': invFinish(); break;
    case 'print': printSheet(); break;
    case 'nc-securite': {
      const u = adresseNextcloud($('#nc-url').value);
      if (!/^https?:\/\/[^\s]+$/.test(u)) { toast("Remplissez d'abord l'adresse de Nextcloud.", null, true); $('#nc-url').focus(); break; }
      window.open(`${u}/index.php/settings/user/security`, '_blank', 'noopener');
      break;
    }
    case 'backup-now':
      t.disabled = true;
      try { const r = await api('POST', '/api/sauvegardes/maintenant', undefined, { timeout: TIMEOUT_LONG_MS }); await refresh(); toast(`Sauvegarde : local ${r.local ?? '—'}${r.nextcloud ? ` · Nextcloud ${r.nextcloud}` : ''}`, null, r.local !== 'ok' && r.local !== null); } catch (err) { toast(err.message, null, true); }
      if (ui.view === 'reglages') viewReglages();
      break;
    case 'copie': // le navigateur télécharge le fichier ; le journal se met à jour juste après
      setTimeout(() => { if (ui.view === 'reglages') viewReglages(); }, 2500);
      break;
    default:
  }
});

// Courses sur PC : ajout au clavier, coche et quantité dans le tableau.
// Article connu : sa rubrique se choisit toute seule, sauf si on l'a choisie à la main.
document.addEventListener('input', (e) => {
  const f = e.target.closest?.('[data-form="course-pc"]');
  if (!f) return;
  if (e.target.name === 'cat') { f.dataset.choisie = '1'; return; }
  if (f.dataset.choisie) return;
  f.cat.value = rubriqueDevinee(f.nom.value) ?? '';
});
document.addEventListener('submit', async (e) => {
  if (e.target.dataset.form !== 'course-pc') return;
  e.preventDefault();
  const f = e.target;
  const nom = f.nom.value.trim();
  if (!nom) return;
  try {
    await ajouterAuxCourses({ produit: nom.charAt(0).toUpperCase() + nom.slice(1), rayon: f.cat.value || null });
    $('[data-form="course-pc"] input[name="nom"]')?.focus();
  } catch { /* message déjà affiché */ }
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset ?? {};
  if (d.coche) cocherCourse(Number(d.coche), e.target.checked);
  if (d.crayon) { const c = listeCourses().find((x) => x.id === Number(d.crayon)); if (c) classerCourse(c.id, c.produit, e.target.value).catch(() => refresh()); }
  if (d.motifPc) changerMotif(d.motifPc, e.target.value, d.nom);
  if (d.cqte) act('PATCH', `/api/courses/${d.cqte}`, { quantite: Number(e.target.value) }, 'Quantité modifiée').catch(() => refresh());
});

// Réglages → Mes congélateurs : nouveau congélateur, et renommer (à la sortie du champ).
document.addEventListener('submit', (e) => {
  if (e.target.dataset.form !== 'lieu-nouveau') return;
  e.preventDefault();
  const nom = e.target.nom.value.trim();
  if (nom) act('POST', '/api/congelateurs', { nom }, `Congélateur ajouté : ${nom}`).catch(() => {});
});
document.addEventListener('change', (e) => {
  const id = e.target.dataset?.lieunom;
  if (!id) return;
  const nom = e.target.value.trim();
  if (!nom || nom === lieuNom(Number(id))) { e.target.value = lieuNom(Number(id)); return; }
  act('PATCH', `/api/congelateurs/${id}`, { nom }, `Renommé : ${nom}`).catch(() => { e.target.value = lieuNom(Number(id)); });
});

// Modification directe dans le tableau (PC).
document.addEventListener('change', (e) => {
  const inp = e.target.closest('[data-edit]');
  if (!inp) return;
  const id = Number(inp.closest('tr').dataset.row);
  const field = inp.dataset.edit;
  const value = field === 'quantite' || field === 'congelateur_id' ? Number(inp.value) : field === 'poids_g' ? (inp.value === '' ? null : Number(inp.value)) : inp.value;
  const vue = field === 'quantite' ? { quantite_vue: Number(inp.defaultValue) } : {}; // quantité affichée avant la modification
  act('PATCH', `/api/items/${id}`, { [field]: value, ...vue }, 'Modifié').catch(() => refresh());
});

// Raccourcis clavier PC.
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
  if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); doRedo(); }
  if (e.key === 'Escape') closeSheet();
});

// Rafraîchissement : retour sur l'appli, et toutes les 30 s.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !occupe()) refresh({ auto: true }); });
// Mémorise les sections ouvertes (l'événement toggle ne remonte pas : capture).
document.addEventListener('toggle', (e) => {
  const k = e.target.dataset?.keep;
  if (k) (e.target.open ? ui.ouverts.add(k) : ui.ouverts.delete(k));
}, true);
// Rafraîchissement auto : pas dans Réglages, pour ne pas effacer une saisie en cours.
// Pendant les courses, la liste se synchronise toutes les 5 s (deux personnes dans le magasin) ; sinon toutes les 30 s.
setInterval(() => { if (!document.hidden && ui.view === 'courses') syncCourses(); }, 5000);
window.addEventListener('online', () => { if (coursesEnAttente().length) envoyerAttente(); });
setInterval(() => { if (!document.hidden && ui.view !== 'reglages' && ui.view !== 'courses' && !occupe()) refresh({ auto: true }); }, 30000);
PC.addEventListener('change', () => render());
// Téléphone ou tablette qu'on tourne : la zone pouce change de hauteur, la liste lui laisse la bonne place.
new ResizeObserver(mesurerDock).observe($('#dock'));

// Importer une copie venue d'un ordinateur : vérifiée par le serveur, puis ajoutée à la liste « Restaurer ».
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'import-fichier' || !e.target.files?.length) return;
  const f = e.target.files[0];
  toast(`Vérification de ${f.name}…`);
  try {
    const res = await fetch('/api/sauvegardes/importer', {
      method: 'POST', body: f, signal: AbortSignal.timeout(TIMEOUT_LONG_MS),
      headers: { 'Content-Type': 'application/octet-stream', 'X-Nom-Fichier': encodeURIComponent(f.name), 'X-Device-Id': DEVICE },
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(r.error || `Import refusé (${res.status}).`);
    toast(`✔ Copie importée : ${r.produits_au_congelateur} produits, ${r.archives} archives. Elle est dans « Restaurer » → « Copies importées ».`);
  } catch (err) {
    toast(err.name === 'TimeoutError' ? 'Import trop long : réessayez sur le Wi-Fi de la maison.' : err.message, null, true);
  }
  e.target.value = '';
  if (ui.view === 'reglages') viewReglages();
});

refresh();
