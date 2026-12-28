// Lire une liste tranquillement : le rafraîchissement automatique ne fait jamais bouger l'écran (D-048).
// Longues listes simulées (aucune écriture en base), sur tous les écrans, dans tous les formats.
import { test, expect } from '@playwright/test';

const PARTIES = ['Mes congélateurs', 'Durées de conservation', 'Rappels', 'Sauvegardes', 'Apparence'];
const estPc = (page) => page.evaluate(() => matchMedia('(min-width: 1024px) and (pointer: fine)').matches);

/** Le serveur répond avec de longues listes. `sim.change()` : un autre téléphone vient de modifier quelque chose. */
async function simuler(page, { verification = false } = {}) {
  const sim = { version: 0, etats: 0, enPlus: 0, coupe: false, change() { this.version += 1; } };
  const jour = '2026-01-15';
  const items = () => Array.from({ length: 60 + sim.enPlus }, (_, n) => n - sim.enPlus).map((k) => ({ id: 9000 + k, produit: k < 0 ? `Ajout ${k}` : `Produit ${String(k).padStart(2, '0')}`, categorie_id: 1 + (Math.max(0, k) % 3), quantite: 1 + (k === 59 ? sim.version : 0), poids_g: null, surgele_mois: null,
    prolongation_mois: 0, congele_le: jour, congelateur_id: 1, date_limite: '2027-06-01', jours_restants: 200, statut: ['depasse', 'bientot', 'ok'][Math.max(0, Math.floor(k / 20))], duree_mois: 6, duree_source: 'categorie', verifie_le: null }));
  const courses = () => Array.from({ length: 50 + sim.enPlus }, (_, n) => n - sim.enPlus).map((k) => ({ id: 8000 + k, produit: k < 0 ? `Ajout ${k}` : `Article ${String(k).padStart(2, '0')}`, categorie_id: null, rayon: ['fruits_legumes', 'boulangerie', 'cremerie'][Math.max(0, k) % 3], quantite: 1 + (k === 49 ? sim.version : 0), etat: k > 40 ? 'caddie' : 'a_acheter', garder: 0, au_congelateur: null }));
  await page.route('**/api/state', async (r) => {
    if (sim.coupe === 'tout') return r.abort();
    const s = await (await r.fetch()).json();
    sim.etats += 1;
    s.stock = items();
    s.courses = { ...s.courses, liste: courses(), suggestions: [], caddie: 9 };
    s.sauvegarde = { alerte: false, message: null, derniere: null };
    s.inventaire = verification ? { enCours: { id: 1, debut: '2026-12-01T10:00:00' }, dernier: null, rappel: false, progression: { faits: 0, total: 60 }, ecarts: [] } : { enCours: null, dernier: null, rappel: false, progression: null, ecarts: [] };
    if (verification) for (const i of s.stock) i.categorie_id = 1;
    return r.fulfill({ json: s });
  });
  await page.route('**/api/courses', async (r) => {
    if (r.request().method() !== 'GET') return r.continue();
    const c = await (await r.fetch()).json();
    return r.fulfill({ json: { ...c, liste: courses(), suggestions: [], caddie: 9 } });
  });
  await page.route('**/api/bilan?*', (r) => (sim.coupe ? r.abort() : r.continue()));
  await page.route('**/api/archives?*', (r) => (sim.coupe ? r.abort() : r.fulfill({ json: Array.from({ length: 60 }, (_, k) => ({ id: 7000 + k, produit: `Sortie ${k}`, categorie_id: 1, categorie: 'Légumes', icone: '🥦', quantite: 1 + (k === 59 ? sim.version : 0), poids_g: null, partie: null, congele_le: jour, sorti_le: `2026-12-${String(27 - Math.floor(k / 4)).padStart(2, '0')}T19:00:00`, motif: 'consommé', statut: 'sorti', jours_au_congelateur: 40, congelateur: 'Cuisine' })) })));
  return sim;
}

