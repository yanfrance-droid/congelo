// Congélo — interface (smartphone d'abord, PC ensuite). Aucune dépendance.
import { texteRestant, todayParis, addMonths, portions, STATUTS, dureeTexte, poidsTexte, portionsPoids, POIDS_RAPIDES, dureeConservation, DUREES_PRODUITS, SOURCES_DUREES, RAYONS_COURSES, normaliserNom, DUREES_CHOIX } from './logic.js';

// ---------- Utilitaires ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isDesk = () => matchMedia('(min-width: 1024px)').matches;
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
  lieu: null, // filtre du stock par congélateur (null = tous)
  invLieu: null, // congélateur en cours de vérification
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

async function refresh() {
  try {
    S = await api('GET', '/api/state');
    render();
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
    const actions = undo ? [{ label: 'Annuler', fn: doUndo }] : [];
    // Dernier paquet sorti (pas jeté) : une touche pour l'ajouter à la liste de courses (D-032).
    if (item && r?.reste === 0 && !r.sur_liste && body?.motif !== 'jeté') {
      actions.unshift({ label: '🛒 Courses', fn: () => ajouterAuxCourses({ produit: item.produit, categorie_id: item.categorie_id, origine: 'dernier' }) });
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
    toast(`Annulé : ${r.libelle}`, { label: 'Rétablir', fn: doRedo });
  } catch (e) { toast(e.message, null, true); } finally { undoOccupe = false; }
}
async function doRedo() {
  if (!undoPermis('redo')) return;
  undoOccupe = true;
  try {
    const r = await api('POST', '/api/redo');
    await refresh();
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

// ---------- Zone pouce (smartphone) ----------
let bannersHtml = ''; // bandeaux du moment : en haut sur PC, dans la zone pouce sur smartphone
function setDock(html) {
  const d = $('#dock');
  d.innerHTML = isDesk() ? '' : bannersHtml + html;
  document.documentElement.style.setProperty('--dock-h', `${d.innerHTML ? d.offsetHeight : 0}px`);
}
// Le bouton dit ce qu'il va défaire (« ↶ Ajout Poulet ») : on ne défait jamais à l'aveugle (D-037).
const undoChip = () => (S.undo.canUndo ? `<button class="undo-chip" data-action="undo" aria-label="Annuler : ${esc(S.undo.undoLabel || '')}"><span aria-hidden="true">↶</span><span class="undo-txt">${esc(S.undo.undoLabel || '')}</span></button>` : '');

// ---------- Rendu général ----------
function catById(id) { return S.categories.find((c) => c.id === id); }

/** Durée retenue pour ce produit : choisie par le foyer (D-038), du produit (D-029), sinon de la catégorie. */
function dureeDe(produit, categorieId, { sansChoix = false } = {}) {
  return dureeConservation(produit, categorieId, catById(categorieId).duree_mois, sansChoix ? null : S.durees_perso);
}
const moisTexte = (m) => (m === 12 ? '1 an' : `${m} mois`);
/** « Se garde 3 mois » + d'où vient la durée. `choix` : durée choisie dans le panneau, pas encore enregistrée. */
function gardeTexte(produit, categorieId, choix = null) {
  const c = catById(categorieId);
  const d = choix ? { mois: choix, source: 'perso' } : dureeDe(produit, categorieId);
  const mois = moisTexte(d.mois);
  if (d.source === 'perso') return `Se garde ${mois} au congélateur <span class="muted">· votre choix</span>`;
  return d.source
    ? `Se garde ${mois} au congélateur <span class="muted">· conseil ${esc(SOURCES_DUREES[d.source].nom.split(' (')[0])}</span>`
    : `Se garde ${mois} au congélateur <span class="muted">· durée des ${esc(c.nom.toLowerCase())}</span>`;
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

function render() {
  if (!S) return;
  const title = VIEWS.find((v) => v.id === ui.view).label;
  $('#view-title').textContent = ui.view === 'stock' ? 'Mon congélateur' : title;
  document.title = `Congélo — ${title}`;

  const nbCourses = S.courses?.liste.filter((c) => c.etat === 'a_acheter').length ?? 0;
  const badge = (v) => (v.id === 'courses' && nbCourses ? `<span class="badge" aria-label="${nbCourses} à acheter">${nbCourses}</span>` : '');
  $('.side-nav').innerHTML = VIEWS.map((v) => `<button data-view="${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}><span aria-hidden="true">${v.ico}</span>${v.label}${badge(v)}</button>`).join('');
  const mob = VIEWS.filter((v) => !v.pcSeulement).map((v) => `<button data-view="${v.id}" ${ui.view === v.id ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true">${v.ico}${badge(v)}</span>${v.label}</button>`);
  mob.splice(2, 0, '<span class="spacer"></span>');
  const fab = $('.fab');
  if (fab) fab.setAttribute('aria-label', ui.view === 'courses' ? 'Ajouter aux courses' : 'Ajouter un produit');
  $('.bottom-nav').innerHTML = mob.join('');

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

  renderBanners();
  setDock('');
  ({ stock: viewStock, courses: viewCourses, historique: viewHistorique, inventaire: viewInventaire, reglages: viewReglages })[ui.view]();
}

function renderBanners() {
  const b = [];
  if (S.sauvegarde.alerte) b.push(`<div class="banner err"><span>⚠️ ${esc(S.sauvegarde.message)}</span><button data-view="reglages">Voir</button></div>`);
  if (S.inventaire.enCours && ui.view !== 'inventaire') {
    const p = S.inventaire.progression;
    b.push(`<div class="banner info"><span>📋 Vérification en cours : ${p.faits} / ${p.total}</span><button data-view="inventaire">Reprendre</button></div>`);
  } else if (S.inventaire.rappel && ui.view === 'stock') {
    b.push(`<div class="banner info"><span>📋 Le congélateur n'a pas été vérifié depuis un moment</span><button data-view="inventaire">Vérifier</button></div>`);
  }
  bannersHtml = b.join('');
  $('#banners').innerHTML = isDesk() ? bannersHtml : '';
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
    <div class="tile total"><span class="l">Au congélateur</span><span class="n">${S.stock.length}</span><span class="d">produits · ${portions(total)}</span>${lieux ? `<span class="lieux-total">${lieux}</span>` : ''}</div>
  </div>`;
}

function catChips(current, attr) {
  return `<div class="chips" role="group" aria-label="Catégories">
    <button class="chip" data-${attr}="" aria-pressed="${!current}">Tout</button>
    ${S.categories.map((c) => `<button class="chip" data-${attr}="${c.id}" aria-pressed="${current === c.id}">${c.icone} ${esc(c.nom)}</button>`).join('')}
  </div>`;
}

// Une ligne du stock (smartphone) : nom, portions, délai en mots simples, et un bouton « Sortir 1 » visible.
// Glisser la ligne vers la gauche fait la même chose que le bouton.
function rowHtml(i) {
  const c = catById(i.categorie_id);
  return `<li class="row-wrap"><div class="swipe-hint">Sortir 1 →</div>
    <div class="row stock-row st-${i.statut}" data-swipe="${i.id}">
      <button class="row-main" data-item="${i.id}" aria-label="${esc(i.produit)}, ${portionsPoids(i.quantite, i.poids_g)}, ${texteRestant(i.jours_restants)}${plusieursLieux() ? `, ${esc(lieuNom(i.congelateur_id))}` : ''} : ouvrir la fiche">
        <span class="cat" aria-hidden="true">${c.icone}</span>
        <span class="main"><span class="name">${esc(i.produit)}${i.prolongation_mois ? ' <span title="déjà gardé plus longtemps">⏳</span>' : ''}</span>
          <span class="when ${i.statut}">${texteRestant(i.jours_restants)}</span>
          <span class="meta">${portionsPoids(i.quantite, i.poids_g)}${plusieursLieux() ? ` · 📍 ${esc(lieuNom(i.congelateur_id))}` : ''}</span></span>
      </button>
      <button class="row-out" data-out="${i.id}" aria-label="Sortir 1 portion : ${esc(i.produit)}">Sortir 1</button>
    </div></li>`;
}

const SOUS_TITRES = {
  depasse: () => 'date dépassée',
  bientot: () => `moins de ${S.reglages.seuil_alerte_jours} jours`,
  ok: () => 'rien ne presse',
};

/** Phrase de résumé en haut de l'accueil (lecture seule). */
function resumeHtml() {
  const t = S.tuiles;
  const total = S.stock.reduce((n, i) => n + i.quantite, 0);
  const prod = (n) => `${n} produit${n > 1 ? 's' : ''}`;
  const parLieu = plusieursLieux()
    ? `<br>${S.congelateurs.map((f) => `📍 ${esc(f.nom)} ${f.produits}`).join(' · ')}` : '';
  const cpt = (k) => `<div class="cpt ${k} ${t[k] ? '' : 'zero'}"><b>${t[k]}</b><span>${STATUTS[k]}</span></div>`;
  return `<div class="resume"><div class="compteurs">${cpt('depasse')}${cpt('bientot')}${cpt('ok')}</div>
    <p class="muted small">${prod(S.stock.length)} · ${portions(total)} au congélateur${parLieu}</p></div>`;
}

function viewStock() {
  const items = filteredStock();
  const v = $('#view');
  if (isDesk()) return viewStockDesk(items);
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
  v.innerHTML = `<div class="list-bottom">${S.stock.length ? resumeHtml() : ''}${list}</div>`;
  setDock((plusieursLieux() ? lieuChips(ui.lieu, 'lieu') : '') + catChips(ui.cat, 'cat')
    .replace('<button class="chip"', `${undoChip()}<button class="chip verif-chip" data-view="inventaire" aria-label="Vérifier le congélateur">📋 Vérifier</button><button class="chip"`));
  bindSwipes(v);
}

function viewStockDesk(items) {
  const { col, dir } = ui.sort;
  const sorted = [...items].sort((a, b) => {
    const cle = (x) => (col === 'categorie' ? catById(x.categorie_id).nom : col === 'lieu' ? lieuNom(x.congelateur_id) : (x[col] ?? 0));
    const va = cle(a);
    const vb = cle(b);
    return (typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr')) * dir;
  });
  const th = (c, l) => `<th><button data-sort="${c}">${l}${col === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  $('#view').innerHTML = tilesHtml() + `
    <div class="toolbar-row">
      <input type="text" id="search" placeholder="Rechercher un produit…" value="${esc(ui.search)}" aria-label="Rechercher">
      ${catChips(ui.cat, 'cat').replace('class="chips"', 'class="chips" style="padding:0"')}
      ${plusieursLieux() ? lieuChips(ui.lieu, 'lieu').replace('class="chips lieux"', 'class="chips lieux" style="padding:0"') : ''}
      <span style="flex:1"></span>
      <a class="btn" href="/api/export/stock.csv">Export CSV</a>
    </div>
    ${sorted.length ? `<table class="data"><thead><tr>${plusieursLieux() ? th('lieu', 'Congélateur') : ''}${th('categorie', 'Catégorie')}${th('produit', 'Produit')}${th('poids_g', 'Poids (g)')}${th('quantite', 'Qté')}${th('congele_le', 'Congelé le')}${th('date_limite', 'À consommer avant')}<th>État</th><th></th></tr></thead><tbody>
    ${sorted.map((i) => {
      const c = catById(i.categorie_id);
      return `<tr data-row="${i.id}" class="st-${i.statut}">
        ${plusieursLieux() ? `<td><select data-edit="congelateur_id" aria-label="Congélateur">${S.congelateurs.map((f) => `<option value="${f.id}" ${f.id === i.congelateur_id ? 'selected' : ''}>${esc(f.nom)}</option>`).join('')}</select></td>` : ''}
        <td class="nowrap">${c.icone} ${esc(c.nom)}</td>
        <td><input type="text" value="${esc(i.produit)}" data-edit="produit" aria-label="Produit" style="width:100%"></td>
        <td><input type="number" min="1" max="20000" value="${i.poids_g ?? ''}" data-edit="poids_g" aria-label="Poids du paquet en grammes" placeholder="—" style="width:90px"></td>
        <td><input type="number" min="1" max="99" value="${i.quantite}" data-edit="quantite" aria-label="Quantité" style="width:70px"></td>
        <td><input type="date" value="${i.congele_le}" max="${S.today}" data-edit="congele_le" aria-label="Congelé le"></td>
        <td>${fmtDate(i.date_limite)}${i.prolongation_mois ? ` <span class="muted small">(+${i.prolongation_mois} mois)</span>` : ''}</td>
        <td><span class="rest ${i.statut}">${texteRestant(i.jours_restants)}</span></td>
        <td class="actions">
          <button class="btn good" data-out="${i.id}" title="Sortir 1">Sortir 1</button>
          <button class="btn" data-item="${i.id}" title="Ouvrir la fiche : sortir une partie, déplacer, jeter…">Fiche</button>
        </td></tr>`;
    }).join('')}</tbody></table>` : `<div class="empty"><p>${S.stock.length ? 'Aucun produit pour ce filtre.' : 'Le congélateur est vide. Cliquez sur « Ajouter ».'}</p></div>`}`;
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
// Rubriques : les 6 catégories du congélateur, puis Autres, Animaux, Boissons (hors congélateur, D-035).
const rubriqueId = (c) => c.categorie_id ?? (c.rayon || 'autres');
const rubrique = (id) => (typeof id === 'number' ? catById(id) : RAYONS_COURSES.find((r) => r.id === id) ?? RAYONS_COURSES[0]);
const rubriques = () => [...S.categories, ...RAYONS_COURSES];
const lireRubrique = (v) => (/^\d+$/.test(String(v)) ? Number(v) : String(v));
const versCourse = (rub) => (typeof rub === 'number' ? { categorie_id: rub } : { categorie_id: null, rayon: rub });
/** « 🧊 2 au congélateur · Garage » : avertissement « déjà au congélateur » (D-036). */
function texteAuCongelateur(a) {
  if (!a) return '';
  return `🧊 ${a.portions} au congélateur${plusieursLieux() && a.lieux?.length ? ` · ${a.lieux.map(esc).join(', ')}` : ''}`;
}
/** Portions de ce produit au congélateur (pour la grille d'ajout), d'après le stock affiché. */
function portionsAuCongelateur(produit) {
  const n = normaliserNom(produit);
  return (S.stock ?? []).filter((i) => normaliserNom(i.produit) === n).reduce((t, i) => t + i.quantite, 0);
}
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
    } else toast(`🛒 Ajouté aux courses : ${produit}`, { label: 'Annuler', fn: doUndo });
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
  let r;
  try { r = await api('GET', '/api/courses'); } catch { return; }
  const sig = JSON.stringify([r.liste, r.suggestions]);
  S.courses = { liste: r.liste, suggestions: r.suggestions, caddie: r.caddie };
  S.base_id = r.base_id;
  S.undo = r.undo;
  // Rien de nouveau depuis le dernier affichage : on ne touche pas à l'écran.
  // (dernierCourses n'avance qu'à l'affichage : un changement reçu pendant une saisie s'affiche ensuite.)
  if (!force && sig === dernierCourses) return;
  // Champ d'ajout PC vide et sélectionné : on peut redessiner, puis on lui rend la main.
  const champPc = document.activeElement?.matches('[data-form="course-pc"] input[name="nom"]') && !document.activeElement.value;
  const occupe = $('#sheet-root .sheet') || swipeEnCours || (document.activeElement?.matches('input, select, textarea') && !champPc);
  if (ui.view === 'courses' && !occupe) {
    render();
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
        <span class="main"><span class="name">${esc(c.produit)}${c.quantite > 1 ? ` <b class="qte">× ${c.quantite}</b>` : ''}</span>
          ${meta ? `<span class="meta">${meta}</span>` : ''}</span>
      </button>
      ${auCong ? `<button class="btn garder" data-garder="${c.id}" aria-label="Acheter quand même : ${esc(c.produit)}">Garder</button>` : ''}
    </div></li>`;
}

function viewCourses() {
  const v = $('#view');
  const liste = listeCourses();
  const aAcheter = liste.filter((c) => c.etat === 'a_acheter');
  const caddie = liste.filter((c) => c.etat === 'caddie');
  const attente = coursesEnAttente().length;
  dernierCourses = JSON.stringify([S.courses?.liste, S.courses?.suggestions]);
  if (isDesk()) return viewCoursesDesk(v, aAcheter, caddie, attente);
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
          return `<li class="section-title"><span>${k.icone} <b>${esc(k.nom)}</b></span></li>${aAcheter.filter((c) => rubriqueId(c) === g).map((c) => courseRowHtml(c)).join('')}`;
        }).join('')}
        ${caddie.length ? `<li class="section-title caddie-titre"><span>🛒 <b>Dans le caddie</b> <span class="muted">· ${caddie.length}</span></span></li>${caddie.map((c) => courseRowHtml(c, { avecCat: true })).join('')}` : ''}
      </ul>`;
  }
  v.innerHTML = `<div class="list-bottom">${html}</div>`;
  const suggHtml = sugg.length ? `<div class="chips sugg" role="group" aria-label="Suggestions">${sugg.map((x, k) => `<button class="chip sugg-chip" data-sugg="${k}" title="${x.raison === 'fini' ? 'Plus au congélateur' : "Plus qu'un paquet"}">＋ ${esc(x.produit)} <span class="muted">· ${x.raison === 'fini' ? 'fini' : 'presque'}</span></button>`).join('')}</div>` : '';
  setDock(`${suggHtml}<div class="courses-dock">${undoChip()}<button class="btn primary wide" data-action="courses-fin" ${caddie.length ? '' : 'disabled'}>${caddie.length ? `✓ Terminer les courses (${caddie.length})` : 'Cochez ce qui est dans le caddie'}</button></div>`);
  bindSwipes(v, retirerCourse);
}

/** PC : liste à cocher, quantités modifiables, ajout au clavier, suggestions, impression. */
function viewCoursesDesk(v, aAcheter, caddie, attente) {
  const sugg = suggestionsVisibles();
  const ligne = (c) => {
    const k = catCourse(c);
    return `<tr class="${c.etat === 'caddie' ? 'dans' : ''}">
      <td><input type="checkbox" data-coche="${c.id}" ${c.etat === 'caddie' ? 'checked' : ''} aria-label="${esc(c.produit)} dans le caddie"></td>
      <td class="nom">${esc(c.produit)}${c.etat === 'a_acheter' && c.au_congelateur ? ` <span class="small au-cong">${texteAuCongelateur(c.au_congelateur)}</span> <button class="btn garder" data-garder="${c.id}" aria-label="Acheter quand même : ${esc(c.produit)}">Garder</button>` : ''}</td>
      <td><input type="number" min="1" max="99" value="${c.quantite}" data-cqte="${c.id}" aria-label="Quantité de ${esc(c.produit)}" style="width:70px"></td>
      <td class="muted">${k.icone} ${esc(k.nom)}</td>
      <td><button class="btn" data-cretirer="${c.id}" aria-label="Retirer ${esc(c.produit)}">Retirer</button></td></tr>`;
  };
  v.innerHTML = `<div class="courses-desk">
    <div class="card">
      <form class="other-form" data-form="course-pc">
        <input type="text" name="nom" maxlength="60" placeholder="Ajouter un article… (Entrée)" aria-label="Article à ajouter" autocomplete="off">
        <select name="cat" aria-label="Rubrique">${rubriques().map((c) => `<option value="${c.id}" ${c.id === 'autres' ? 'selected' : ''}>${c.icone} ${esc(c.nom)}</option>`).join('')}</select>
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
    </div></div>`;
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

/** Ajout aux courses : une touche sur un produit l'ajoute aussitôt (retoucher = un de plus). */
function openCourseAdd() {
  let cat = ui.courseCat ?? 'autres';
  const surListe = () => new Map(listeCourses().filter((c) => c.etat === 'a_acheter').map((c) => [c.produit.toLowerCase(), c.quantite]));
  const produits = () => (typeof cat === 'number' ? (S.habituels[cat] || []) : rubrique(cat).produits);
  const html = () => {
    const l = surListe();
    const k = rubrique(cat);
    return `<h2>Ajouter aux courses</h2>
    <p class="add-step">Une touche ajoute l'article · retoucher en ajoute un de plus</p>
    <div class="cat-tabs courses-tabs">${rubriques().map((c) => `<button class="cat-tab" data-c="${c.id}" aria-pressed="${String(c.id) === String(cat)}"><span class="e">${c.icone}</span>${esc(c.nom)}</button>`).join('')}</div>
    <div class="prod-grid">${produits().map((p) => {
      const n = l.get(p.toLowerCase());
      const stock = portionsAuCongelateur(p);
      return `<button class="prod ${n ? 'sur-liste' : ''}" data-p="${esc(p)}" aria-pressed="${!!n}" ${stock ? `title="Déjà ${stock} au congélateur"` : ''}>${esc(p)}${n ? `<span class="count">✓${n > 1 ? ` ×${n}` : ''}</span>` : ''}${stock && !n ? `<span class="count stock">🧊${stock}</span>` : ''}</button>`;
    }).join('')}</div>
    <form class="other-form" data-a="other"><input type="text" name="nom" placeholder="Autre article (${esc(k.nom.toLowerCase())})…" maxlength="60" autocomplete="off" aria-label="Autre article"><button class="btn" type="submit">Ajouter</button></form>
    <div class="btn-row" style="margin-top:12px"><button class="btn primary wide" data-a="close">Terminé</button></div>`;
  };
  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  const ajoute = async (produit) => {
    const p = produit.charAt(0).toUpperCase() + produit.slice(1);
    try {
      await ajouterAuxCourses({ produit: p, ...versCourse(cat) });
      if ($('#sheet-root .sheet')) redraw();
    } catch { /* message déjà affiché */ }
  };
  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) { cat = lireRubrique(t.dataset.c); ui.courseCat = cat; redraw(); return; }
    if (t.dataset.p) { ajoute(t.dataset.p); return; }
    if (t.dataset.a === 'close') closeSheet();
  });
  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = e.target.nom.value.trim();
    if (nom) { ajoute(nom); e.target.nom.value = ''; }
  });
}

