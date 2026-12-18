// Parcours smartphone (Android 360×800, iPhone 390×844) : d'une main, au pouce.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'pc', 'parcours smartphone');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mon congélateur' })).toBeVisible();
});

const sheet = (page) => page.locator('#sheet-root .sheet');
const toast = (page) => page.locator('#toast');
const unique = (info, base) => `${base} ${info.project.name} ${Date.now() % 100000}`;

async function addOther(page, name) {
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(sheet(page)).toHaveCount(0);
}

/** « Vérifier » est dans la zone pouce de l'écran Stock (la barre du bas a laissé sa place à « Courses »). */
async function ouvrirVerifier(page) {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click();
  await page.locator('#dock').getByRole('button', { name: 'Vérifier le congélateur' }).click();
}

const row = (page, name) => page.locator('button.row-main', { has: page.locator('.name', { hasText: name }) });

test('ajout : « + », choisir le produit (rien n\'est ajouté), puis « Ajouter » valide', async ({ page }) => {
  await page.getByRole('button', { name: 'Ajouter un produit' }).click(); // touche 1
  const go = sheet(page).locator('[data-a="go"]');
  await expect(go).toBeDisabled();
  await expect(go).toHaveText('Choisissez un produit');
  await sheet(page).locator('[data-p="Petits pois"]').click(); // touche 2 : choix seulement
  await expect(sheet(page).locator('[data-p="Petits pois"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(toast(page)).not.toContainText('Ajouté');
  // On peut changer d'avis : un autre produit remplace le choix.
  await sheet(page).locator('[data-p="Brocolis"]').click();
  await sheet(page).locator('[data-p="Petits pois"]').click();
  await expect(sheet(page).locator('[data-p="Brocolis"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(go).toHaveText(/Ajouter Petits pois \(1 portion\)/);
  const box = await go.boundingBox();
  expect(box.y + box.height / 2, 'bouton de validation au pouce').toBeGreaterThan(page.viewportSize().height / 2);
  await go.click(); // touche 3 : validation
  await expect(toast(page)).toContainText('Ajouté : Petits pois');
  await expect(toast(page).getByRole('button', { name: 'Annuler' })).toBeVisible();
  // Le panneau se ferme tout seul : aucune touche de plus n'est nécessaire.
  await expect(sheet(page)).toHaveCount(0, { timeout: 11000 });
  await expect(row(page, 'Petits pois').first()).toContainText('portion');
});

test('accueil lisible : résumé, sections par urgence, portions et délai en clair', async ({ page }, info) => {
  const name = unique(info, 'Lisible');
  await addOther(page, name);
  await expect(page.locator('.resume')).toContainText('au congélateur');
  // Un produit congelé aujourd'hui est rangé dans « Tranquille ».
  const section = page.locator('.section-title.ok');
  await expect(section).toContainText('Tranquille');
  await expect(row(page, name)).toContainText('1 portion');
  await expect(row(page, name)).toContainText(/encore \d+ (jours|mois)/);
  // Le bouton « Sortir 1 » est visible sur la ligne : pas besoin de connaître le geste.
  const li = page.locator('.row-wrap', { has: row(page, name) });
  await li.getByRole('button', { name: `Sortir 1 portion : ${name}` }).click();
  await expect(toast(page)).toContainText(`Sorti : 1 × ${name}`);
  await expect(row(page, name)).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, name)).toHaveCount(1);
});

test('ajout de plusieurs portions d\'un coup, sans touche de plus pour 1 portion', async ({ page }, info) => {
  const name = unique(info, 'Lot');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await expect(sheet(page).locator('.stepper .v')).toHaveText('1 portion');
  await sheet(page).getByRole('button', { name: 'Une portion de plus' }).click();
  await sheet(page).getByRole('button', { name: 'Une portion de plus' }).click();
  await expect(sheet(page).locator('.stepper .v')).toHaveText('3 portions');
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : 3 × ${name}`);
  // Après l'ajout, le compteur revient à 1.
  await expect(sheet(page).locator('.stepper .v')).toHaveText('1 portion');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(row(page, name)).toContainText('3 portions');
});

test('fiche produit : 4 actions claires, sans doublon', async ({ page }, info) => {
  const name = unique(info, 'Fiche');
  await addOther(page, name);
  await row(page, name).click();
  const actions = sheet(page).locator('.actions-col > button');
  await expect(actions).toHaveText([/Sortir du congélateur/, /Garder 1 mois de plus/, /Jeter/]);
  await expect(sheet(page)).toContainText('à manger avant le');
  await sheet(page).getByRole('button', { name: /Garder 1 mois de plus/ }).click();
  await expect(toast(page)).toContainText(`${name} : gardé 1 mois de plus`);
  await expect(sheet(page)).toContainText('déjà gardé 1 mois de plus');
});

test('smartphone : pas de bouton réservé au PC (impression, export)', async ({ page }) => {
  await ouvrirVerifier(page);
  await expect(page.getByRole('heading', { name: 'Contenu par catégorie' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Imprimer/ })).toBeHidden();
  await expect(page.getByRole('link', { name: /Export CSV/ })).toBeHidden();
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('heading', { name: 'Conservation' })).toBeVisible();
  await expect(page.getByRole('link', { name: /CSV/ })).toBeHidden();
});

test('réglages : taille de la base et entretien automatique affichés', async ({ page }) => {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('tab', { name: /Sauvegardes/ }).click();
  const info = page.locator('[data-info="base"]');
  await expect(info).toContainText(/Base : \d/);
  await expect(info).toContainText('gardées pour toujours');
  await expect(info).toContainText('Entretien automatique chaque semaine');
});

const CONTROLS = 'button:visible, a:visible, input:visible, select:visible, summary:visible';

/** Commandes de #app situées dans la moitié haute (hors lignes du stock, qui défilent). */
async function controlsInTopHalf(page) {
  const { height } = page.viewportSize();
  const controls = page.locator('#app').locator(CONTROLS);
  const out = [];
  for (let i = 0, n = await controls.count(); i < n; i++) {
    const el = controls.nth(i);
    if (await el.evaluate((e) => !!e.closest('.list'))) continue;
    const box = await el.boundingBox();
    if (box && box.y + box.height / 2 < height / 2) out.push(`${(await el.innerText()).trim() || await el.getAttribute('aria-label')} (y=${Math.round(box.y)})`);
  }
  return out;
}

/** Cibles de moins de 48 × 48 px. */
async function smallTargets(page, root = '#app') {
  const controls = page.locator(root).locator(CONTROLS);
  const out = [];
  for (let i = 0, n = await controls.count(); i < n; i++) {
    const el = controls.nth(i);
    const box = await el.boundingBox();
    if (!box || box.width === 0) continue;
    if (box.width < 47.5 || box.height < 47.5) {
      const label = (await el.innerText().catch(() => '')).trim() || await el.getAttribute('aria-label') || await el.getAttribute('id') || await el.evaluate((e) => e.outerHTML.slice(0, 60));
      out.push(`${label} ${Math.round(box.width)}×${Math.round(box.height)}`);
    }
  }
  return out;
}

test('pouce d\'abord : toutes les commandes sont dans la moitié basse', async ({ page }, info) => {
  await addOther(page, unique(info, 'Pouce'));
  expect(await page.locator('#app').locator(CONTROLS).count()).toBeGreaterThan(5);
  expect(await controlsInTopHalf(page), 'commandes dans la moitié haute de l\'écran').toEqual([]);
});

test('cibles d\'au moins 48 px sur tous les écrans', async ({ page }, info) => {
  const name = unique(info, 'Cible');
  await addOther(page, name);
  const petites = {};
  const collect = async (ecran, root) => { const s = await smallTargets(page, root); if (s.length) petites[ecran] = s; };

  await collect('stock', '#app');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await collect('panneau ajout', '#sheet-root');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await row(page, name).click();
  await sheet(page).locator('summary').click(); // dépliage « Corriger »
  await collect('panneau produit', '#sheet-root');
  await page.keyboard.press('Escape');
  for (const v of ['Courses', 'Historique', 'Réglages']) {
    await page.locator('.bottom-nav').getByRole('button', { name: new RegExp(v) }).click();
    await page.waitForLoadState('networkidle');
    await collect(v, '#app');
  }
  await ouvrirVerifier(page);
  await page.waitForLoadState('networkidle');
  await collect('Vérifier', '#app');
  expect(petites, 'cibles de moins de 48 px').toEqual({});
});

test('bandeau (inventaire en cours) : dans la zone pouce, pas en haut', async ({ page, request }) => {
  const H = { 'x-device-id': 'e2e-bandeau' };
  await request.post('/api/inventaire/demarrer', { headers: H, data: {} });
  try {
    await page.reload();
    const banner = page.locator('.banner', { hasText: 'Vérification en cours' });
    await expect(banner).toBeVisible();
    await expect(page.locator('#dock .banner')).toHaveCount(1);
    expect(await controlsInTopHalf(page)).toEqual([]);
    const box = await banner.getByRole('button', { name: 'Reprendre' }).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(48);
  } finally {
    await request.post('/api/inventaire/terminer', { headers: H, data: {} });
  }
});

test('panneau ouvert : le message « Annuler » reste en bas sans cacher les boutons', async ({ page }) => {
  const { height } = page.viewportSize();
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('button', { name: 'Carottes' }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText('Ajouté : Carottes');
  const t = await toast(page).boundingBox();
  expect(t.y + t.height / 2).toBeGreaterThan(height / 2);
  // Avec beaucoup de produits habituels, le panneau défile : « Terminé » doit rester atteignable au-dessus du message.
  await sheet(page).evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const done = await sheet(page).getByRole('button', { name: 'Terminé' }).boundingBox();
  expect(done.y + done.height, 'le message ne recouvre pas « Terminé »').toBeLessThanOrEqual(t.y);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
});

test('sortie en 1 geste (balayage), sans confirmation, puis « Annuler »', async ({ page }, info) => {
  const name = unique(info, 'Balayage');
  await addOther(page, name);
  const r = row(page, name);
  await r.scrollIntoViewIfNeeded();
  const box = await r.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 80, y, { steps: 4 });
  await page.mouse.move(box.x + 20, y, { steps: 6 });
  await page.mouse.up();

  await expect(toast(page)).toContainText(`Sorti : 1 × ${name}`);
  await expect(page.locator('dialog')).toHaveCount(0); // pas de boîte de confirmation
  await expect(row(page, name)).toHaveCount(0);

  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(toast(page)).toContainText(`Annulé : Sorti ${name}`);
  await expect(row(page, name)).toHaveCount(1);
});

test('perte du réseau : message clair, la saisie en cours reste ouverte', async ({ page }) => {
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await page.route('**/api/items', (route) => route.abort('internetdisconnected'));
  await sheet(page).getByRole('button', { name: 'Épinards' }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText('Pas de connexion au serveur');
  await expect(page.locator('#net-status')).toBeVisible();
  await expect(sheet(page)).toBeVisible(); // rien n'est perdu : on peut réessayer
  await page.unroute('**/api/items');
  // Le choix est resté : il suffit de valider à nouveau.
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText('Ajouté : Épinards');
  await expect(page.locator('#net-status')).toBeHidden();
});

test('inventaire : une touche par produit, puis résumé', async ({ page }, info) => {
  await addOther(page, unique(info, 'Inventaire'));
  await ouvrirVerifier(page);
  await page.getByRole('button', { name: /Commencer la vérification/ }).click();
  await expect(page.getByText('Vérification en cours')).toBeVisible();

  const present = page.getByRole('button', { name: 'Présent' }).first();
  await present.click();
  await expect(toast(page)).toContainText('Présent :');
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(sheet(page).getByRole('heading', { name: /Vérification terminée/ })).toBeVisible();
  await expect(sheet(page)).toContainText('vérifiés');
  await sheet(page).getByRole('button', { name: 'Fermer' }).click();
});

test('date précise : le choix reste ouvert jusqu\'à « Utiliser »', async ({ page }, info) => {
  const name = unique(info, 'Datée');
  const iso = '2026-03-15';
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('button', { name: /Congelé aujourd'hui/ }).click();
  await expect(sheet(page).getByRole('heading', { name: 'Date de congélation' })).toBeVisible();
  const use = sheet(page).locator('[data-a="use"]');
  await expect(use).toBeDisabled();

  // Un changement de champ (comme Safari qui préremplit la date) ne ferme rien.
  await sheet(page).getByLabel('Choisir un mois').fill('2026-02');
  await expect(sheet(page).getByRole('heading', { name: 'Date de congélation' })).toBeVisible();
  await expect(use).toContainText('1 févr. 2026');
  await sheet(page).getByLabel('ou une date précise').fill(iso);
  await expect(sheet(page).getByRole('heading', { name: 'Date de congélation' })).toBeVisible();
  await expect(use).toContainText('15 mars 2026');
  const box = await use.boundingBox();
  expect(box.y + box.height / 2).toBeGreaterThan(page.viewportSize().height / 2); // au pouce

  await use.click();
  await expect(sheet(page).getByRole('button', { name: /Congelé le 15 mars 2026/ })).toBeVisible();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await row(page, name).click();
  await expect(sheet(page)).toContainText('Congelé le 15 mars 2026');
});

test('historique : « Supprimer » efface la ligne sans remettre le produit, et s\'annule', async ({ page }, info) => {
  const name = unique(info, 'Erreur');
  await addOther(page, name);
  await page.locator('.row-wrap', { has: row(page, name) }).getByRole('button', { name: `Sortir 1 portion : ${name}` }).click();
  await expect(row(page, name)).toHaveCount(0);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Historique' }).click();
  const ligne = page.locator('.hist-row', { hasText: name });
  await expect(ligne).toHaveCount(1);
  await ligne.getByRole('button', { name: `Supprimer de l'historique : ${name}` }).click();
  await expect(toast(page)).toContainText(`Supprimé de l'historique : ${name}`);
  await expect(page.locator('dialog')).toHaveCount(0); // pas de confirmation : « Annuler » suffit
  await expect(page.locator('.hist-row', { hasText: name })).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.hist-row', { hasText: name })).toHaveCount(1);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click();
  await expect(row(page, name)).toHaveCount(0); // le produit n'est jamais revenu au congélateur
});

test('remise à zéro : demande une confirmation, « Annuler » n\'efface rien', async ({ page }, info) => {
  const name = unique(info, 'Garde');
  await addOther(page, name);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('tab', { name: /Sauvegardes/ }).click();
  await page.getByRole('button', { name: /Remettre l'appli à zéro/ }).click();
  const d = page.locator('dialog.confirm');
  await expect(d).toContainText('Une sauvegarde est faite juste avant');
  await d.getByRole('button', { name: 'Annuler' }).click();
  await expect(d).toHaveCount(0);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click();
  await expect(row(page, name)).toHaveCount(1);
});

test('réglages : l\'onglet Sauvegardes reste affiché, la saisie n\'est pas effacée', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  const onglet = page.getByRole('tab', { name: /Sauvegardes/ });
  await onglet.click();
  await expect(onglet).toHaveAttribute('aria-selected', 'true');
  await page.locator('#lkeep').fill('42');
  await page.locator('#lkeep').blur();
  await page.clock.runFor(65_000); // deux rafraîchissements automatiques
  await expect(onglet).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#lkeep')).toHaveValue('42');
  // Un rafraîchissement réel (retour dans l'appli) garde aussi l'onglet.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('[data-info="base"]')).toBeVisible();
  await expect(onglet).toHaveAttribute('aria-selected', 'true');
});

test('thème : Auto / Clair / Sombre, gardé après rechargement', async ({ page }) => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const fond = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('button', { name: /Auto/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await theme()).toBe('light');
  await page.getByRole('button', { name: /Sombre/ }).click();
  expect(await theme()).toBe('dark');
  expect(await fond()).toBe('rgb(15, 23, 32)');
  await page.reload();
  expect(await theme()).toBe('dark'); // gardé sur l'appareil, appliqué avant l'affichage
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('button', { name: /Sombre/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Clair/ }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await theme()).toBe('light'); // « Clair » ignore le réglage du téléphone
  await page.getByRole('button', { name: /Auto/ }).click();
  expect(await theme()).toBe('dark'); // « Auto » suit le téléphone
});

test('vérifier le congélateur : l\'écran explique à quoi ça sert', async ({ page }) => {
  await ouvrirVerifier(page);
  await expect(page.getByRole('heading', { name: 'Vérifier le congélateur' })).toBeVisible();
  await expect(page.locator('.explain')).toContainText('À quoi ça sert ?');
  await expect(page.locator('.explain')).toContainText('Il y est');
  await expect(page.locator('#dock').getByRole('button', { name: /Commencer la vérification/ })).toBeVisible();
});

test('poids par paquet : 500 g puis 200 g du même produit, deux lignes', async ({ page }, info) => {
  const name = unique(info, 'Hachée');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  const go = sheet(page).locator('[data-a="go"]');
  await expect(go).toContainText('(1 portion)'); // sans poids par défaut
  await sheet(page).getByRole('button', { name: '500 g', exact: true }).click();
  await expect(go).toContainText('(1 portion de 500 g)');
  await go.click();
  await expect(toast(page)).toContainText(`Ajouté : ${name} (500 g)`);
  // Le produit reste choisi : on change juste le poids pour le 2e paquet.
  await sheet(page).getByRole('button', { name: 'Autre…' }).click();
  await sheet(page).getByRole('spinbutton', { name: 'Autre poids en grammes' }).fill('750');
  await expect(go).toContainText('(1 portion de 750 g)');
  await go.click();
  await expect(toast(page)).toContainText(`Ajouté : ${name} (750 g)`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(row(page, name)).toHaveCount(2);
  await expect(row(page, name).filter({ hasText: '1 portion de 500 g' })).toHaveCount(1);
  await expect(row(page, name).filter({ hasText: '1 portion de 750 g' })).toHaveCount(1);
});

// ---------- Plusieurs congélateurs (D-026) ----------
const dock = (page) => page.locator('#dock');

test('congélateurs : ajout dans le Garage (toujours 3 touches), lieu affiché, filtre, choix gardé', async ({ page }, info) => {
  const name = unique(info, 'Lieu');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  const lieux = sheet(page).getByRole('group', { name: 'Dans quel congélateur' });
  await expect(lieux.getByRole('button')).toHaveText(['📍 Cuisine', '📍 Garage', '📍 Cellier']);
  await expect(lieux.getByRole('button', { name: /Cuisine/ })).toHaveAttribute('aria-pressed', 'true'); // déjà choisi
  await lieux.getByRole('button', { name: /Garage/ }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await expect(sheet(page).locator('[data-a="go"]')).toContainText('· Garage');
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name} · Garage`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(row(page, name)).toContainText('📍 Garage');

  // Le Garage reste choisi pour le prochain ajout sur ce téléphone.
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await expect(sheet(page).getByRole('group', { name: 'Dans quel congélateur' }).getByRole('button', { name: /Garage/ })).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();

  // Filtre par congélateur, en bas.
  await dock(page).getByRole('button', { name: 'Cellier', exact: true }).click();
  await expect(row(page, name)).toHaveCount(0);
  await dock(page).getByRole('button', { name: 'Garage', exact: true }).click();
  await expect(row(page, name)).toHaveCount(1);
  await dock(page).getByRole('button', { name: '📍 Tous' }).click();
  await page.evaluate(() => localStorage.removeItem('congelo.congelateur'));
});

test('congélateurs : déplacer depuis la fiche produit, puis « Annuler »', async ({ page }, info) => {
  const name = unique(info, 'Bouge');
  await addOther(page, name); // Cuisine par défaut
  await row(page, name).click();
  await expect(sheet(page)).toContainText('Rangé dans : Cuisine');
  await sheet(page).locator('.deplacer').getByRole('button', { name: /Cellier/ }).click();
  await expect(toast(page)).toContainText(`${name} → Cellier`);
  await expect(row(page, name)).toContainText('📍 Cellier');
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, name)).toContainText('📍 Cuisine');
});

test('congélateurs : en créer un, le renommer, le retirer (Réglages)', async ({ page }, info) => {
  const nom = `Coffre ${info.project.name}`;
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('textbox', { name: 'Nom du nouveau congélateur' }).fill(nom);
  await page.getByRole('button', { name: '＋ Ajouter' }).click();
  await expect(toast(page)).toContainText(`Congélateur ajouté : ${nom}`);
  const champ = page.getByRole('textbox', { name: `Nom du congélateur ${nom}` });
  await champ.fill(`${nom} cave`);
  await champ.press('Enter');
  await expect(toast(page)).toContainText(`Renommé : ${nom} cave`);
  const ligne = page.locator('.lieu-row', { has: page.locator(`input[value="${nom} cave"]`) });
  await ligne.getByRole('button', { name: 'Retirer' }).click();
  await expect(toast(page)).toContainText(`Congélateur retiré : ${nom} cave`);
  await expect(page.locator(`input[value="${nom} cave"]`)).toHaveCount(0);
  // Un congélateur qui contient des produits ne se retire pas.
  await expect(page.locator('.lieu-row', { has: page.locator('input[value="Cuisine"]') }).getByRole('button', { name: 'Retirer' })).toBeDisabled();
});

test('vérifier : un congélateur à la fois', async ({ page }, info) => {
  const g = unique(info, 'VerifGarage');
  const c = unique(info, 'VerifCuisine');
  await addOther(page, c);
  await page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: g, categorie_id: 1, congelateur_id: 2 } });
  await ouvrirVerifier(page);
  await dock(page).getByRole('button', { name: /Commencer la vérification/ }).click();
  const choix = dock(page).getByRole('group', { name: 'Congélateur vérifié' });
  await choix.getByRole('button', { name: /Garage/ }).click();
  await dock(page).locator('.cat-tab').first().click();
  await expect(page.locator('.inv-item', { hasText: g })).toHaveCount(1);
  await expect(page.locator('.inv-item', { hasText: c })).toHaveCount(0);
  await choix.getByRole('button', { name: /Cuisine/ }).click();
  await expect(page.locator('.inv-item', { hasText: c })).toHaveCount(1);
  await expect(page.locator('.inv-item', { hasText: g })).toHaveCount(0);
  await dock(page).getByRole('button', { name: 'Terminer' }).click();
  await sheet(page).getByRole('button', { name: 'Fermer' }).click();
});

test('sortir une partie : 200 g d\'un sachet de 500 g, il reste 300 g, puis « Annuler »', async ({ page }, info) => {
  const name = unique(info, 'Frites part');
  await page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: name, categorie_id: 1, poids_g: 500 } });
  await page.reload();
  await row(page, name).click();
  await sheet(page).getByRole('button', { name: /Sortir une partie du paquet/ }).click();
  await sheet(page).getByRole('group', { name: 'Quantité sortie' }).getByRole('button', { name: '200 g' }).click();
  await expect(toast(page)).toContainText(`Sorti : 200 g de ${name} · reste 300 g`);
  await expect(sheet(page)).toContainText('1 portion de 300 g'); // la fiche montre le paquet entamé
  await page.keyboard.press('Escape');
  await expect(row(page, name)).toContainText('1 portion de 300 g');
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, name)).toContainText('1 portion de 500 g');
  // Sans poids connu, le bouton n'apparaît pas.
  const sans = unique(info, 'Sans poids part');
  await addOther(page, sans);
  await row(page, sans).click();
  await expect(sheet(page).getByRole('button', { name: /Sortir une partie/ })).toHaveCount(0);
});

test('durée conseillée : affichée dès le choix du produit, sans rien saisir', async ({ page }) => {
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).locator('.cat-tab', { hasText: 'Viandes' }).click();
  await sheet(page).locator('[data-p="Steak haché"]').click();
  await expect(sheet(page).locator('.garde-btn')).toContainText('Se garde 3 mois au congélateur');
  await expect(sheet(page).locator('.garde-btn')).toContainText('FoodSafety.gov');
  await sheet(page).locator('.cat-tab', { hasText: 'Légumes' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill('Frites maison');
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await expect(sheet(page).locator('.garde-btn')).toContainText('durée des légumes'); // pas de source : durée de la catégorie
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
});

test('sauvegardes : voyant rouge avec explication, aide Nextcloud pas à pas', async ({ page }) => {
  await page.goto('/');
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  const sauv = page.locator('#view');
  await page.getByRole('tab', { name: /Sauvegardes/ }).click();
  await expect(sauv.locator('[data-voyant="local"] .led')).toBeVisible();
  await expect(sauv.locator('[data-voyant="nextcloud"]')).toHaveCount(0); // désactivée : pas de voyant
  // Activer Nextcloud vers une adresse où rien ne répond : voyant rouge et explication.
  await sauv.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' }).check();
  await page.locator('#nc-url').fill('http://127.0.0.1:9');
  await page.locator('#nc-user').fill('yann');
  await page.locator('#nc-pass').fill('pas-le-bon');
  await sauv.getByRole('button', { name: 'Enregistrer' }).click();
  const v = sauv.locator('[data-voyant="nextcloud"]');
  await expect(v).toHaveClass(/echec/, { timeout: 15_000 });
  await expect(v).toContainText('Nextcloud : problème');
  await expect(v).toContainText('injoignable');
  await expect(page.getByRole('tab', { name: /Sauvegardes/ }).locator('.led.echec')).toBeVisible(); // visible sur l'onglet, même depuis « Général »
  // L'aide s'ouvre et explique le mot de passe d'application.
  await sauv.getByText('Comment paramétrer la sauvegarde Nextcloud').click();
  await expect(sauv.locator('details.aide')).toContainText("Créer un nouveau mot de passe d'application");
  await expect(sauv.locator('details.aide')).toContainText('double authentification');
});

test('réglages : onglets Général / Sauvegardes dans la zone pouce', async ({ page }) => {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  const tabs = page.locator('#dock .reg-tabs');
  await expect(tabs).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Conservation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Restaurer' })).toHaveCount(0);
  await page.getByRole('tab', { name: /Sauvegardes/ }).click();
  await expect(page.getByRole('heading', { name: 'Restaurer' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Conservation' })).toHaveCount(0);
  const box = await tabs.boundingBox();
  expect(box.y).toBeGreaterThan(page.viewportSize().height / 2); // en bas, au pouce
});

test('copie sur l\'appareil : télécharger, réimporter, la retrouver dans « Restaurer » et le journal', async ({ page }) => {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('tab', { name: /Sauvegardes/ }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Télécharger une copie/ }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^congelo_[\w-]+\.db\.gz$/);
  const fichier = await dl.path();
  await page.locator('#import-fichier').setInputFiles({ name: 'ma-copie.db.gz', mimeType: 'application/gzip', buffer: (await import('node:fs')).readFileSync(fichier) });
  await expect(toast(page)).toContainText('Copie importée');
  const restaurer = page.locator('[data-sauv="restaurer"]');
  await expect(restaurer.getByRole('heading', { name: /Copies importées/ })).toBeVisible();
  await expect(restaurer).toContainText('ma-copie.db.gz');
  const journal = page.locator('[data-sauv="journal"]');
  await expect(journal).toContainText('Copie importée');
  await expect(journal).toContainText('Copie téléchargée');
  // Un mauvais fichier est refusé, clairement.
  await page.locator('#import-fichier').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('pas une sauvegarde') });
  await expect(toast(page)).toContainText('pas une sauvegarde Congélo');
});

// ---------- Liste de courses (D-032) ----------
const nav = (page, v) => page.locator('.bottom-nav').getByRole('button', { name: new RegExp(v) }).click();
const courseRow = (page, name) => page.locator('[data-course]', { has: page.locator('.name', { hasText: name }) });

test('courses : ajout en une touche, coche « dans le caddie », balayage pour retirer, « Annuler »', async ({ page }, info) => {
  const autre = unique(info, 'Jus');
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await sheet(page).locator('.cat-tab', { hasText: 'Autres' }).click();
  await sheet(page).locator('[data-p="Lait"]').click(); // une touche = ajouté
  await expect(toast(page)).toContainText('Ajouté aux courses : Lait');
  await expect(sheet(page).locator('[data-p="Lait"] .count')).toContainText('✓');
  await sheet(page).getByRole('textbox', { name: 'Autre article' }).fill(autre);
  await sheet(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(toast(page)).toContainText(autre);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();

  await expect(courseRow(page, autre)).toHaveAttribute('aria-pressed', 'false');
  await courseRow(page, autre).click();
  await expect(courseRow(page, autre)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.caddie-titre')).toBeVisible();
  await expect(page.locator('#dock').getByRole('button', { name: /Terminer les courses \(\d+\)/ })).toBeEnabled();
  await courseRow(page, autre).click(); // retour « à acheter »
  await expect(courseRow(page, autre)).toHaveAttribute('aria-pressed', 'false');

  // Balayage vers la gauche : retiré, avec « Annuler ».
  const box = await courseRow(page, autre).boundingBox();
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(toast(page)).toContainText(`Retiré des courses : ${autre}`);
  await expect(courseRow(page, autre)).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(courseRow(page, autre)).toHaveCount(1);
  expect(await controlsInTopHalf(page)).toEqual([]);
});

test('courses : « Terminer » range au congélateur ce qui y va, en une touche', async ({ page, request }, info) => {
  const steak = unique(info, 'Steak courses');
  const H = { 'x-device-id': 'e2e' };
  const r1 = await (await request.post('/api/courses', { headers: H, data: { produit: steak, categorie_id: 3, quantite: 2 } })).json();
  const r2 = await (await request.post('/api/courses', { headers: H, data: { produit: unique(info, 'Lait fin'), categorie_id: null } })).json();
  await nav(page, 'Courses');
  for (const id of [r1.id, r2.id]) await page.locator(`[data-course="${id}"]`).click();
  await page.locator('#dock').getByRole('button', { name: /Terminer les courses/ }).click();
  await expect(sheet(page).locator('.fin-item')).toHaveCount(1); // le lait ne va pas au congélateur
  // Rien n'est coché d'avance : c'est l'utilisateur qui choisit ce qu'il range.
  await expect(sheet(page).locator('.fin-item')).toHaveAttribute('aria-pressed', 'false');
  await expect(sheet(page).getByRole('button', { name: '✓ Terminer les courses' })).toBeVisible();
  await sheet(page).locator('.fin-item').click();
  await expect(sheet(page).locator('.fin-item')).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByRole('button', { name: 'Terminer et ranger 1 produit' }).click();
  await expect(toast(page)).toContainText('Courses terminées : 1 produit rangé');
  await expect(page.locator(`[data-course="${r1.id}"]`)).toHaveCount(0);
  await nav(page, 'Stock');
  await expect(row(page, steak)).toContainText('2 portions');
  // « Annuler » défait tout : le steak quitte le congélateur et revient dans le caddie.
  await page.locator('#dock .undo-chip').click();
  await expect(row(page, steak)).toHaveCount(0);
});

test('courses : le dernier paquet sorti propose « 🛒 Courses » ; les coches sont gardées sans réseau', async ({ page, context }, info) => {
  const name = unique(info, 'Dernier');
  await addOther(page, name);
  await row(page, name).locator('xpath=..').getByRole('button', { name: /Sortir 1/ }).click();
  await expect(toast(page)).toContainText("c'était le dernier");
  await toast(page).getByRole('button', { name: '🛒 Courses' }).click();
  await expect(toast(page)).toContainText(`Ajouté aux courses : ${name}`);
  await nav(page, 'Courses');
  await expect(courseRow(page, name)).toContainText('plus au congélateur');

  // Coupure réseau au magasin : la coche s'affiche et attend.
  await context.setOffline(true);
  await courseRow(page, name).click();
  await expect(courseRow(page, name)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.courses-resume')).toContainText('en attente de réseau');
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('.courses-resume')).not.toContainText('en attente', { timeout: 10_000 });
  // Elle est bien arrivée sur le serveur.
  const l = await (await page.request.get('/api/courses')).json();
  expect(l.liste.find((c) => c.produit === name).etat).toBe('caddie');
});

test('courses : une coche faite sans réseau est abandonnée si la base a été restaurée entre-temps', async ({ page, context }, info) => {
  const name = unique(info, 'Avant restau');
  const H = { 'x-device-id': 'e2e-restau' };
  await page.request.post('/api/courses', { headers: H, data: { produit: name } });
  const b = await (await page.request.post('/api/sauvegardes/maintenant', { headers: H, data: {} })).json();
  await nav(page, 'Courses');
  await expect(courseRow(page, name)).toHaveCount(1, { timeout: 8_000 }); // arrivé par la synchronisation
  await context.setOffline(true);
  await courseRow(page, name).click(); // gardée sur le téléphone
  await expect(page.locator('.courses-resume')).toContainText('en attente de réseau');
  // Pendant ce temps, quelqu'un restaure une sauvegarde depuis un autre appareil.
  expect((await page.request.post('/api/sauvegardes/restaurer', { headers: H, data: { source: 'local', fichier: b.fichier } })).status()).toBe(200);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(toast(page)).toContainText('restaurée', { timeout: 10_000 });
  await expect(page.locator('.courses-resume')).not.toContainText('en attente');
  const l = await (await page.request.get('/api/courses')).json();
  expect(l.liste.find((c) => c.produit === name).etat).toBe('a_acheter'); // la coche n'a pas été appliquée
});

test('courses : une coche refusée par le serveur en panne (erreur 500) est gardée, puis renvoyée', async ({ page }, info) => {
  const name = unique(info, 'Panne');
  await page.request.post('/api/courses', { headers: { 'x-device-id': 'e2e-panne' }, data: { produit: name } });
  await nav(page, 'Courses');
  await expect(courseRow(page, name)).toHaveCount(1, { timeout: 8_000 });
  // Le serveur répond, mais en erreur : la coche ne doit pas disparaître.
  const panne = (route) => (route.request().method() === 'PATCH'
    ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Erreur interne' }) })
    : route.continue());
  await page.route('**/api/courses/*', panne);
  await courseRow(page, name).click();
  await expect(toast(page)).toContainText('gardées sur le téléphone');
  await expect(courseRow(page, name)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.courses-resume')).toContainText('en attente');
  await page.unroute('**/api/courses/*', panne);
  // Le serveur est réparé : la synchronisation (toutes les 5 s) la renvoie.
  await expect(page.locator('.courses-resume')).not.toContainText('en attente', { timeout: 12_000 });
  const l = await (await page.request.get('/api/courses')).json();
  expect(l.liste.find((c) => c.produit === name).etat).toBe('caddie');
});

test('courses : « Tout sorti » propose d\'un coup les produits finis, puis « Annuler »', async ({ page }, info) => {
  const H = { 'x-device-id': 'e2e-tout' };
  const noms = [unique(info, 'Périmé un'), unique(info, 'Périmé deux')];
  for (const produit of noms) await page.request.post('/api/items', { headers: H, data: { produit, categorie_id: 3, congele_le: '2020-01-15' } });
  await page.reload();
  await page.locator('button[data-tile="depasse"]').first().click();
  await sheet(page).getByRole('button', { name: '✔ Tout sorti' }).click();
  await expect(toast(page)).toContainText('produits finis');
  await toast(page).getByRole('button', { name: '🛒 Courses' }).click();
  await expect(toast(page)).toContainText('Ajouté aux courses');
  let l = await (await page.request.get('/api/courses')).json();
  for (const n of noms) expect(l.liste.some((c) => c.produit === n)).toBe(true);
  // Une seule action : un seul « Annuler » retire les deux.
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(toast(page)).toContainText('Annulé');
  l = await (await page.request.get('/api/courses')).json();
  for (const n of noms) expect(l.liste.some((c) => c.produit === n)).toBe(false);
});

test('courses : synchronisation entre deux téléphones, sans gêner une saisie', async ({ page, browser }, info) => {
  const name = unique(info, 'Synchro');
  await nav(page, 'Courses');
  // Un autre téléphone ajoute un article : il apparaît ici en quelques secondes.
  await page.request.post('/api/courses', { headers: { 'x-device-id': 'autre-tel' }, data: { produit: name } });
  await expect(courseRow(page, name)).toHaveCount(1, { timeout: 8_000 });
  // Panneau d'ajout ouvert avec une saisie en cours : la synchronisation ne l'efface pas.
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre article' }).fill('en cours de saisie');
  await page.request.post('/api/courses', { headers: { 'x-device-id': 'autre-tel' }, data: { produit: `${name} 2` } });
  await page.waitForTimeout(6_000);
  await expect(sheet(page).getByRole('textbox', { name: 'Autre article' })).toHaveValue('en cours de saisie');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(courseRow(page, `${name} 2`)).toHaveCount(1, { timeout: 8_000 });
});

test('bilan : onglet dans Historique, une sortie compte dans le mois, les onglets sont dans la zone pouce', async ({ page }, info) => {
  const name = unique(info, 'Bilan');
  await addOther(page, name);
  await page.locator('.row-wrap', { has: row(page, name) }).getByRole('button', { name: `Sortir 1 portion : ${name}` }).click();
  await expect(row(page, name)).toHaveCount(0);
  await nav(page, 'Historique');
  const onglet = page.getByRole('tab', { name: /Bilan/ });
  const box = await onglet.boundingBox();
  expect(box.y).toBeGreaterThan(page.viewportSize().height / 2); // pouce d'abord
  await onglet.click();
  await expect(page.getByRole('heading', { name: /Ce mois-ci/ })).toBeVisible();
  await expect(page.locator('.barres', { hasText: name })).toHaveCount(1); // dans « Les plus mangés »
  await expect(page.locator('.col')).toHaveCount(12);
  await page.locator('.col').last().click();
  await expect(page.locator('.bilan-tip')).toContainText('mangée');
  await page.getByRole('button', { name: '3 mois' }).click();
  await expect(page.locator('.col')).toHaveCount(3);
  await page.getByRole('tab', { name: /Sorties/ }).click();
  await expect(page.locator('.hist-row', { hasText: name })).toHaveCount(1);
});

test('annuler : le bouton dit ce qu\'il va défaire', async ({ page }, info) => {
  const name = unique(info, 'Libellé');
  await addOther(page, name);
  const chip = page.locator('#dock .undo-chip');
  await expect(chip).toContainText(`Ajout ${name}`);
  await expect(chip).toHaveAttribute('aria-label', `Annuler : Ajout ${name}`);
  await chip.click();
  await expect(toast(page)).toContainText(`Annulé : Ajout ${name}`);
});

test('annuler : une double touche rapide sur ↶ ne défait qu\'une action', async ({ page }, info) => {
  const a = unique(info, 'Rafale A');
  const b = unique(info, 'Rafale B');
  await addOther(page, a);
  await addOther(page, b);
  await page.locator('#dock .undo-chip').dblclick();
  await expect(toast(page)).toContainText(`Annulé : Ajout ${b}`);
  await page.waitForTimeout(1000);
  await expect(row(page, b)).toHaveCount(0);
  await expect(row(page, a)).toHaveCount(1); // la première action n'a pas été défaite
});

test('courses : rubriques Animaux et Boissons dans l\'ajout, classées sur la liste', async ({ page }, info) => {
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await sheet(page).locator('.cat-tab', { hasText: 'Animaux' }).click();
  await expect(sheet(page).locator('[data-p="Croquettes chat"]')).toBeVisible();
  await sheet(page).locator('[data-p="Litière"]').click();
  await expect(toast(page)).toContainText('Ajouté aux courses : Litière');
  await sheet(page).locator('.cat-tab', { hasText: 'Boissons' }).click();
  await expect(sheet(page).locator('[data-p="Eau gazeuse"]')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(page.locator('.section-title', { hasText: 'Animaux' })).toBeVisible();
  await expect(courseRow(page, 'Litière')).toHaveCount(1);
  const l = await (await page.request.get('/api/courses')).json();
  const litiere = l.liste.find((c) => c.produit === 'Litière');
  expect(litiere.rayon).toBe('animaux');
  await page.request.post(`/api/courses/${litiere.id}/retirer`, { headers: { 'x-device-id': 'e2e-rayons' } });
});

test('courses : déjà au congélateur, on peut retirer en une touche, ou « Garder »', async ({ page }, info) => {
  const name = unique(info, 'En stock');
  const H = { 'x-device-id': 'e2e-stock' };
  await page.request.post('/api/items', { headers: H, data: { produit: name, categorie_id: 2, quantite: 2 } });
  await page.reload();
  await nav(page, 'Courses');
  // À l'ajout : prévenu tout de suite, « Retirer de la liste » en une touche.
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre article' }).fill(name);
  await sheet(page).getByRole('textbox', { name: 'Autre article' }).press('Enter');
  await expect(toast(page)).toContainText('déjà 2 au congélateur');
  await toast(page).getByRole('button', { name: 'Retirer de la liste' }).click();
  await expect(toast(page)).toContainText('Annulé');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(courseRow(page, name)).toHaveCount(0);
  // Sur la liste : l'avertissement, et « Garder » pour l'acheter quand même.
  await page.request.post('/api/courses', { headers: H, data: { produit: name } });
  await expect(courseRow(page, name)).toContainText('2 au congélateur', { timeout: 8_000 });
  const garder = page.locator('#view').getByRole('button', { name: `Acheter quand même : ${name}`, exact: true });
  await garder.click();
  await expect(courseRow(page, name)).not.toContainText('au congélateur');
  await expect(garder).toHaveCount(0);
});

test('durée : facultative à l\'ajout, retenue pour le produit, visible dans la fiche', async ({ page }, info) => {
  const name = unique(info, 'Recette');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('.garde-btn').click();
  await sheet(page).getByRole('group', { name: 'Se garde combien de temps' }).getByRole('button', { name: '2 mois' }).click();
  await expect(sheet(page).locator('.garde-btn')).toContainText('Se garde 2 mois');
  await expect(sheet(page).locator('.garde-btn')).toContainText('votre choix');
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await row(page, name).first().click();
  await expect(sheet(page).locator('.facts')).toContainText('Se garde 2 mois');
  await expect(sheet(page).locator('.facts')).toContainText('votre choix');
  // Dans la fiche, le choix reste replié jusqu'à « changer » ; 4 mois s'appliquent à tous les paquets, annulable.
  const choix = sheet(page).getByRole('group', { name: 'Se garde combien de temps' });
  await expect(choix).toBeHidden();
  await sheet(page).locator('.garde-btn').click();
  await choix.getByRole('button', { name: '4 mois' }).click();
  await expect(toast(page)).toContainText(`${name} : se garde 4 mois`);
  await expect(sheet(page).locator('.facts')).toContainText('Se garde 4 mois');
});