const nav = async (page, nom) => page.locator((await estPc(page)) ? '.sidebar' : '.bottom-nav').getByRole('button', { name: nom }).click();
const ECRANS = {
  Stock: async () => {},
  Courses: (page) => nav(page, /Courses/),
  Historique: (page) => nav(page, 'Historique'),
  Bilan: async (page) => { await nav(page, 'Historique'); await page.locator('[data-histtab="bilan"]').click(); },
  'Réglages sommaire': (page) => nav(page, 'Réglages'),
  Vérifier: async (page) => { if (await estPc(page)) await nav(page, 'Vérifier'); else await page.locator('#dock').getByRole('button', { name: 'Vérifier le congélateur' }).click(); },
  ...Object.fromEntries(PARTIES.map((p) => [`Réglages ${p}`, async (page) => { await nav(page, 'Réglages'); await page.locator('.reg-menu').getByRole('button', { name: new RegExp(p) }).click(); }])),
};

/** Fait défiler, puis note la position à chaque image affichée. */
async function descendre(page, part) {
  return page.evaluate(async (f) => {
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollTo(0, Math.round(max * f));
    document.querySelectorAll('#dock .chips, .table-cadre').forEach((e) => { e.scrollLeft = 60; });
    await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); });
    const y = scrollY;
    const lire = () => [...document.querySelectorAll('#dock .chips, .table-cadre')].map((e) => Math.round(e.scrollLeft));
    window.suivi = { depart: y, max, cotes: lire(), ys: [] };
    const note = () => { window.suivi.ys.push(Math.round(scrollY)); window.suivi.fin = lire(); window.suivi.id = requestAnimationFrame(note); };
    cancelAnimationFrame(window.suivi.id);
    note();
    addEventListener('scroll', () => window.suivi.ys.push(Math.round(scrollY)));
    return { depart: Math.round(y), max };
  }, part);
}
const bilanSuivi = (page) => page.evaluate(() => { const s = window.suivi; return { depart: Math.round(s.depart), min: Math.min(...s.ys), maxi: Math.max(...s.ys), cotes: s.cotes, fin: s.fin }; });
/** La minuterie (30 s, 5 s aux courses), puis le retour dans l'appli : les deux rafraîchissements automatiques. */
async function rafraichir(page) {
  await page.clock.fastForward(31_000);
  await page.waitForTimeout(150);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

for (const [nom, ouvrir] of Object.entries(ECRANS)) {
  test(`défilement : ${nom} ne remonte pas au rafraîchissement`, async ({ page }) => {
    await page.clock.install();
    const sim = await simuler(page);
    await page.goto('/');
    await expect(page.locator('#view [data-swipe], #view [data-row]').first()).toBeVisible();
    await ouvrir(page);
    await page.waitForLoadState('networkidle');
    if (nom.endsWith('Sauvegardes')) await page.locator('details.bloc').evaluateAll((l) => l.forEach((d) => { d.open = true; }));
    for (const part of [0.5, 1]) {
      for (const cas of ['rien de nouveau', 'changement sur un autre téléphone']) {
        const { depart, max } = await descendre(page, part);
        if (cas !== 'rien de nouveau') sim.change();
        const avant = sim.etats;
        await rafraichir(page);
        await expect.poll(() => sim.etats).toBeGreaterThan(avant);
        await page.waitForTimeout(700);
        const s = await bilanSuivi(page);
        const texte = `${cas}, à ${part * 100} % (${depart} sur ${max} px)`;
        expect.soft(depart - s.min, `${texte} : remontée`).toBeLessThanOrEqual(2);
        expect.soft(s.maxi - depart, `${texte} : descente`).toBeLessThanOrEqual(2);
        expect.soft(s.fin, `${texte} : filtres et tableaux`).toEqual(s.cotes);
      }
    }
  });
}

test('défilement : vérification en cours, la liste ne remonte pas', async ({ page }) => {
  await page.clock.install();
  const sim = await simuler(page, { verification: true });
  await page.goto('/');
  if (await estPc(page)) await nav(page, 'Vérifier'); else await page.locator('#dock').getByRole('button', { name: 'Reprendre' }).click();
  await expect(page.locator('.inv-item').first()).toBeVisible();
  for (const part of [0.5, 1]) {
    const { depart } = await descendre(page, part);
    expect(depart).toBeGreaterThan(300);
    sim.change();
    const avant = sim.etats;
    await rafraichir(page);
    await expect.poll(() => sim.etats).toBeGreaterThan(avant);
    await page.waitForTimeout(700);
    const s = await bilanSuivi(page);
    expect(depart - s.min).toBeLessThanOrEqual(2);
    expect(s.maxi - depart).toBeLessThanOrEqual(2);
  }
});

for (const [nom, ligne] of [['Stock', '9040'], ['Courses', '8038']]) {
  test(`défilement : ${nom}, un ajout au-dessus laisse la ligne lue sous les yeux`, async ({ page }) => {
    await page.clock.install();
    const sim = await simuler(page);
    await page.goto('/');
    await ECRANS[nom](page);
    const lue = page.locator(`#view [data-swipe="${ligne}"], #view [data-row="${ligne}"], #view tr:has([data-coche="${ligne}"])`);
    await lue.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(500);
    const avant = (await lue.boundingBox()).y;
    sim.enPlus = 3;
    await rafraichir(page);
    // L'écran s'est bien mis à jour…
    await expect.poll(() => page.locator('#view [data-swipe], #view [data-row], #view [data-coche]').count()).toBe((nom === 'Stock' ? 60 : 50) + 3);
    // … et la ligne qu'on lisait n'a pas bougé.
    expect(Math.abs((await lue.boundingBox()).y - avant)).toBeLessThanOrEqual(3);
  });
}

for (const onglet of ['Historique', 'Bilan']) {
  test(`défilement : ${onglet}, réseau perdu, la liste reste affichée à sa place`, async ({ page }) => {
    await page.clock.install();
    const sim = await simuler(page);
    await page.goto('/');
    await ECRANS[onglet](page);
    await expect(page.locator(onglet === 'Bilan' ? '[data-bilanmois]' : '#view [data-restore]').first()).toBeVisible();
    const { depart } = await descendre(page, 0.5);
    const contenu = await page.locator('#view').innerText();
    for (const coupe of ['liste', 'tout']) { // seule la liste échoue, puis plus rien ne répond
      sim.coupe = coupe;
      await rafraichir(page);
      await expect(page.locator('#net-status')).toBeVisible();
      await page.waitForTimeout(300);
      expect(Math.abs((await bilanSuivi(page)).min - depart)).toBeLessThanOrEqual(2);
      expect(await page.locator('#view').innerText()).toBe(contenu);
    }
    sim.coupe = false;
    await rafraichir(page);
    await expect(page.locator('#net-status')).toBeHidden();
    expect(Math.abs(await page.evaluate(() => scrollY) - depart)).toBeLessThanOrEqual(2);
  });
}

test('défilement : rien n\'est redessiné sans nouveauté, ni pendant qu\'on fait défiler', async ({ page }) => {
  const sim = await simuler(page);
  await page.goto('/');
  const premiere = page.locator('#view [data-swipe], #view [data-row]').first();
  await expect(premiere).toBeVisible();
  await premiere.evaluate((e) => { e.dataset.temoin = '1'; });
  const revenir = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await revenir();
  await expect.poll(() => sim.etats).toBe(2);
  await page.waitForTimeout(300);
  await expect(page.locator('[data-temoin]')).toHaveCount(1); // rien de neuf : l'écran est resté tel quel
  // Une nouveauté arrive pendant que la liste défile : elle attend que la liste s'arrête.
  sim.change();
  const pendant = await page.evaluate(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    for (let k = 0; k < 40; k++) { scrollBy(0, 12); await new Promise((ok) => { setTimeout(ok, 30); }); }
    return { temoin: document.querySelectorAll('[data-temoin]').length, y: Math.round(scrollY) };
  });
  expect(pendant.temoin).toBe(1);
  await expect(page.locator('[data-temoin]')).toHaveCount(0); // puis elle s'affiche
  expect(Math.abs(await page.evaluate(() => scrollY) - pendant.y)).toBeLessThanOrEqual(2);
});