/** Fin des courses : ce qui peut aller au congélateur est proposé, rien n'est coché : l'utilisateur choisit ce qu'il range. */
function openCoursesFin() {
  const caddie = listeCourses().filter((c) => c.etat === 'caddie');
  if (!caddie.length) return;
  const congelables = caddie.filter((c) => c.categorie_id);
  const choisis = new Set(); // rien par défaut : on ne range que ce qu'on a choisi (évite les erreurs de stock)
  let lieu = lieuParDefaut();
  const html = () => `<h2>Fin des courses 🎉</h2>
    <p class="small muted" style="margin-top:0">${caddie.length} article${caddie.length > 1 ? 's' : ''} dans le caddie.${congelables.length ? ' Touchez ce que vous rangez au congélateur : congelé aujourd\'hui, rien à saisir.' : ''}</p>
    ${congelables.length ? `<p class="add-step">À ranger au congélateur ? <span class="muted">(touchez pour choisir)</span></p>
      <ul class="fin-liste">${congelables.map((c) => `<li><button class="fin-item" data-fin="${c.id}" aria-pressed="${choisis.has(c.id)}">
        <span class="check" aria-hidden="true">${choisis.has(c.id) ? '✓' : ''}</span>${catById(c.categorie_id).icone} ${esc(c.produit)}${c.quantite > 1 ? ` <b>× ${c.quantite}</b>` : ''}</button></li>`).join('')}</ul>
      ${plusieursLieux() && choisis.size ? `<p class="add-step">Dans quel congélateur ?</p>${lieuChips(lieu, 'finlieu', { tous: false, label: 'Dans quel congélateur' })}` : ''}` : ''}
    <button class="btn primary wide" data-a="fin">${choisis.size ? `✓ Terminer et ranger ${choisis.size} produit${choisis.size > 1 ? 's' : ''}` : '✓ Terminer les courses'}</button>
    <div class="btn-row" style="margin-top:8px"><button class="btn wide" data-a="close">Pas encore</button></div>`;
  const sheet = openSheet(html());
  const redraw = () => { sheet.innerHTML = '<div class="grab"></div>' + html(); };
  sheet.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.fin) { const id = Number(t.dataset.fin); if (choisis.has(id)) choisis.delete(id); else choisis.add(id); redraw(); return; }
    if (t.dataset.finlieu) { lieu = Number(t.dataset.finlieu); redraw(); return; }
    if (t.dataset.a === 'close') { closeSheet(); return; }
    if (t.dataset.a === 'fin') {
      t.disabled = true;
      if (coursesEnAttente().length) await envoyerAttente();
      const n = choisis.size;
      try {
        await act('POST', '/api/courses/terminer', { ranger: [...choisis], congelateur_id: lieu },
          `🎉 Courses terminées${n ? ` : ${n} produit${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''} au congélateur${plusieursLieux() ? ` (${lieuNom(lieu)})` : ''}` : ''}`);
        if (n) memoriserLieu(lieu);
        closeSheet();
      } catch { t.disabled = false; }
    }
  });
}

// ---------- Panneau d'ajout ----------
// Ajout : 1. catégorie, 2. le produit (sélectionné, rien n'est encore ajouté),
// 3. portions et date si besoin, puis le gros bouton « Ajouter … » valide (D-022).
function openAdd({ inventaire = false, etat = {} } = {}) {
  // « etat » : le choix en cours, retrouvé au retour du choix de la date.
  let cat = etat.cat ?? (ui.cat || S.categories[0].id);
  let qty = etat.qty ?? 1;
  let sel = etat.sel ?? null; // produit choisi, pas encore ajouté
  let poids = etat.poids ?? null; // poids d'un paquet en grammes, facultatif
  let poidsAutre = etat.poidsAutre ?? false; // champ « autre poids » ouvert
  let lieu = etat.lieu ?? lieuParDefaut(); // congélateur : le dernier utilisé sur ce téléphone, déjà choisi
  let duree = etat.duree ?? null; // durée choisie (facultative, D-038) ; null = celle retenue pour ce produit
  let dureeOuverte = etat.dureeOuverte ?? false;
  const counts = {};
  let closeTimer;

  const goTexte = () => `＋ Ajouter ${esc(sel)} (${portionsPoids(qty, poids)})${plusieursLieux() ? ` · ${esc(lieuNom(lieu))}` : ''}`;
  const dateLabel = () => (ui.addDate ? `📅 Congelé le ${fmtDate(ui.addDate)} · changer` : "📅 Congelé aujourd'hui · changer");
  const html = () => `
    <h2>${inventaire ? 'Ajouter un produit trouvé' : 'Ajouter au congélateur'}</h2>
    <p class="add-step">1. Catégorie</p>
    <div class="cat-tabs">${S.categories.map((c) => `<button class="cat-tab" data-c="${c.id}" aria-pressed="${c.id === cat}"><span class="e">${c.icone}</span>${esc(c.nom)}</button>`).join('')}</div>
    <p class="add-step">2. Produit</p>
    <div class="prod-grid">${(S.habituels[cat] || []).map((p) => `<button class="prod" data-p="${esc(p)}" aria-pressed="${sel === p}">${esc(p)}${counts[cat + p] ? `<span class="count">×${counts[cat + p]}</span>` : ''}</button>`).join('')}</div>
    <form class="other-form" data-a="other"><input type="text" name="nom" placeholder="Autre produit (${esc(catById(cat).nom.toLowerCase())})…" maxlength="60" autocomplete="off" aria-label="Autre produit"><button class="btn" type="submit">Choisir</button></form>
    <p class="add-step">3. Poids d'un paquet <span class="muted">(facultatif)</span></p>
    <div class="chips poids" role="group" aria-label="Poids d'un paquet">
      <button class="chip" data-poids="" aria-pressed="${!poids && !poidsAutre}">Sans</button>
      ${POIDS_RAPIDES.map((g) => `<button class="chip" data-poids="${g}" aria-pressed="${poids === g && !poidsAutre}">${poidsTexte(g)}</button>`).join('')}
      <button class="chip" data-poids="autre" aria-pressed="${poidsAutre}">Autre…</button>
    </div>
    ${poidsAutre ? `<div class="other-form"><input type="number" id="poids-autre" min="1" max="20000" inputmode="numeric" placeholder="Poids en grammes, ex. 750" value="${poids ?? ''}" aria-label="Autre poids en grammes"></div>` : ''}
    <p class="add-step">4. Portions et date</p>
    <div class="add-opts">
      <div class="stepper" role="group" aria-label="Nombre de portions">
        <button data-q="-1" aria-label="Une portion de moins" ${qty <= 1 ? 'disabled' : ''}>−</button>
        <span class="v" aria-live="polite">${portions(qty)}</span>
        <button data-q="1" aria-label="Une portion de plus">＋</button>
      </div>
      <button class="date-pill ${ui.addDate ? 'other' : ''}" data-a="date">${dateLabel()}</button>
    </div>
    ${plusieursLieux() ? `<p class="add-step">5. Dans quel congélateur ?</p>${lieuChips(lieu, 'addlieu', { tous: false, label: 'Dans quel congélateur' })}` : ''}
    ${sel ? `<button class="garde-btn small" data-a="duree" aria-expanded="${dureeOuverte}">⏱ ${gardeTexte(sel, cat, duree)} · <u>changer</u></button>
      ${dureeOuverte ? dureeChipsHtml(sel, cat, duree, 'duree') : ''}` : ''}
    <button class="btn primary wide add-go" data-a="go" ${sel ? '' : 'disabled'}>${sel ? goTexte() : 'Choisissez un produit'}</button>
    <div class="btn-row" style="margin-top:8px"><button class="btn wide" data-a="close">Terminé</button></div>`;

  const sheet = openSheet(html());
  const redraw = () => { const top = sheet.scrollTop; sheet.innerHTML = '<div class="grab"></div>' + html(); sheet.scrollTop = top; };
  const showGo = () => sheet.querySelector('[data-a="go"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const scheduleClose = () => { clearTimeout(closeTimer); if (!inventaire && !isDesk()) closeTimer = setTimeout(closeSheet, 8000); };
  const choose = (produit) => {
    clearTimeout(closeTimer);
    const p = produit.charAt(0).toUpperCase() + produit.slice(1);
    sel = sel === p ? null : p; // retoucher le produit choisi le désélectionne
    duree = null;
    dureeOuverte = false;
    redraw();
    if (sel) showGo();
  };
  const add = async () => {
    if (!sel) return;
    clearTimeout(closeTimer);
    const produit = sel;
    const n = qty;
    const g = poids;
    try {
      await act('POST', '/api/items', { produit, categorie_id: cat, quantite: n, congele_le: ui.addDate || undefined, poids_g: g, inventaire, congelateur_id: lieu, ...(duree !== null ? { duree_mois: duree } : {}) },
        `Ajouté : ${n > 1 ? `${n} × ` : ''}${produit}${g ? ` (${poidsTexte(g)})` : ''}${plusieursLieux() ? ` · ${lieuNom(lieu)}` : ''}`);
      if (!inventaire) memoriserLieu(lieu);
      counts[cat + produit] = (counts[cat + produit] || 0) + n;
      // Le produit et le poids restent choisis : pour un autre paquet (ex. 200 g après 500 g), il suffit de changer le poids.
      qty = 1;
      duree = null; // retenue pour ce produit : elle s'affiche maintenant comme « votre choix »
      dureeOuverte = false;
      if ($('#sheet-root .sheet')) { redraw(); scheduleClose(); }
    } catch { /* message déjà affiché, le choix reste */ }
  };

  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.c) { cat = Number(t.dataset.c); sel = null; duree = null; dureeOuverte = false; clearTimeout(closeTimer); redraw(); }
    else if (t.dataset.duree) {
      clearTimeout(closeTimer);
      duree = t.dataset.duree === 'conseil' ? dureeDe(sel, cat, { sansChoix: true }).mois : Number(t.dataset.duree);
      redraw();
    }
    else if (t.dataset.addlieu) { lieu = Number(t.dataset.addlieu); clearTimeout(closeTimer); redraw(); }
    else if (t.dataset.q) { qty = Math.max(1, Math.min(99, qty + Number(t.dataset.q))); clearTimeout(closeTimer); redraw(); }
    else if (t.dataset.poids !== undefined) {
      clearTimeout(closeTimer);
      poidsAutre = t.dataset.poids === 'autre';
      poids = poidsAutre ? poids : (Number(t.dataset.poids) || null);
      redraw();
      if (poidsAutre) $('#poids-autre')?.focus();
    }
    else if (t.dataset.p) choose(t.dataset.p);
    else if (t.dataset.a === 'go') add();
    else if (t.dataset.a === 'close') closeSheet();
    else if (t.dataset.a === 'duree') { clearTimeout(closeTimer); dureeOuverte = !dureeOuverte; redraw(); }
    else if (t.dataset.a === 'date') openDatePicker(() => openAdd({ inventaire, etat: { cat, qty, sel, poids, poidsAutre, lieu, duree, dureeOuverte } }));
  });
  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = e.target.nom?.value.trim();
    if (nom) { sel = null; choose(nom); }
  });
  // Autre poids : mis à jour en tapant, sans redessiner (le clavier reste ouvert) ; seul le bouton « Ajouter » change.
  sheet.addEventListener('input', (e) => {
    if (e.target.id !== 'poids-autre') return;
    clearTimeout(closeTimer);
    const g = Math.round(Number(e.target.value));
    poids = g >= 1 && g <= 20000 ? g : null;
    const go = sheet.querySelector('[data-a="go"]');
    if (go && sel) go.innerHTML = goTexte();
  });
}

function openDatePicker(back) {
  const today = todayParis();
  const opts = [["Aujourd'hui", null], ['Il y a 1 mois', addMonths(today, -1)], ['Il y a 3 mois', addMonths(today, -3)], ['Il y a 6 mois', addMonths(today, -6)]];
  const sheet = openSheet(`
    <h2>Date de congélation</h2>
    <p class="muted small">Pour saisir ce qui est déjà dans le congélateur. La date reste choisie pour les ajouts suivants, puis revient à aujourd'hui à la fermeture de l'appli.</p>
    <div class="btn-row" style="flex-direction:column">${opts.map(([l, d], k) => `<button class="btn ${(ui.addDate || null) === d ? 'primary' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="field" style="margin-top:12px"><label for="month">Choisir un mois</label><input type="month" id="month" max="${today.slice(0, 7)}"></div>
    <div class="field"><label for="day">ou une date précise</label><input type="date" id="day" max="${today}"></div>
    <button class="btn primary wide" data-a="use" disabled>Choisissez un mois ou une date</button>`);
  // Mois et date précise ne s'appliquent qu'avec le bouton : les téléphones signalent un changement
  // avant la fin du choix (iPhone : date du jour remplie à l'ouverture, roue des mois cran par cran).
  let pending = null;
  const use = $('[data-a="use"]', sheet);
  const setPending = (iso) => {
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
    if (b) { ui.addDate = opts[b.dataset.k][1]; back(); return; }
    if (e.target.closest('[data-a="use"]') && pending) {
      if (pending > today) { toast('La date de congélation ne peut pas être dans le futur.', null, true); return; }
      ui.addDate = pending;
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
    <p class="facts"><b>${portionsPoids(i.quantite, i.poids_g)}</b> · à manger avant le <b>${fmtDate(i.date_limite)}</b>
      <br><span class="when ${i.statut}">${texteRestant(i.jours_restants)}</span>${i.prolongation_mois ? ` · <span class="muted">déjà gardé ${i.prolongation_mois} mois de plus</span>` : ''}
      <br><span class="muted small">Congelé le ${fmtDate(i.congele_le)} · ${esc(c.nom)}</span>
      <br><button class="garde-btn small" data-a="duree" aria-expanded="false">⏱ ${gardeTexte(i.produit, i.categorie_id)}${i.duree_fourchette ? ` <span class="muted">(${esc(i.duree_fourchette)})</span>` : ''} · <u>changer</u></button>
      ${plusieursLieux() ? `<br>📍 Rangé dans : <b>${esc(lieuNom(i.congelateur_id))}</b>` : ''}</p>
    <div class="durees-fiche" hidden><p class="small muted">Pour tous les paquets de ce produit, et les prochains :</p>${dureeChipsHtml(i.produit, i.categorie_id, null, 'fduree')}</div>
    <details class="field"><summary class="small" style="min-height:48px;display:flex;align-items:center">✏️ Corriger une erreur (nom, catégorie, date, portions, poids)</summary>
      <div class="field"><label for="ed-nom">Nom</label><input type="text" id="ed-nom" value="${esc(i.produit)}" maxlength="60"></div>
      <div class="field"><label for="ed-cat">Catégorie</label><select id="ed-cat">${S.categories.map((x) => `<option value="${x.id}" ${x.id === i.categorie_id ? 'selected' : ''}>${x.icone} ${esc(x.nom)}</option>`).join('')}</select></div>
      <div class="field"><label for="ed-date">Date de congélation</label><input type="date" id="ed-date" value="${i.congele_le}" max="${S.today}"></div>
      <div class="field"><label for="ed-poids">Poids d'un paquet en grammes (vide si inconnu)</label><input type="number" id="ed-poids" value="${i.poids_g ?? ''}" min="1" max="20000" inputmode="numeric" placeholder="ex. 500"></div>
      <div class="field"><label for="ed-qty">Nombre de portions</label><input type="number" id="ed-qty" value="${i.quantite}" min="1" max="99" inputmode="numeric"></div>
      <button class="btn primary wide" data-a="save">Enregistrer la correction</button></details>
    <div class="actions-col">
      ${plusieurs
        ? `<button class="btn good" data-a="out1">✔ Sortir 1 portion</button>
           <button class="btn good" data-a="outall">✔ Tout sortir (${portions(i.quantite)})</button>`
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
      <button class="btn danger" data-a="jete">🗑 ${plusieurs ? `Tout jeter (${portions(i.quantite)})` : 'Jeter'}</button>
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
      if (a === 'jete') { await act('POST', `/api/items/${id}/sortie`, { quantite: 'tout', motif: 'jeté' }, `Jeté : ${i.produit}`); return closeSheet(); }
      if (a === 'prolonger') { await act('POST', `/api/items/${id}/prolonger`, {}, `${i.produit} : gardé 1 mois de plus`); return openItem(id); }
      if (a === 'save') {
        await act('PATCH', `/api/items/${id}`, {
          produit: $('#ed-nom').value, categorie_id: Number($('#ed-cat').value), congele_le: $('#ed-date').value, quantite: Number($('#ed-qty').value), poids_g: $('#ed-poids').value || null,
        }, 'Correction enregistrée');
        closeSheet();
      }
    } catch { /* message affiché */ }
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
      return `<div class="alert-item"><div class="top"><span><b>${c.icone} ${esc(i.produit)}</b> · ${portionsPoids(i.quantite, i.poids_g)}${i.prolongation_mois ? ' ⏳' : ''}${lieuTag(i.congelateur_id)}<br><span class="when ${i.statut} small">${texteRestant(i.jours_restants)}</span></span></div>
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

// ---------- Vue Historique ----------
const MOTIFS = { 'consommé': 'Sorti', 'jeté': 'Jeté', 'écart inventaire': 'Absent à la vérification' };
const motifTexte = (m) => MOTIFS[m] ?? m;

/** Onglets de l'Historique : Sorties / Bilan (zone pouce sur smartphone, en haut sur PC). */
const histOnglets = () => `<div class="chips reg-tabs" role="tablist" aria-label="Historique">
  <button class="chip" role="tab" data-histtab="sorties" aria-selected="${ui.histTab !== 'bilan'}" aria-pressed="${ui.histTab !== 'bilan'}">🕘 Sorties</button>
  <button class="chip" role="tab" data-histtab="bilan" aria-selected="${ui.histTab === 'bilan'}" aria-pressed="${ui.histTab === 'bilan'}">📊 Bilan</button>
</div>`;

const HIST_PAGE = 300;

async function viewHistorique() {
  if (ui.histTab === 'bilan') return viewBilan();
  const v = $('#view');
  // Par pages de 300 : une de plus est demandée pour savoir s'il en reste (« Voir les sorties plus anciennes »).
  const page = ui.histPage ?? 0;
  const q = new URLSearchParams({ limit: HIST_PAGE + 1, offset: page * HIST_PAGE });
  if (ui.histCat) q.set('categorie_id', ui.histCat);
  if (ui.histMotif) q.set('motif', ui.histMotif);
  if (ui.histDepuis) q.set('depuis', ui.histDepuis);
  let rows;
  try { rows = await api('GET', `/api/archives?${q}`); } catch (e) { v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (ui.view !== 'historique') return;
  const encore = rows.length > HIST_PAGE;
  if (encore) rows = rows.slice(0, HIST_PAGE);
  const plus = (encore ? `<button class="btn wide hist-plus" data-histpage="${page + 1}">Voir les sorties plus anciennes</button>` : '')
    + (page > 0 ? `<button class="btn wide hist-plus" data-histpage="0">Revenir aux plus récentes</button>` : '');
  const motifs = `<div class="chips">${[['', 'Tout'], ['consommé', 'Sortis'], ['jeté', 'Jetés'], ['écart inventaire', 'Absents (vérification)']].map(([k, l]) => `<button class="chip" data-hmotif="${k}" aria-pressed="${(ui.histMotif || '') === k}">${l}</button>`).join('')}</div>`;
  if (isDesk()) {
    v.innerHTML = `${histOnglets()}<div class="toolbar-row">${catChips(ui.histCat, 'hcat').replace('class="chips"', 'class="chips" style="padding:0"')}
      <label class="small muted">Depuis <input type="date" id="h-depuis" value="${ui.histDepuis || ''}" style="width:auto;min-height:40px"></label>
      <span style="flex:1"></span><a class="btn" href="/api/export/archives.csv">Export CSV</a></div>${motifs}
      ${rows.length ? `<table class="data"><thead><tr><th>Sorti le</th>${plusieursLieux() ? '<th>Congélateur</th>' : ''}<th>Catégorie</th><th>Produit</th><th>Poids</th><th>Portions</th><th>Comment</th><th>Congelé le</th><th>Resté au congélateur</th><th></th></tr></thead><tbody>
      ${rows.map((a) => `<tr><td>${fmtDateTime(a.sorti_le)}</td>${plusieursLieux() ? `<td>${esc(a.congelateur ?? '')}</td>` : ''}<td>${a.icone} ${esc(a.categorie)}</td><td>${esc(a.produit)}</td><td>${poidsTexte(a.poids_g)}</td><td>${a.quantite}</td><td>${esc(motifTexte(a.motif))}</td><td>${fmtDate(a.congele_le)}</td><td>${dureeTexte(a.jours_au_congelateur)}</td>
        <td class="actions"><button class="btn" data-restore="${a.id}" title="Le produit revient au congélateur avec sa date de congélation">Remettre</button>
          <button class="btn danger" data-hsuppr="${a.id}" data-nom="${esc(a.produit)}" title="Erreur de saisie : la ligne disparaît de l'historique, le produit ne revient pas">Supprimer</button></td></tr>`).join('')}</tbody></table>${plus}` : '<div class="empty">Aucune sortie pour ce filtre.</div>'}`;
    $('#h-depuis').onchange = (e) => { ui.histDepuis = e.target.value || null; ui.histPage = 0; viewHistorique(); };
    return;
  }
  const byDay = {};
  for (const a of rows) (byDay[a.sorti_le.slice(0, 10)] ??= []).push(a);
  setDock(catChips(ui.histCat, 'hcat') + motifs.replace('class="chips"', 'class="chips" style="padding:0"') + histOnglets());
  v.innerHTML = (rows.length ? `<p class="muted small intro">Tout ce qui est sorti du congélateur. Une erreur ? « Remettre » si le produit est encore au congélateur, « Supprimer » pour effacer la ligne.</p>` + Object.entries(byDay).map(([d, list]) => `
    <div class="group-title">${fmtDate(d)}</div>
    <ul class="list">${list.map((a) => `<li class="row hist-row" style="cursor:default">
      <span class="cat" aria-hidden="true">${a.icone}</span>
      <span class="main"><span class="name">${esc(a.produit)} · ${portionsPoids(a.quantite, a.poids_g)}</span>
      <span class="sub">${esc(motifTexte(a.motif))} · resté ${dureeTexte(a.jours_au_congelateur)} au congélateur${plusieursLieux() && a.congelateur ? ` · 📍 ${esc(a.congelateur)}` : ''}</span></span>
      <span class="hist-actions">
        <button class="btn" data-restore="${a.id}" aria-label="Remettre au congélateur : ${esc(a.produit)}">Remettre</button>
        <button class="btn danger" data-hsuppr="${a.id}" data-nom="${esc(a.produit)}" aria-label="Supprimer de l'historique : ${esc(a.produit)}">Supprimer</button>
      </span></li>`).join('')}</ul>`).join('') + plus
    : '<div class="empty"><div class="big">🕘</div><p>Rien n\'est encore sorti du congélateur.</p></div>');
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
      const txt = `${moisLong(r.mois)} : ${pluriel(r.mange, 'portion')} mangée${r.mange > 1 ? 's' : ''}, ${r.jete} jetée${r.jete > 1 ? 's' : ''}`;
      return `<button class="col" data-tip="${esc(txt)}" aria-label="${esc(txt)}">
        <span class="col-pile">${r.jete ? `<span class="seg jete ${r.mange ? '' : 'seul'}" style="height:${hJ}%"></span>` : ''}${r.mange ? `<span class="seg mange ${r.jete ? '' : 'haut'}" style="height:${hM}%"></span>` : ''}</span>
        <span class="col-mois">${moisCourt(r.mois)}</span></button>`;
    }).join('')}</div>
  </div>`;
}

async function viewBilan() {
  const v = $('#view');
  const periode = ui.bilanMois ?? 12;
  let b;
  try { b = await api('GET', `/api/bilan?mois=${periode}`); } catch (e) { v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (ui.view !== 'historique' || ui.histTab !== 'bilan') return;
  const periodes = `<div class="chips" role="group" aria-label="Période">${[3, 6, 12].map((m) => `<button class="chip" data-bilanmois="${m}" aria-pressed="${periode === m}">${m} mois</button>`).join('')}</div>`;
  const cat = (id) => catById(id) ?? { icone: '🛒', nom: 'Autres' };
  const cm = b.ce_mois;
  const evol = b.mois_precedent && cm.gaspillage !== null && b.mois_precedent.gaspillage !== null
    ? (() => { const d = cm.gaspillage - b.mois_precedent.gaspillage; return d === 0 ? 'comme le mois dernier' : `${d < 0 ? '↓' : '↑'} ${Math.abs(d)} point${Math.abs(d) > 1 ? 's' : ''} par rapport au mois dernier`; })()
    : '';
  // Vide seulement s'il n'y a ni sortie ni courses sur la période (les courses ont leur propre partie).
  const rien = !b.total.mange && !b.total.jete && !b.total.absent && !b.courses?.articles;
  const conseil = b.plus_jetes[0]?.fois >= 2 ? `<p class="small conseil">💡 ${esc(b.plus_jetes[0].produit)} : jeté ${b.plus_jetes[0].fois} fois. En congeler moins à la fois, ou en plus petites portions ?</p>` : '';
  const c = b.courses;
  const html = rien ? `<div class="empty"><div class="big">📊</div><p>Rien à montrer sur ${periode} mois : ni sortie, ni vérification, ni courses.<br>Le bilan se remplit tout seul au fil des sorties et des courses.</p></div>` : `
    <div class="card bilan-card"><h2>Ce mois-ci <span class="muted small">· ${moisLong(cm.mois)}</span></h2>
      <div class="stats">
        <div class="stat"><span class="v">${cm.mange}</span><span class="l"><i class="pastille mange"></i>portions mangées</span></div>
        <div class="stat"><span class="v">${cm.jete}</span><span class="l"><i class="pastille jete"></i>portions jetées</span></div>
        <div class="stat"><span class="v">${cm.gaspillage ?? '—'}${cm.gaspillage !== null ? ' %' : ''}</span><span class="l">de gaspillage</span></div>
      </div>
      ${evol ? `<p class="small muted">Gaspillage : ${evol}.</p>` : ''}
      ${cm.absent ? `<p class="small muted">Et ${pluriel(cm.absent, 'portion')} introuvable${cm.absent > 1 ? 's' : ''} à la vérification.</p>` : ''}
    </div>
    <div class="card bilan-card"><h2>Mois par mois <span class="muted small">· ${b.total.gaspillage ?? 0} % jeté sur ${periode} mois</span></h2>
      <div class="legende"><span><i class="pastille mange"></i>Mangé</span><span><i class="pastille jete"></i>Jeté</span><span class="muted">en portions</span></div>
      ${colonnesHtml(b.mois)}
      ${b.total.absent ? `<p class="small muted">Et ${pluriel(b.total.absent, 'portion')} introuvable${b.total.absent > 1 ? 's' : ''} à la vérification sur ${periode} mois (hors gaspillage).</p>` : ''}
      <div class="bilan-tip" role="status" aria-live="polite" hidden></div>
      <details class="tableau" ${ui.ouverts.has('bilan-tableau') ? 'open' : ''} data-keep="bilan-tableau"><summary class="small plus">Voir les chiffres</summary>
        <table class="table"><thead><tr><th>Mois</th><th>Mangé</th><th>Jeté</th><th>Gaspillage</th></tr></thead><tbody>
        ${b.mois.map((r) => `<tr><td>${moisLong(r.mois)}</td><td>${r.mange}</td><td>${r.jete}</td><td>${r.mange + r.jete ? `${Math.round((r.jete / (r.mange + r.jete)) * 100)} %` : '—'}</td></tr>`).join('')}</tbody></table></details>
    </div>
    <div class="bilan-grille">
      <div class="card bilan-card"><h2>Les plus mangés</h2>
        ${b.plus_manges.length ? barresHtml(b.plus_manges, { valeur: (x) => x.portions, libelle: (x) => `${cat(x.categorie_id).icone} ${esc(x.produit)}`, serie: 'mange', unite: (x) => pluriel(x.portions, 'portion') }) : '<p class="muted small">Rien encore.</p>'}
      </div>
      <div class="card bilan-card"><h2>Les plus jetés</h2>
        ${b.plus_jetes.length ? barresHtml(b.plus_jetes, { valeur: (x) => x.portions, libelle: (x) => `${cat(x.categorie_id).icone} ${esc(x.produit)}`, serie: 'jete', unite: (x) => pluriel(x.portions, 'portion') }) + conseil : '<p class="muted small">Rien de jeté sur la période 👏</p>'}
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
        ${barresHtml(c.plus_achetes, { valeur: (x) => x.fois, libelle: (x) => `${(x.categorie_id ? cat(x.categorie_id) : rubrique(x.rayon || 'autres')).icone} ${esc(x.produit)}`, serie: 'mange', unite: (x) => `${x.fois} fois` })}` : '<p class="muted small">Aucune course terminée sur la période. Elles apparaîtront ici après « Terminer les courses ».</p>'}
      </div>
    </div>`;
  if (isDesk()) {
    v.innerHTML = `${histOnglets()}<div class="toolbar-row">${periodes.replace('class="chips"', 'class="chips" style="padding:0"')}</div>${html}`;
  } else {
    v.innerHTML = `<div class="list-bottom bilan">${html}</div>`;
    setDock(periodes + histOnglets());
  }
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
function viewInventaire() {
  const v = $('#view');
  const inv = S.inventaire;
  if (!inv.enCours) {
    const per = S.categories.map((c) => {
      const items = S.stock.filter((i) => i.categorie_id === c.id);
      return { c, n: items.length, q: items.reduce((s, i) => s + i.quantite, 0), alert: items.filter((i) => i.statut !== 'ok').length };
    });
    v.innerHTML = `
      <div class="card explain"><h2>Vérifier le congélateur</h2>
        <p><b>À quoi ça sert ?</b> À remettre l'appli d'accord avec ce qu'il y a vraiment dans le congélateur, par exemple quand quelqu'un a pris un produit sans le noter.</p>
        <p><b>Comment ?</b> Ouvrez le congélateur. L'appli montre les produits d'une catégorie ; pour chacun, touchez :</p>
        <ul class="small">
          <li><b>✔ Il y est</b> : rien ne change ;</li>
          <li><b>−1 / +1</b> : il y a une portion de moins ou de plus ;</li>
          <li><b>✗ Absent</b> : il n'y est plus (il passe dans l'historique).</li>
        </ul>
        ${plusieursLieux() ? '<p class="small">Avec plusieurs congélateurs, choisissez en bas celui devant lequel vous êtes, puis passez au suivant.</p>' : ''}
        <p class="small">« Tout bon » valide une catégorie d'un coup. Comptez 5 minutes. Ce n'est pas obligatoire : faites-le de temps en temps.</p>
        <p class="muted small">${inv.dernier ? `Dernière vérification : ${fmtDateTime(inv.dernier)}.` : 'Jamais vérifié pour l\'instant.'}</p>
        <button class="btn primary wide desk-block" data-action="inv-start">📋 Commencer la vérification</button></div>
      <div class="card"><h2>Contenu par catégorie</h2>
        ${per.map((p) => `<div class="cat-summary"><span class="e">${p.c.icone}</span><span class="main"><b>${esc(p.c.nom)}</b><br><span class="muted small">${p.n} produit${p.n > 1 ? 's' : ''} · ${p.q} portion${p.q > 1 ? 's' : ''}</span></span>${p.alert ? `<span class="rest bientot" style="font-size:.78rem;font-weight:700;padding:3px 8px;border-radius:999px">${p.alert} à manger bientôt</span>` : ''}</div>`).join('')}
        <p class="small" style="margin-bottom:0"><b>Total : ${S.stock.length} produits, ${S.stock.reduce((s, i) => s + i.quantite, 0)} portions</b>
        ${plusieursLieux() ? `<br><span class="muted">${S.congelateurs.map((f) => `📍 ${esc(f.nom)} : ${f.produits}`).join(' · ')}</span>` : ''}</p></div>
      <div class="desk-only btn-row"><button class="btn" data-action="print">🖨 Imprimer la feuille de vérification</button><a class="btn" href="/api/export/stock.csv">Export CSV</a></div>`;
    setDock(`<button class="btn primary wide" data-action="inv-start">📋 Commencer la vérification</button>`);
    return;
  }
  const debut = inv.enCours.debut;
  const cat = ui.invCat || S.categories[0].id;
  const multi = plusieursLieux();
  if (!S.congelateurs.some((f) => f.id === ui.invLieu)) ui.invLieu = lieuParDefaut();
  const lieu = ui.invLieu;
  const ici = (i) => !multi || i.congelateur_id === lieu; // on vérifie un congélateur à la fois
  const items = S.stock.filter((i) => i.categorie_id === cat && ici(i))
    .map((i) => ({ ...i, done: !!i.verifie_le && i.verifie_le >= debut }))
    .sort((a, b) => a.done - b.done || a.produit.localeCompare(b.produit, 'fr'));
  const p = inv.progression;
  const pct = p.total ? Math.round((p.faits / p.total) * 100) : 100;
  const tabsHtml = `<div class="cat-tabs">${S.categories.map((c) => {
      const all = S.stock.filter((i) => i.categorie_id === c.id && ici(i));
      const ok = all.filter((i) => i.verifie_le && i.verifie_le >= debut).length;
      return `<button class="cat-tab" data-invcat="${c.id}" aria-pressed="${c.id === cat}"><span class="e">${c.icone}</span>${ok}/${all.length}</button>`;
    }).join('')}</div>`;
  const itemsHtml = items.map((i) => `<div class="inv-item ${i.done ? 'done' : ''}">
      <span class="main"><b>${esc(i.produit)}</b> · ${portionsPoids(i.quantite, i.poids_g)}<span class="sub muted small">congelé le ${fmtDate(i.congele_le)}</span></span>
      ${i.done ? '<span class="inv-done">✔ vérifié</span>' : `<span class="inv-actions">
        <button class="btn good" data-inv="present" data-id="${i.id}" aria-label="Présent">✔ Il y est</button>
        <button class="btn" data-inv="moins" data-id="${i.id}" aria-label="Une de moins">−1</button>
        <button class="btn" data-inv="plus" data-id="${i.id}" aria-label="Une de plus">+1</button>
        <button class="btn danger" data-inv="absent" data-id="${i.id}" aria-label="Absent">✗ Absent</button></span>`}
    </div>`).join('') || `<div class="empty small">Aucun produit dans cette catégorie${multi ? ` (${esc(lieuNom(lieu))})` : ''}.</div>`;
  const actionsHtml = `<div class="btn-row">
      <button class="btn good" data-action="inv-catok" ${items.some((i) => !i.done) ? '' : 'disabled'}>✔ Tout bon</button>
      <button class="btn" data-action="inv-oublie">＋ Pas dans la liste</button>
      <button class="btn primary" data-action="inv-finish">Terminer</button>
    </div>`;
  v.innerHTML = `
    <div class="card"><b>Vérification en cours</b> <span class="muted small">depuis ${fmtDateTime(debut)}</span>
      <div class="progress" aria-label="Progression"><div style="width:${pct}%"></div></div>
      <span class="small">${p.faits} / ${p.total} vérifiés</span></div>
    <div class="list-bottom">
    <p class="muted small">Regardez dans le congélateur. Pour chaque produit : <b>Il y est</b>, <b>−1 / +1</b> si le nombre de portions a changé, ou <b>Absent</b> s'il n'est plus là. Un produit trouvé mais absent de la liste : « ＋ Pas dans la liste ».</p>
    <div class="list">${itemsHtml}</div></div>
    <div class="desk-block">${multi ? lieuChips(lieu, 'invlieu', { tous: false, label: 'Congélateur vérifié' }) : ''}${tabsHtml}${actionsHtml}</div>`;
  setDock((multi ? lieuChips(lieu, 'invlieu', { tous: false, label: 'Congélateur vérifié' }) : '') + tabsHtml + actionsHtml);
  return;
}

async function invVerifier(id, kind) {
  const i = S.stock.find((x) => x.id === id);
  const body = { item_id: id, action: kind === 'present' || kind === 'absent' ? kind : 'quantite' };
  if (kind === 'moins') body.quantite = i.quantite - 1;
  if (kind === 'plus') body.quantite = i.quantite + 1;
  const msg = { present: `Présent : ${i.produit}`, absent: `Absent : ${i.produit}`, moins: `${i.produit} : ${i.quantite - 1}`, plus: `${i.produit} : ${i.quantite + 1}` }[kind];
  await act('POST', '/api/inventaire/verifier', body, msg).catch(() => {});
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
      ${depasses.length ? `<button class="btn danger wide" data-a="dep">🔴 ${depasses.length} produit(s) dépassé(s) à traiter</button>` : ''}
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
  el.innerHTML = `<h1>Vérification du congélateur — ${fmtDate(S.today)}</h1>` + S.categories.map((c) => {
    const items = S.stock.filter((i) => i.categorie_id === c.id)
      .sort((a, b) => lieuNom(a.congelateur_id).localeCompare(lieuNom(b.congelateur_id), 'fr'));
    return `<h2>${c.icone} ${esc(c.nom)} (${items.length})</h2><table><thead><tr><th>✔</th>${multi ? '<th>Congélateur</th>' : ''}<th>Produit</th><th>Qté</th><th>Qté réelle</th><th>Congelé le</th><th>À consommer avant</th></tr></thead><tbody>
      ${items.map((i) => `<tr><td><span class="box"></span></td>${multi ? `<td>${esc(lieuNom(i.congelateur_id))}</td>` : ''}<td>${esc(i.produit)}</td><td>${i.quantite}</td><td></td><td>${fmtDate(i.congele_le)}</td><td>${fmtDate(i.date_limite)}</td></tr>`).join('') || `<tr><td colspan="${multi ? 7 : 6}">—</td></tr>`}</tbody></table>`;
  }).join('') + '<h2>Produits trouvés en plus</h2><table><tbody>' + '<tr><td style="height:24px"></td><td></td><td></td></tr>'.repeat(6) + '</tbody></table>';
  window.print();
}

// ---------- Vue Réglages ----------
const fmtTaille = (o) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);

async function viewReglages() {
  const v = $('#view');
  let r;
  let b;
  try { [r, b] = await Promise.all([api('GET', '/api/reglages'), api('GET', '/api/sauvegardes', undefined, { timeout: TIMEOUT_LONG_MS })]); } catch (e) { v.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (ui.view !== 'reglages') return;
  const y = window.scrollY;
  const keep = (k, force = false) => `data-keep="${k}" ${force || ui.ouverts.has(k) ? 'open' : ''}`;
  const sw = (key, on, label) => `<div class="field-row"><span>${label}</span><label class="switch"><input type="checkbox" data-sw="${key}" ${on ? 'checked' : ''} aria-label="${esc(label)}"><span></span></label></div>`;
  const last = b.journal.find((j) => j.resultat === 'ok');
  // Voyants vert / rouge / gris par destination (Nextcloud : connexion vérifiée en direct).
  const LED_TXT = { ok: 'OK', echec: 'problème', attente: 'en attente', inactif: 'désactivée' };
  const led = (v, nom) => `<span class="led ${v.etat}" role="img" aria-label="${nom} : ${LED_TXT[v.etat]}"></span>`;
  const voyantLigne = (v, nom) => `<div class="voyant ${v.etat}" data-voyant="${nom === 'Nextcloud' ? 'nextcloud' : 'local'}">${led(v, nom)}<span><b>${nom} : ${LED_TXT[v.etat]}</b>
    <br><span class="small">${esc(v.message)}${v.le && v.etat !== 'inactif' ? ` (${fmtDateTime(v.le)})` : ''}</span></span></div>`;
  const vx = b.voyants ?? { local: { etat: 'attente', message: '' }, nextcloud: { etat: 'inactif', message: '' } };
  // Deux onglets dans la zone pouce : Général, Sauvegardes (avec ses voyants).
  const onglet = ui.regTab ?? 'general';
  const ongletsHtml = `<div class="chips reg-tabs" role="tablist" aria-label="Réglages">
    <button class="chip" role="tab" data-regtab="general" aria-selected="${onglet === 'general'}" aria-pressed="${onglet === 'general'}">⚙️ Général</button>
    <button class="chip" role="tab" data-regtab="sauvegardes" aria-selected="${onglet === 'sauvegardes'}" aria-pressed="${onglet === 'sauvegardes'}">💾 Sauvegardes ${led(vx.local, 'Locale')}${vx.nextcloud.etat !== 'inactif' ? led(vx.nextcloud, 'Nextcloud') : ''}</button>
  </div>`;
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
    ${items.length > 5 ? `<details ${keep(`plus-${source}-${titre}`)}><summary class="small plus">Voir les ${items.length - 5} autres</summary>${items.slice(5).map((x) => ligneSauv(x, source)).join('')}</details>` : ''}` : '');
  const DECL = { automatique: 'Sauvegarde automatique', manuel: 'Sauvegarde manuelle', avant_restauration: 'Copie avant restauration', avant_raz: 'Copie avant remise à zéro',
    demarrage: 'Sauvegarde au démarrage', restauration: 'Restauration', telechargement: 'Copie téléchargée', import: 'Copie importée' };
  const DEST = { local: 'serveur', nextcloud: 'Nextcloud', ordinateur: 'cet appareil', maj: 'avant mise à jour' };
  const ligneJournal = (j) => `<tr class="${j.resultat === 'ok' ? 'ok' : 'ko'}"><td class="nowrap">${fmtDateTime(j.le)}</td>
    <td>${j.resultat === 'ok' ? '✔' : '✖'} ${esc(DECL[j.declenchement] ?? j.declenchement)} · ${esc(DEST[j.destination] ?? j.destination)}${j.message ? `<br><span class="small ${j.resultat === 'ok' ? 'muted' : ''}">${esc(j.message)}</span>` : ''}</td></tr>`;
  const jours = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const th = window.congeloTheme?.get() ?? 'auto';
  v.innerHTML = `${isDesk() ? ongletsHtml : ''}${onglet === 'general' ? `
    <div class="card"><h2>Apparence</h2>
      <p class="muted small" style="margin-top:0">Réglage propre à cet appareil.</p>
      <div class="theme-choix" role="group" aria-label="Thème">
        ${[['auto', '📱 Auto'], ['clair', '☀️ Clair'], ['sombre', '🌙 Sombre']].map(([k, l]) => `<button class="btn" data-theme-choix="${k}" aria-pressed="${th === k}">${l}</button>`).join('')}
      </div>
      <p class="muted small">Auto : comme le réglage du téléphone.</p></div>

    <div class="card"><h2>Conservation</h2>
      <p class="muted small" style="margin-top:0">La date « à manger avant » se calcule toute seule. Les produits courants ont leur propre durée conseillée (liste ci-dessous) ; les autres prennent la durée de leur catégorie.</p>
      ${r.categories.map((c) => `<div class="field-row"><span>${c.icone} ${esc(c.nom)}</span><span class="unit"><input type="number" min="1" max="36" value="${c.duree_mois}" data-duree="${c.id}" style="width:80px" aria-label="Durée ${esc(c.nom)} en mois"> mois</span></div>`).join('')}
      <details class="durees" ${keep('durees')}><summary class="small">Durées conseillées par produit, et leurs sources</summary>
        <p class="small muted">Durées pour garder le goût et la texture : à −18 °C, un aliment reste sain au-delà. Valeur basse de la fourchette de la source. Un produit acheté surgelé : suivre la date du paquet.</p>
        <table class="durees-table"><tbody>${DUREES_PRODUITS.filter(([, mois]) => mois).map(([noms, mois, cats, src, fourchette]) => `<tr><td>${esc(noms.slice(0, 3).join(', ').replace(/^./, (x) => x.toUpperCase()))}${noms.length > 3 ? '…' : ''}</td><td><b>${mois === 12 ? '1 an' : `${mois} mois`}</b></td><td class="muted">${esc(fourchette)}</td></tr>`).join('')}</tbody></table>
        <p class="small">Sources : ${Object.values(SOURCES_DUREES).map((x) => `<a href="${x.url}" target="_blank" rel="noopener">${esc(x.nom)}</a>`).join(' · ')}</p>
      </details>
      ${vosDureesHtml()}
      <div class="field-row"><span>Classer en « ${STATUTS.bientot} » quand il reste moins de</span><span class="unit"><input type="number" id="seuil" min="1" max="180" value="${r.seuil_alerte_jours}" style="width:80px" aria-label="Seuil Bientôt en jours"> jours</span></div>
      <div class="field-row"><span>Rappeler de vérifier le congélateur tous les <span class="muted small">(0 = jamais)</span></span><span class="unit"><input type="number" id="rappel" min="0" max="12" value="${r.inventaire_rappel_mois}" style="width:80px" aria-label="Rappel de vérification en mois"> mois</span></div>
      <button class="btn primary wide" data-action="save-alertes" style="margin-top:10px">Enregistrer</button></div>

    <div class="card"><h2>Mes congélateurs</h2>
      <p class="muted small" style="margin-top:0">Pour savoir où est rangé chaque produit. Touchez un nom pour le changer. Un congélateur se retire quand il est vide ; son historique est gardé.</p>
      ${S.congelateurs.map((f) => `<div class="field-row lieu-row">
        <input type="text" value="${esc(f.nom)}" maxlength="30" data-lieunom="${f.id}" aria-label="Nom du congélateur ${esc(f.nom)}">
        <span class="small muted">${f.produits} produit${f.produits > 1 ? 's' : ''}</span>
        <button class="btn" data-lieuretirer="${f.id}" ${f.produits || S.congelateurs.length <= 1 ? 'disabled' : ''} title="${f.produits ? 'Videz-le d\'abord (déplacer ou sortir ses produits)' : 'Retirer ce congélateur'}">Retirer</button></div>`).join('')}
      <form class="other-form" data-form="lieu-nouveau" style="margin-top:10px"><input type="text" name="nom" maxlength="30" placeholder="Nouveau congélateur…" aria-label="Nom du nouveau congélateur" autocomplete="off"><button class="btn" type="submit">＋ Ajouter</button></form></div>

` : ''}${onglet === 'sauvegardes' ? `
    <div class="card" data-sauv="etat"><h2>État</h2>
      ${voyantLigne(vx.local, 'Locale')}
      ${vx.nextcloud.etat !== 'inactif' ? voyantLigne(vx.nextcloud, 'Nextcloud') : ''}
      ${S.sauvegarde.alerte ? `<p class="small when depasse">⚠️ ${esc(S.sauvegarde.message)}</p>` : ''}
      <p class="small muted">${last ? `Dernière sauvegarde réussie : <b>${fmtDateTime(last.le)}</b> (${last.destination === 'nextcloud' ? 'Nextcloud' : 'serveur'})` : 'Aucune sauvegarde pour l\'instant.'}
      ${b.prochaine ? `<br>Prochaine : ${fmtDateTime(b.prochaine)}` : ''}</p>
      <div class="btn-row" style="margin-top:8px">
        <button class="btn" data-action="backup-now">💾 Sauvegarder maintenant</button>
        ${r.nextcloud_actif === '1' ? '<button class="btn" data-action="nc-test">🔌 Tester Nextcloud</button>' : ''}
      </div>
    </div>

    <div class="card" data-sauv="ordinateur"><h2>Copie sur cet appareil</h2>
      <p class="muted small" style="margin-top:0">Une copie complète (stock, historique, réglages) à garder sur un ordinateur ou une clé USB. Si le serveur et Nextcloud tombent en panne, elle permet de tout retrouver.</p>
      <div class="btn-row">
        <a class="btn" href="/api/sauvegardes/copie" download data-action="copie">⬇️ Télécharger une copie</a>
        <label class="btn" for="import-fichier" tabindex="0">⬆️ Importer une copie…</label>
        <input type="file" id="import-fichier" accept=".gz,.db,application/gzip,application/octet-stream" hidden>
      </div>
      <p class="muted small">Une copie importée est vérifiée puis ajoutée à la liste « Restaurer » ci-dessous : rien n'est remplacé tant que vous ne touchez pas « Restaurer ».</p>
    </div>

    <div class="card" data-sauv="planif"><h2>Sauvegardes automatiques</h2>
      ${sw('sauvegarde_auto', r.sauvegarde_auto === '1', 'Sauvegarde automatique')}
      <div class="field-row"><span>Fréquence</span><select id="freq" style="width:auto">${[['jour', 'Tous les jours'], ['semaine', 'Chaque semaine']].map(([k, l]) => `<option value="${k}" ${r.sauvegarde_frequence === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field-row" ${r.sauvegarde_frequence === 'semaine' ? '' : 'hidden'} id="row-jour"><span>Jour</span><select id="jour" style="width:auto">${jours.slice(1).map((j, k) => `<option value="${k + 1}" ${Number(r.sauvegarde_jour) === k + 1 ? 'selected' : ''}>${j}</option>`).join('')}</select></div>
      <div class="field-row"><span>Heure</span><input type="time" id="heure" value="${r.sauvegarde_heure}" style="width:auto"></div>
      ${sw('local_actif', r.local_actif === '1', 'Sauvegarde locale (serveur)')}
      <div class="field-row"><span>Sauvegardes locales conservées</span><input type="number" id="lkeep" min="3" max="90" value="${r.local_conservation}" style="width:90px"></div>
      ${sw('nextcloud_actif', r.nextcloud_actif === '1', 'Sauvegarde Nextcloud')}
      <details class="aide" ${keep('aide-nc')}><summary>❓ Comment paramétrer la sauvegarde Nextcloud</summary>
        <ol class="small">
          <li><b>Dans Nextcloud</b> (navigateur) : votre avatar en haut à droite → <b>Paramètres personnels</b> → <b>Sécurité</b>.</li>
          <li>En bas, « Appareils et sessions » : tapez <b>Congélo</b>, puis <b>Créer un nouveau mot de passe d'application</b>. Copiez-le : il n'est affiché qu'une fois.
            <br><span class="muted">Obligatoire si la double authentification est activée : le mot de passe principal est alors refusé. Conseillé dans tous les cas : il se révoque sans toucher à votre vrai mot de passe.</span></li>
          <li><b>Ici</b> : activez « Sauvegarde Nextcloud », puis remplissez :
            <ul>
              <li><b>Adresse</b> : celle de Nextcloud dans le navigateur, avec le port, sans rien après (ex. <code>http://192.168.0.59:8080</code>).</li>
              <li><b>Utilisateur</b> : votre identifiant de connexion Nextcloud. En cas de doute : Nextcloud → Fichiers → <b>Paramètres des fichiers</b> (en bas à gauche) → adresse WebDAV, qui se termine par <code>…/files/<b>identifiant</b></code>.</li>
              <li><b>Mot de passe d'application</b> : celui copié à l'étape 2.</li>
              <li><b>Dossier</b> : créé tout seul s'il n'existe pas.</li>
            </ul></li>
          <li><b>Enregistrer</b>, puis <b>🔌 Tester Nextcloud</b> : le voyant passe au <b>vert</b>. Si une sauvegarde avait échoué avant, touchez aussi <b>💾 Sauvegarder maintenant</b>.</li>
        </ol>
        <p class="small"><b>Voyant rouge ?</b> « 401 » : mot de passe refusé, il faut un mot de passe d'application. « 404 » : adresse ou utilisateur faux. « injoignable » : adresse ou port faux, ou Nextcloud éteint.</p>
      </details>
      <div id="nc" ${r.nextcloud_actif === '1' ? '' : 'hidden'}>
        <div class="field"><label for="nc-url">Adresse Nextcloud</label><input type="url" id="nc-url" value="${esc(r.nextcloud_url)}" placeholder="http://192.168.0.59:8080"></div>
        <div class="field"><label for="nc-user">Utilisateur</label><input type="text" id="nc-user" value="${esc(r.nextcloud_utilisateur)}" autocomplete="off"></div>
        <div class="field"><label for="nc-pass">Mot de passe d'application</label><input type="password" id="nc-pass" placeholder="${r.nextcloud_mdp_enregistre ? '••••••• enregistré (laisser vide pour garder)' : 'Nextcloud → Paramètres → Sécurité'}" autocomplete="new-password"></div>
        <div class="field"><label for="nc-dir">Dossier</label><input type="text" id="nc-dir" value="${esc(r.nextcloud_dossier)}"></div>
        <div class="field"><label for="nc-keep">Sauvegardes Nextcloud conservées</label><input type="number" id="nc-keep" min="3" max="365" value="${r.nextcloud_conservation}"></div>
      </div>
      <div class="btn-row" style="margin-top:10px"><button class="btn primary" data-action="save-backup">Enregistrer</button></div>
    </div>

    <div class="card" data-sauv="restaurer"><h2>Restaurer</h2>
      <p class="muted small" style="margin-top:0">Toutes les sauvegardes peuvent être restaurées. L'état actuel est sauvegardé juste avant : une restauration se défait en restaurant cette copie.</p>
      ${groupeSauv('Sur le serveur', b.local.filter((x) => !x.fichier.includes('-import')), 'local')}
      ${groupeSauv('Sur Nextcloud', b.nextcloud, 'nextcloud')}
      ${groupeSauv('Copies importées', b.local.filter((x) => x.fichier.includes('-import')), 'local')}
      ${groupeSauv('Avant les mises à jour', b.maj ?? [], 'maj', 'Faites par le script de mise à jour du serveur.')}
      ${b.local.length + b.nextcloud.length + (b.maj ?? []).length ? '' : '<p class="muted small">Aucune sauvegarde pour l\'instant.</p>'}
      ${b.base ? `<p class="small muted" data-info="base">Base : <b>${fmtTaille(b.base.taille_octets)}</b> · ${b.base.archives} sortie${b.base.archives > 1 ? 's' : ''} archivée${b.base.archives > 1 ? 's' : ''} (gardées pour toujours)<br>Entretien automatique chaque semaine, après la sauvegarde : ${b.base.entretien_le ? `dernier le ${fmtDateTime(b.base.entretien_le)}` : 'pas encore fait'}.</p>` : ''}
    </div>

    <div class="card" data-sauv="journal"><h2>Journal</h2>
      <p class="muted small" style="margin-top:0">Les ${b.journal.length} dernières opérations : sauvegardes, copies, restaurations.</p>
      ${b.journal.length ? `<table class="journal"><tbody>${b.journal.slice(0, 10).map(ligneJournal).join('')}</tbody></table>
        ${b.journal.length > 10 ? `<details ${keep('journal-tout')}><summary class="small plus">Voir les ${b.journal.length - 10} autres</summary><table class="journal"><tbody>${b.journal.slice(10).map(ligneJournal).join('')}</tbody></table></details>` : ''}` : '<p class="muted small">Rien pour l\'instant.</p>'}
    </div>

    <div class="card" data-sauv="raz">      <h2>Remise à zéro</h2>
      <p class="small muted">Vide le congélateur et tout l'historique (par exemple après des essais). Les réglages sont gardés. Une sauvegarde est faite juste avant.</p>
      <button class="btn danger wide" data-raz="1">Remettre l'appli à zéro…</button>
    </div>
    <div class="card desk-block"><h2>Exports</h2><div class="btn-row"><a class="btn" href="/api/export/stock.csv">Stock (CSV)</a><a class="btn" href="/api/export/archives.csv">Archives (CSV)</a></div></div>
    ` : ''}
    <p class="muted small" style="text-align:center">Congélo v${esc(S.version)}</p>`;
  setDock(ongletsHtml);

  window.scrollTo(0, y); // le rafraîchissement ne fait pas remonter la page
  if ($('#freq')) $('#freq').onchange = (e) => { $('#row-jour').hidden = e.target.value !== 'semaine'; };
  const ncSw = v.querySelector('[data-sw="nextcloud_actif"]');
  if (ncSw) ncSw.onchange = (e) => { $('#nc').hidden = !e.target.checked; };
}

async function saveAlertes() {
  const durees = {};
  document.querySelectorAll('[data-duree]').forEach((i) => { durees[i.dataset.duree] = Number(i.value); });
  await act('PUT', '/api/reglages', { seuil_alerte_jours: Number($('#seuil').value), inventaire_rappel_mois: Number($('#rappel').value), durees }, 'Réglages enregistrés').catch(() => {});
}

async function saveBackup() {
  const val = (k) => document.querySelector(`[data-sw="${k}"]`).checked;
  const s = {
    sauvegarde_auto: val('sauvegarde_auto'), local_actif: val('local_actif'), nextcloud_actif: val('nextcloud_actif'),
    sauvegarde_frequence: $('#freq').value, sauvegarde_jour: Number($('#jour').value), sauvegarde_heure: $('#heure').value,
    local_conservation: Number($('#lkeep').value),
    nextcloud_url: $('#nc-url').value, nextcloud_utilisateur: $('#nc-user').value, nextcloud_dossier: $('#nc-dir').value,
    nextcloud_conservation: Number($('#nc-keep').value),
  };
  if ($('#nc-pass').value) s.nextcloud_mdp = $('#nc-pass').value;
  try {
    const r = await api('PUT', '/api/reglages', { sauvegarde: s });
    await refresh();
    const quand = r.prochaine ? `Enregistré. Prochaine sauvegarde : ${fmtDateTime(r.prochaine)}` : 'Enregistré. Sauvegarde automatique désactivée.';
    toast(r.mdp_efface ? `${quand} Adresse ou utilisateur Nextcloud changé : ressaisissez le mot de passe d'application.` : quand, null, !!r.mdp_efface);
  } catch (e) { toast(e.message, null, true); }
}

// ---------- Événements ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a');
  if (!t) return;
  const d = t.dataset;
  if (d.themeChoix) {
    window.congeloTheme?.set(d.themeChoix);
    document.querySelectorAll('[data-theme-choix]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeChoix === d.themeChoix)));
    return;
  }
  if (d.histtab) { ui.histTab = d.histtab; window.scrollTo(0, 0); viewHistorique(); return; }
  if (d.bilanmois) { ui.bilanMois = Number(d.bilanmois); viewBilan(); return; }
  if (d.regtab) { ui.regTab = d.regtab; window.scrollTo(0, 0); viewReglages(); return; }
  if (d.view) { ui.view = d.view; ui.search = ''; window.scrollTo(0, 0); render(); return; }
  if (d.tile) {
    if (isDesk()) { ui.tile = ui.tile === d.tile ? null : d.tile; viewStock(); } else openAlert(d.tile);
    return;
  }
  if (d.cat !== undefined && !t.closest('.sheet')) { ui.cat = d.cat ? Number(d.cat) : null; viewStock(); return; }
  if (d.lieu !== undefined && !t.closest('.sheet')) { ui.lieu = d.lieu ? Number(d.lieu) : null; viewStock(); return; }
  if (d.invlieu) { ui.invLieu = Number(d.invlieu); viewInventaire(); return; }
  if (d.hcat !== undefined) { ui.histCat = d.hcat ? Number(d.hcat) : null; ui.histPage = 0; viewHistorique(); return; }
  if (d.hmotif !== undefined) { ui.histMotif = d.hmotif || null; ui.histPage = 0; viewHistorique(); return; }
  if (d.histpage !== undefined) { ui.histPage = Number(d.histpage); window.scrollTo(0, 0); viewHistorique(); return; }
  if (d.invcat) { ui.invCat = Number(d.invcat); viewInventaire(); return; }
  if (d.sort) { ui.sort = { col: d.sort, dir: ui.sort.col === d.sort ? -ui.sort.dir : 1 }; viewStock(); return; }
  if ((d.item || d.out) && t.closest('.row')?.dataset.justSwiped) { delete t.closest('.row').dataset.justSwiped; return; }
  if (d.item && !t.closest('.sheet')) {
    openItem(Number(d.item));
    return;
  }
  if (d.course) { const c = listeCourses().find((x) => x.id === Number(d.course)); if (c) cocherCourse(c.id, c.etat !== 'caddie'); return; }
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
  if (d.hsuppr) {
    act('POST', `/api/archives/${d.hsuppr}/supprimer`, {}, `Supprimé de l'historique : ${d.nom}`).then(() => viewHistorique()).catch(() => {});
    return;
  }
  if (d.lieuretirer) {
    const nom = lieuNom(Number(d.lieuretirer));
    act('POST', `/api/congelateurs/${d.lieuretirer}/retirer`, {}, `Congélateur retiré : ${nom}`).catch(() => {});
    return;
  }
  if (d.raz) {
    const ok = await confirmDialog("Remettre l'appli à zéro ? Le congélateur et tout l'historique seront vidés pour tout le foyer. Les réglages sont gardés. Une sauvegarde est faite juste avant : vous pourrez revenir en arrière en la restaurant.", 'Tout effacer');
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
      ui.view = 'inventaire'; ui.invCat = S.categories[0].id; render(); break;
    case 'inv-catok': act('POST', '/api/inventaire/categorie-ok', { categorie_id: ui.invCat || S.categories[0].id, congelateur_id: plusieursLieux() ? ui.invLieu : undefined }, 'Catégorie vérifiée').catch(() => {}); break;
    case 'inv-oublie': ui.addDate = ui.addDate || null; openAdd({ inventaire: true, etat: { lieu: ui.invLieu ?? undefined } }); break;
    case 'inv-finish': invFinish(); break;
    case 'print': printSheet(); break;
    case 'save-alertes': saveAlertes(); break;
    case 'save-backup': saveBackup(); break;
    case 'backup-now':
      t.disabled = true;
      try { const r = await api('POST', '/api/sauvegardes/maintenant', undefined, { timeout: TIMEOUT_LONG_MS }); await refresh(); toast(`Sauvegarde : local ${r.local ?? '—'}${r.nextcloud ? ` · Nextcloud ${r.nextcloud}` : ''}`, null, r.local !== 'ok' && r.local !== null); } catch (err) { toast(err.message, null, true); }
      if (ui.view === 'reglages') viewReglages();
      break;
    case 'copie': // le navigateur télécharge le fichier ; le journal se met à jour juste après
      setTimeout(() => { if (ui.view === 'reglages') viewReglages(); }, 2500);
      break;
    case 'nc-test':
      t.disabled = true;
      try { const r = await api('POST', '/api/sauvegardes/tester-nextcloud', undefined, { timeout: TIMEOUT_LONG_MS }); toast(`✔ ${r.message}`); } catch (err) { toast(err.message, null, true); }
      if (ui.view === 'reglages') viewReglages(); // le voyant se met à jour
      break;
    default:
  }
});

// Courses sur PC : ajout au clavier, coche et quantité dans le tableau.
document.addEventListener('submit', async (e) => {
  if (e.target.dataset.form !== 'course-pc') return;
  e.preventDefault();
  const f = e.target;
  const nom = f.nom.value.trim();
  if (!nom) return;
  try {
    await ajouterAuxCourses({ produit: nom.charAt(0).toUpperCase() + nom.slice(1), ...versCourse(lireRubrique(f.cat.value)) });
    $('[data-form="course-pc"] input[name="nom"]')?.focus();
  } catch { /* message déjà affiché */ }
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset ?? {};
  if (d.coche) cocherCourse(Number(d.coche), e.target.checked);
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
  act('PATCH', `/api/items/${id}`, { [field]: value }, 'Modifié').catch(() => refresh());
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
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#sheet-root .sheet')) refresh(); });
// Mémorise les sections ouvertes (l'événement toggle ne remonte pas : capture).
document.addEventListener('toggle', (e) => {
  const k = e.target.dataset?.keep;
  if (k) (e.target.open ? ui.ouverts.add(k) : ui.ouverts.delete(k));
}, true);
// Rafraîchissement auto : pas dans Réglages, pour ne pas effacer une saisie en cours.
// Pendant les courses, la liste se synchronise toutes les 5 s (deux personnes dans le magasin) ; sinon toutes les 30 s.
setInterval(() => { if (!document.hidden && ui.view === 'courses') syncCourses(); }, 5000);
window.addEventListener('online', () => { if (coursesEnAttente().length) envoyerAttente(); });
setInterval(() => { if (!document.hidden && ui.view !== 'reglages' && ui.view !== 'courses' && !$('#sheet-root .sheet') && !document.activeElement?.matches('input, select')) refresh(); }, 30000);
matchMedia('(min-width: 1024px)').addEventListener('change', render);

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
