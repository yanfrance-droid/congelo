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

/** Réglages → une partie du sommaire. */
async function ouvrirReglage(page, partie) {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  await page.locator('.reg-menu').getByRole('button', { name: partie }).click();
  await expect(page.locator('#view h2').first()).toBeVisible();
}
/** Réglages → Sauvegardes → une des options avancées, dépliée. */
async function ouvrirOption(page, cle) {
  await ouvrirReglage(page, /Sauvegardes/);
  await page.locator(`[data-sauv="${cle}"] > summary`).click();
}

const row = (page, name) => page.locator('button.row-main', { has: page.locator('.name', { hasText: name }) });

test('ajout : « + », choisir le produit (rien n\'est ajouté), puis « Ajouter » valide', async ({ page }) => {
  await page.getByRole('button', { name: 'Ajouter un produit' }).click(); // touche 1
  const go = sheet(page).locator('[data-a="go"]');
  await expect(go).toBeDisabled();
  await expect(go).toHaveText('Choisissez un produit');
  // Les habituels de toutes les catégories sont là d'emblée : la catégorie n'est pas une touche de plus (D-042).
  const debut = await sheet(page).locator('.prod').evaluateAll((l) => l.map((b) => b.dataset.k));
  expect(new Set(debut).size, 'plusieurs catégories dès l\'ouverture').toBeGreaterThan(1);
  await expect(sheet(page).locator('.cat-tab[aria-pressed="true"]')).toHaveText(/Habituels/);
  await sheet(page).locator('.cat-tab', { hasText: 'Légumes' }).click(); // un produit moins courant : par sa catégorie
  await sheet(page).locator('[data-p="Petits pois"]').click(); // choix seulement
  await expect(sheet(page).locator('[data-p="Petits pois"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(toast(page)).not.toContainText('Ajouté');
  // On peut changer d'avis : un autre produit remplace le choix.
  await sheet(page).locator('[data-p="Brocolis"]').click();
  await sheet(page).locator('[data-p="Petits pois"]').click();
  await expect(sheet(page).locator('[data-p="Brocolis"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(go).toHaveText(/Ajouter Petits pois \(1 paquet\)/);
  const box = await go.boundingBox();
  expect(box.y + box.height / 2, 'bouton de validation au pouce').toBeGreaterThan(page.viewportSize().height / 2);
  await go.click(); // validation
  await expect(toast(page)).toContainText('Ajouté : Petits pois');
  await expect(toast(page).getByRole('button', { name: 'Annuler' })).toBeVisible();
  // Le panneau se ferme tout seul : aucune touche de plus n'est nécessaire.
  await expect(sheet(page)).toHaveCount(0, { timeout: 11000 });
  await expect(row(page, 'Petits pois').first()).toContainText('paquet');
});

test('accueil lisible : résumé, sections par urgence, paquets et délai en clair', async ({ page }, info) => {
  const name = unique(info, 'Lisible');
  await addOther(page, name);
  await expect(page.locator('.resume')).toContainText('au congélateur');
  // Un produit congelé aujourd'hui est rangé dans « Tranquille ».
  const section = page.locator('.section-title.ok');
  await expect(section).toContainText('Tranquille');
  await expect(row(page, name)).toContainText('1 paquet');
  await expect(row(page, name)).toContainText(/encore \d+ (jours|mois)/);
  // Le bouton « Sortir 1 » est visible sur la ligne : pas besoin de connaître le geste.
  const li = page.locator('.row-wrap', { has: row(page, name) });
  await li.getByRole('button', { name: `Sortir 1 paquet : ${name}` }).click();
  await expect(toast(page)).toContainText(`Sorti : 1 × ${name}`);
  await expect(row(page, name)).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, name)).toHaveCount(1);
});

test('ajout de plusieurs paquets d\'un coup, sans touche de plus pour 1 paquet', async ({ page }, info) => {
  const name = unique(info, 'Lot');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await expect(sheet(page).locator('.stepper .v')).toHaveText('1 paquet');
  await sheet(page).getByRole('button', { name: 'Un paquet de plus' }).click();
  await sheet(page).getByRole('button', { name: 'Un paquet de plus' }).click();
  await expect(sheet(page).locator('.stepper .v')).toHaveText('3 paquets');
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : 3 × ${name}`);
  // Après l'ajout, le compteur revient à 1.
  await expect(sheet(page).locator('.stepper .v')).toHaveText('1 paquet');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(row(page, name)).toContainText('3 paquets');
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
  await ouvrirReglage(page, /Sauvegardes/);
  await expect(page.getByRole('link', { name: /CSV/ })).toBeHidden();
});

test('réglages : taille de la base et entretien automatique affichés', async ({ page }) => {
  await ouvrirOption(page, 'journal');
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
  // Toutes les cibles mesurées en une fois dans la page (une par une, c'était trop lent pour une liste longue).
  return page.locator(root).locator(CONTROLS).evaluateAll((l) => l.map((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || (r.width >= 47.5 && r.height >= 47.5)) return null;
    return `${e.innerText?.trim() || e.getAttribute('aria-label') || e.id || e.outerHTML.slice(0, 60)} ${Math.round(r.width)}×${Math.round(r.height)}`;
  }).filter(Boolean));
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
  for (const p of ['Mes congélateurs', 'Durées', 'Rappels', 'Sauvegardes', 'Apparence']) {
    await ouvrirReglage(page, new RegExp(p));
    await page.waitForLoadState('networkidle');
    if (p === 'Sauvegardes') await page.locator('details.bloc').evaluateAll((l) => l.forEach((d) => { d.open = true; }));
    await collect(`Réglages ${p}`, '#app');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0);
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
  await sheet(page).locator('.cat-tab', { hasText: 'Légumes' }).click();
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
  await sheet(page).locator('.cat-tab', { hasText: 'Légumes' }).click();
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
  await page.locator('.row-wrap', { has: row(page, name) }).getByRole('button', { name: `Sortir 1 paquet : ${name}` }).click();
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
  await ouvrirOption(page, 'raz');
  await page.getByRole('button', { name: /Remettre l'appli à zéro/ }).click();
  const d = page.locator('dialog.confirm');
  await expect(d).toContainText('Une sauvegarde est faite juste avant');
  await d.getByRole('button', { name: 'Annuler' }).click();
  await expect(d).toHaveCount(0);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click();
  await expect(row(page, name)).toHaveCount(1);
});

test('réglages : la saisie Nextcloud en cours n\'est jamais effacée, la partie ouverte reste ouverte', async ({ page }) => {
  // Aucune connexion connue, même si un autre test en a rempli une.
  const r = await page.request.put('/api/reglages', { headers: { 'x-device-id': 'e2e' }, data: { sauvegarde: { nextcloud_actif: false, nextcloud_url: '', nextcloud_utilisateur: '' } } });
  expect(r.ok(), await r.text()).toBe(true);
  await page.clock.install();
  await page.goto('/');
  await ouvrirOption(page, 'nextcloud');
  await page.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' }).check();
  await expect(page.locator('#nc-url')).toBeFocused(); // on remplit tout de suite
  await page.locator('#nc-url').fill('http://exemple.test:8080');
  await page.locator('#nc-user').fill('moi');
  await page.locator('#nc-user').blur();
  await page.clock.runFor(65_000); // deux rafraîchissements automatiques
  // Retour dans l'appli après être allé copier le mot de passe dans Nextcloud.
  const relu = page.waitForResponse('**/api/sauvegardes');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await relu;
  await expect(page.locator('#nc-url')).toHaveValue('http://exemple.test:8080');
  await expect(page.locator('#nc-user')).toHaveValue('moi');
  await expect(page.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' })).toBeChecked();
  // Partir sans enregistrer : on est prévenu, rien n'est activé à moitié.
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click();
  await expect(toast(page)).toContainText('Connexion Nextcloud non enregistrée');
  expect((await (await page.request.get('/api/reglages')).json()).nextcloud_actif).toBe('0');
});

test('thème : Auto / Clair / Sombre, gardé après rechargement', async ({ page }) => {
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const fond = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  await ouvrirReglage(page, 'Apparence');
  await expect(page.getByRole('button', { name: /Auto/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await theme()).toBe('light');
  await page.getByRole('button', { name: /Sombre/ }).click();
  expect(await theme()).toBe('dark');
  expect(await fond()).toBe('rgb(15, 23, 32)');
  await page.reload();
  expect(await theme()).toBe('dark'); // gardé sur l'appareil, appliqué avant l'affichage
  await ouvrirReglage(page, 'Apparence');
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
  await expect(go).toContainText('(1 paquet)'); // sans poids par défaut
  await sheet(page).getByRole('button', { name: '500 g', exact: true }).click();
  await expect(go).toContainText('(1 paquet de 500 g)');
  await go.click();
  await expect(toast(page)).toContainText(`Ajouté : ${name} (500 g)`);
  // Le produit reste choisi : on change juste le poids pour le 2e paquet.
  await sheet(page).getByRole('button', { name: 'Autre…' }).click();
  await sheet(page).getByRole('spinbutton', { name: 'Autre poids en grammes' }).fill('750');
  await expect(go).toContainText('(1 paquet de 750 g)');
  await go.click();
  await expect(toast(page)).toContainText(`Ajouté : ${name} (750 g)`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(row(page, name)).toHaveCount(2);
  await expect(row(page, name).filter({ hasText: '1 paquet de 500 g' })).toHaveCount(1);
  await expect(row(page, name).filter({ hasText: '1 paquet de 750 g' })).toHaveCount(1);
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

test('congélateurs : en créer un, le renommer, le retirer (Réglages)', async ({ page, request }, info) => {
  const nom = `Coffre ${info.project.name}`;
  await request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: unique(info, 'Frites cuisine'), categorie_id: 1, congelateur_id: 1 } }); // Cuisine n'est pas vide
  await page.reload();
  await ouvrirReglage(page, 'Mes congélateurs');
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
  const cuisine = page.locator('.lieu-row', { has: page.locator('input[value="Cuisine"]') });
  await expect(cuisine.getByRole('button', { name: 'Retirer' })).toHaveCount(0);
  await expect(cuisine.getByRole('button', { name: 'Vider' })).toBeVisible();
});

test('vérifier : un congélateur à la fois', async ({ page }, info) => {
  const g = unique(info, 'VerifGarage');
  const c = unique(info, 'Haricots VerifCuisine');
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
  await expect(sheet(page)).toContainText('1 paquet de 300 g'); // la fiche montre le paquet entamé
  await page.keyboard.press('Escape');
  await expect(row(page, name)).toContainText('1 paquet de 300 g');
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, name)).toContainText('1 paquet de 500 g');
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
  const sauv = page.locator('#view');
  await ouvrirOption(page, 'nextcloud');
  await expect(sauv.locator('[data-voyant="local"] .led')).toBeVisible();
  await expect(sauv.locator('[data-voyant="nextcloud"]')).toHaveCount(0); // désactivée : pas de voyant
  // Activer Nextcloud vers une adresse où rien ne répond : voyant rouge et explication.
  await sauv.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' }).check();
  await page.locator('#nc-url').fill('http://127.0.0.1:9');
  await page.locator('#nc-user').fill('yann');
  await page.locator('#nc-pass').fill('pas-le-bon');
  await sauv.getByRole('button', { name: 'Enregistrer et tester' }).click();
  const v = sauv.locator('[data-voyant="nextcloud"]');
  await expect(v).toHaveClass(/echec/, { timeout: 15_000 });
  await expect(v).toContainText('Nextcloud : problème');
  await expect(v).toContainText('injoignable');
  await expect(sauv.locator('.etat-sauv')).toContainText('Un problème de sauvegarde');
  // L'aide s'ouvre et explique le mot de passe d'application.
  await sauv.locator('details.aide > summary').click();
  await expect(sauv.locator('details.aide')).toContainText('Voyant rouge ?');
  await expect(sauv.locator('details.aide')).toContainText('double authentification');
  // Le problème se voit dès le sommaire. Désactiver s'enregistre tout seul : le voyant disparaît.
  await page.locator('#dock').getByRole('button', { name: /Tous les réglages/ }).click();
  await expect(page.locator('.reg-menu').getByRole('button', { name: /Sauvegardes/ }).locator('.led.echec')).toBeVisible({ timeout: 15_000 });
  await page.locator('.reg-menu').getByRole('button', { name: /Sauvegardes/ }).click();
  await sauv.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' }).uncheck();
  await expect(toast(page)).toContainText('Sauvegarde Nextcloud : désactivée');
  await expect(sauv.locator('[data-voyant="nextcloud"]')).toHaveCount(0);
});

test('Nextcloud : avec ou sans double authentification, l\'écran guide et la connexion marche', async ({ page, context }) => {
  // Faux Nextcloud, avec un seul mot de passe accepté.
  const { createServer } = await import('node:http');
  const nc = createServer((req, res) => {
    const mdp = Buffer.from(String(req.headers.authorization ?? '').split(' ')[1] ?? '', 'base64').toString();
    if (mdp !== 'yann:habituel' && mdp !== 'yann:appli-12345') { res.writeHead(401); return res.end(); }
    res.writeHead(req.method === 'PROPFIND' ? 207 : 201); return res.end('<d:multistatus xmlns:d="DAV:"></d:multistatus>');
  });
  await new Promise((ok) => nc.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${nc.address().port}`;
  try {
    await page.request.put('/api/reglages', { headers: { 'x-device-id': 'e2e' }, data: { sauvegarde: { nextcloud_actif: false, nextcloud_url: '', nextcloud_utilisateur: '' } } });
    await page.goto('/');
    await ouvrirOption(page, 'nextcloud');
    await page.getByRole('checkbox', { name: 'Sauvegarde Nextcloud' }).check();
    // « Oui » par défaut : les étapes sont visibles sans rien ouvrir, et un bouton mène à la bonne page.
    const etapes = page.locator('.nc-aide.si-oui');
    await expect(etapes).toBeVisible();
    await page.getByRole('button', { name: 'Ouvrir la page Sécurité' }).click();
    await expect(toast(page)).toContainText("d'abord l'adresse");
    await page.locator('#nc-url').fill(`${url}/index.php/apps/files`); // collée depuis le navigateur
    await context.route('**/settings/user/security', (r) => r.fulfill({ body: 'ok' }));
    const [onglet] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Ouvrir la page Sécurité' }).click()]);
    await onglet.waitForURL(`${url}/index.php/settings/user/security`);
    await onglet.close();
    await page.locator('#nc-user').fill('yann');
    // « Non » : le mot de passe habituel, et rien de ce qui est déjà saisi n'est perdu.
    await page.getByRole('button', { name: 'Non', exact: true }).click();
    await expect(etapes).toBeHidden();
    await expect(page.locator('#nc-user')).toHaveValue('yann');
    for (const [choix, champ, mdp] of [['Non', 'Mot de passe Nextcloud', 'habituel'], ['Oui', "Mot de passe d'application", 'appli-12345']]) {
      await page.getByRole('button', { name: new RegExp(`${choix}$`) }).click();
      await page.getByLabel(champ).fill(mdp);
      await page.getByRole('button', { name: 'Enregistrer et tester' }).click();
      await expect(page.locator('#toast')).toContainText('✔');
      await expect(page.locator('[data-voyant="nextcloud"]')).toHaveClass(/ok|attente/);
      await expect(page.getByRole('button', { name: new RegExp(`${choix}$`) })).toHaveAttribute('aria-pressed', 'true'); // choix gardé
      await expect(page.locator('#nc-url')).toHaveValue(url); // adresse raccourcie
      await page.waitForTimeout(300);
    }
  } finally {
    await page.request.put('/api/reglages', { headers: { 'x-device-id': 'e2e' }, data: { sauvegarde: { nextcloud_actif: false, nextcloud_url: '', nextcloud_utilisateur: '' } } });
    nc.close();
  }
});

test('réglages : un sommaire au pouce, une touche ouvre une partie, le bouton retour du téléphone revient', async ({ page }) => {
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click();
  const menu = page.locator('.reg-menu button');
  await expect(menu).toHaveCount(5);
  await expect(menu.first()).toContainText('Mes congélateurs'); // le plus utile en premier
  await expect(menu.first()).toContainText('Cuisine'); // et déjà son contenu, sans ouvrir
  const h = page.viewportSize().height;
  for (const b of await menu.all()) { const r = await b.boundingBox(); expect(r.y + r.height / 2, 'au pouce').toBeGreaterThan(h / 2); }
  await expect.poll(async () => { // la dernière ligne n'est jamais cachée, même avec un bandeau en bas
    const r = await menu.last().boundingBox();
    return r.y + r.height <= await page.evaluate(() => Math.min(...['#dock', '.bottom-nav'].map((s) => document.querySelector(s).getBoundingClientRect()).filter((x) => x.height).map((x) => x.top)));
  }).toBe(true);
  await menu.filter({ hasText: 'Rappels' }).click();
  await expect(page.getByRole('heading', { name: 'Rappels' })).toBeVisible();
  const retour = page.locator('#dock').getByRole('button', { name: /Tous les réglages/ });
  expect((await retour.boundingBox()).y).toBeGreaterThan(h / 2);
  await retour.click();
  await expect(menu).toHaveCount(5);
  await menu.filter({ hasText: 'Durées' }).click();
  await expect(page.getByRole('heading', { name: 'Durées de conservation' })).toBeVisible();
  await page.goBack(); // bouton retour d'Android : le sommaire, pas la sortie de l'appli
  await expect(menu).toHaveCount(5);
  await menu.filter({ hasText: 'Durées' }).click();
  await page.locator('.bottom-nav').getByRole('button', { name: 'Réglages' }).click(); // l'onglet aussi
  await expect(menu).toHaveCount(5);
});

test('réglages : enregistrés tout seuls, « Annuler » revient, une valeur impossible est refusée', async ({ page }) => {
  const viandes = async () => (await (await page.request.get('/api/reglages')).json()).categories.find((c) => c.id === 3).duree_mois;
  const avant = await viandes();
  await ouvrirReglage(page, /Durées/);
  const champ = page.getByRole('spinbutton', { name: 'Durée Viandes en mois' });
  await champ.fill('9');
  await page.locator('.bottom-nav').getByRole('button', { name: 'Stock' }).click(); // on part sans rien valider
  await expect(toast(page)).toContainText('Durée Viandes : 9 mois');
  await expect.poll(viandes).toBe(9);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(toast(page)).toContainText('Annulé : Durée Viandes');
  expect(await viandes()).toBe(avant);

  await ouvrirReglage(page, /Durées/);
  await expect(champ).toHaveValue(String(avant));
  for (const v of ['0', '99', '']) {
    await champ.fill(v);
    await champ.blur();
    await expect(toast(page)).toContainText('entre 1 et 36');
    await expect(champ).toHaveValue(String(avant));
  }
  expect(await viandes()).toBe(avant);
  // Deux champs de suite : le deuxième n'est pas effacé pendant que le premier s'enregistre.
  const legumes = page.getByRole('spinbutton', { name: 'Durée Légumes en mois' });
  await champ.fill('7');
  await legumes.focus();
  await legumes.pressSequentially('');
  await legumes.fill('11');
  await expect(toast(page)).toContainText('Durée Viandes : 7 mois');
  await expect(legumes).toHaveValue('11');
  await expect(legumes).toBeFocused();
  await legumes.blur();
  await expect(toast(page)).toContainText('Durée Légumes : 11 mois');
  await page.request.put('/api/reglages', { headers: { 'x-device-id': 'e2e' }, data: { durees: { 1: 10, 3: avant } } });
});

test('réglages : hors réseau, le changement est refusé clairement et l\'ancienne valeur revient', async ({ page, context }) => {
  await ouvrirReglage(page, 'Rappels');
  const seuil = page.getByRole('spinbutton', { name: 'Seuil Bientôt en jours' });
  const avant = await seuil.inputValue();
  await context.setOffline(true);
  await seuil.fill('45');
  await seuil.blur();
  await expect(page.locator('#toast.error')).toBeVisible();
  await expect(seuil).toHaveValue(avant);
  await context.setOffline(false);
});

test('sauvegardes : l\'essentiel d\'abord, le reste replié ; réglages automatiques enregistrés tout seuls', async ({ page }) => {
  await ouvrirReglage(page, /Sauvegardes/);
  await page.getByRole('button', { name: /Sauvegarder maintenant/ }).click();
  await expect(page.locator('.etat-sauv')).toContainText('Tout est sauvegardé');
  await expect(page.locator('.etat-sauv')).toContainText("Dernière : aujourd'hui à");
  const blocs = page.locator('details.bloc');
  await expect(blocs).toHaveCount(6);
  expect(await blocs.evaluateAll((l) => l.filter((d) => d.open).length), 'tout est replié').toBe(0);
  await expect(page.getByRole('button', { name: /Remettre l'appli à zéro/ })).toBeHidden();
  await page.locator('[data-sauv="planif"] > summary').click();
  await expect(page.getByRole('combobox', { name: 'Jour' })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Fréquence' }).selectOption('semaine');
  await expect(toast(page)).toContainText('Fréquence : Chaque semaine · prochaine');
  await expect(page.getByRole('combobox', { name: 'Jour' })).toBeVisible();
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(toast(page)).toContainText('Annulé : Fréquence des sauvegardes');
  await expect(page.getByRole('combobox', { name: 'Jour' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Fréquence' })).toHaveValue('jour');
});

test('stock : « Vérifier » est à part des filtres et toujours visible ; ce qui se déplie a une flèche', async ({ page }, info) => {
  const nom = unique(info, 'Frites flèche');
  await addOther(page, nom);
  const verif = page.locator('#dock').getByRole('button', { name: 'Vérifier le congélateur' });
  expect(await verif.evaluate((b) => !!b.closest('.chips'))).toBe(false);
  await page.locator('#dock .filtres .chips').last().evaluate((e) => { e.scrollLeft = 9999; });
  await expect(verif).toBeInViewport({ ratio: 1 });
  await row(page, nom).click();
  const pli = sheet(page).locator('summary', { hasText: 'Corriger une erreur' });
  expect(await pli.evaluate((e) => getComputedStyle(e, '::after').borderBottomStyle)).toBe('solid');
});

test('rien à filtrer : pas de filtres (stock, courses et historique vides)', async ({ page }) => {
  await page.route('**/api/archives?*', (r) => r.fulfill({ json: [] }));
  await page.route('**/api/state', async (r) => {
    const s = await (await r.fetch()).json();
    await r.fulfill({ json: { ...s, stock: [], undo: { ...s.undo, canUndo: false }, courses: { ...s.courses, liste: [], suggestions: [] }, inventaire: { ...s.inventaire, enCours: null, rappel: false }, sauvegarde: { ...s.sauvegarde, alerte: false } } });
  });
  await page.reload();
  await expect(page.getByText('Le congélateur est vide.')).toBeVisible();
  await expect(page.locator('#dock button')).toHaveCount(1); // pas de filtres, mais « Vérifier » reste : on peut commencer par un inventaire
  await page.locator('#dock').getByRole('button', { name: 'Vérifier le congélateur' }).click();
  await expect(page.getByRole('button', { name: /Commencer la vérification/ })).toBeVisible();
  await page.locator('.bottom-nav').getByRole('button', { name: /Courses/ }).click();
  await expect(page.getByText('La liste est vide.')).toBeVisible();
  await expect(page.locator('#dock button')).toHaveCount(0);
  await page.locator('.bottom-nav').getByRole('button', { name: 'Historique' }).click();
  await expect(page.getByText("Rien n'est encore sorti du congélateur.")).toBeVisible();
  await expect(page.locator('#dock button')).toHaveCount(2); // Sorties et Bilan seulement
});

test('copie sur l\'appareil : télécharger, réimporter, la retrouver dans « Restaurer » et le journal', async ({ page }) => {
  await ouvrirOption(page, 'ordinateur');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Télécharger une copie/ }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^congelo_[\w-]+\.db\.gz$/);
  const fichier = await dl.path();
  await page.locator('#import-fichier').setInputFiles({ name: 'ma-copie.db.gz', mimeType: 'application/gzip', buffer: (await import('node:fs')).readFileSync(fichier) });
  await expect(toast(page)).toContainText('Copie importée');
  const restaurer = page.locator('[data-sauv="restaurer"]');
  await restaurer.locator('> summary').click();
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
  for (const c of (await (await request.get('/api/courses')).json()).liste) await request.patch(`/api/courses/${c.id}`, { headers: H, data: { caddie: false } }); // caddie vide au départ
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
  await expect(row(page, steak)).toContainText('2 paquets');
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
  await page.locator('.row-wrap', { has: row(page, name) }).getByRole('button', { name: `Sortir 1 paquet : ${name}` }).click();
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
  await expect(page.locator('.bilan-tip')).toContainText('mangé');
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

test('courses : 12 rubriques dans l\'ajout, classées sur la liste', async ({ page }, info) => {
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await expect(sheet(page).locator('.cat-tab')).toHaveCount(12);
  await expect(sheet(page).getByText(/Autres|Divers|À classer/)).toHaveCount(0);
  const hauts = await sheet(page).locator('.cat-tab').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), r.width, r.height, b.scrollWidth - b.clientWidth]; }));
  expect(new Set(hauts.map((h) => h[0])).size).toBeLessThanOrEqual(4); // 4 lignes au plus
  for (const [, w, h, deborde] of hauts) { expect(Math.round(Math.min(w, h))).toBeGreaterThanOrEqual(48); expect(deborde).toBeLessThanOrEqual(0); }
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
  const name = unique(info, 'Frites Recette');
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

// ---------- Vérification fiable (D-039) ----------
async function commencerVerif(page) {
  await ouvrirVerifier(page);
  // Une vérification peut déjà être ouverte : l'écran la reprend directement.
  const commencer = dock(page).getByRole('button', { name: /Commencer la vérification/ });
  if (await commencer.count()) await commencer.click();
  await expect(page.getByText('Vérification en cours')).toBeVisible();
}
async function finirVerif(page) {
  await dock(page).getByRole('button', { name: 'Terminer' }).click();
  await expect(sheet(page).getByRole('heading', { name: /Vérification terminée/ })).toBeVisible();
}
const ajoutApi = (page, data) => page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data });
const lotsDe = async (page, produit) => (await (await page.request.get('/api/state')).json()).stock.filter((i) => i.produit === produit);

test('vérifier : −1 plusieurs fois de suite, le produit garde sa place et ses boutons', async ({ page }, info) => {
  const name = unique(info, 'Correction');
  await ajoutApi(page, { produit: name, categorie_id: 1, quantite: 5, congelateur_id: 1 });
  await page.reload();
  await commencerVerif(page);
  await dock(page).getByRole('group', { name: 'Congélateur vérifié' }).getByRole('button', { name: /Cuisine/ }).click();
  await dock(page).locator('.cat-tab').first().click();
  const ligne = page.locator('.inv-item', { hasText: name });
  const moins = ligne.getByRole('button', { name: 'Une de moins' });
  // Trois touches rapides, sans attendre la réponse du serveur.
  await moins.evaluate((b) => { b.click(); b.click(); b.click(); });
  await expect(ligne).toContainText('2 paquets');
  await expect(ligne).not.toHaveClass(/done/);
  await expect(toast(page)).toBeHidden(); // un message couvrirait les boutons qu'on est en train de toucher
  await moins.click();
  await expect(ligne).toContainText('1 paquet');
  await expect(moins).toBeDisabled(); // la dernière : « Absent »
  for (const b of await ligne.getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(48);
  await ligne.getByRole('button', { name: /C'est bon/ }).click();
  await expect(ligne).toHaveClass(/done/);
  // Vérifié trop vite : « Modifier » rend les boutons.
  await ligne.getByRole('button', { name: /Modifier/ }).click();
  await ligne.getByRole('button', { name: 'Une de plus' }).click();
  await expect(ligne).toContainText('2 paquets');
  await finirVerif(page);
  await expect(sheet(page)).toContainText(`${name} × 3`);
});

test('vérifier : un produit noté ailleurs se déplace avec « Il est ici », sans perdre sa date', async ({ page }, info) => {
  const name = unique(info, 'Retrouve');
  await ajoutApi(page, { produit: name, categorie_id: 1, quantite: 2, congele_le: '2026-02-10', congelateur_id: 2 });
  await page.reload();
  await commencerVerif(page);
  await dock(page).getByRole('group', { name: 'Congélateur vérifié' }).getByRole('button', { name: /Cuisine/ }).click();
  await dock(page).getByRole('button', { name: /Pas dans la liste/ }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name.toLowerCase());
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  const connus = sheet(page).locator('.connus');
  await expect(connus).toContainText('noté dans Garage');
  await expect(connus).toContainText('10 févr. 2026');
  await connus.getByRole('button', { name: /Les 2 sont ici/ }).click();
  await expect(toast(page)).toContainText('Retrouvé');
  await expect(connus).toHaveCount(0);
  const lots = await lotsDe(page, name);
  expect(lots.map((l) => [l.quantite, l.congele_le, l.congelateur_id])).toEqual([[2, '2026-02-10', 1]]);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await finirVerif(page);
});

test('vérifier : un produit trouvé affiche sa date sur le bouton, et ne la laisse pas aux ajouts suivants', async ({ page }, info) => {
  const name = unique(info, 'Trouve');
  await commencerVerif(page);
  await dock(page).getByRole('button', { name: /Pas dans la liste/ }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  const go = sheet(page).locator('[data-a="go"]');
  await expect(go).toContainText("congelé aujourd'hui");
  await sheet(page).getByRole('button', { name: /Autre date/ }).click();
  await sheet(page).getByLabel('ou une date précise').fill('2026-01-20');
  await sheet(page).locator('[data-a="use"]').click();
  await expect(go).toContainText('congelé le 20 janv. 2026');
  const large = await sheet(page).evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(large).toBeLessThanOrEqual(0);
  await go.click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await expect(go).toContainText("congelé aujourd'hui"); // prochain produit trouvé : rien n'est gardé
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  expect((await lotsDe(page, name))[0].congele_le).toBe('2026-01-20');
  await finirVerif(page);
  await sheet(page).getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await expect(sheet(page).getByRole('button', { name: /Congelé aujourd'hui/ })).toBeVisible();
});

test('corriger le nom ne remet pas un paquet sorti sur un autre téléphone', async ({ page }, info) => {
  const name = unique(info, 'Partage');
  const { id } = await (await ajoutApi(page, { produit: name, categorie_id: 1, quantite: 3 })).json();
  const sortirAilleurs = () => page.request.post(`/api/items/${id}/sortie`, { headers: { 'x-device-id': 'autre' }, data: {} });
  const corriger = async (champ, valeur) => {
    await sheet(page).getByText(/Corriger une erreur/).click();
    await sheet(page).getByLabel(champ, { exact: true }).fill(valeur);
  };
  await page.reload();
  await row(page, name).click();
  await corriger('Nom', `${name} bis`);
  await sortirAilleurs();
  await sheet(page).getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(toast(page)).toContainText('Correction enregistrée');
  expect((await lotsDe(page, `${name} bis`))[0].quantite).toBe(2);
  // Quantité corrigée d'après un écran dépassé : refusée, et la fiche se met à jour.
  await row(page, `${name} bis`).click();
  await corriger('Nombre de paquets', '5');
  await sortirAilleurs();
  await sheet(page).getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(toast(page)).toContainText('il en reste 1');
  await expect(sheet(page)).toContainText('1 paquet');
  expect((await lotsDe(page, `${name} bis`))[0].quantite).toBe(1);
});

// ---------- Urgence et durées (D-040) ----------
test('urgent : un produit dont la date tombe aujourd\'hui est dans « Urgent à manger »', async ({ page }, info) => {
  const name = unique(info, 'Urgence');
  // Légumes : 10 mois. Congelé il y a plus de 10 mois : date atteinte.
  const d = new Date(); d.setMonth(d.getMonth() - 11);
  await ajoutApi(page, { produit: name, categorie_id: 1, congele_le: d.toISOString().slice(0, 10) });
  await page.reload();
  await expect(page.locator('.section-title.depasse')).toContainText('Urgent à manger · date atteinte');
  await expect(page.locator('.cpt.depasse')).toContainText('Urgent à manger');
  await expect(page.locator('.stock-row.st-depasse', { hasText: name })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await row(page, name).click();
  await sheet(page).getByRole('button', { name: /Garder 1 mois/ }).click();
  await sheet(page).getByRole('button', { name: /Sortir du congélateur/ }).click();
});

test('acheté surgelé : facultatif à l\'ajout, visible sur la ligne, modifiable dans la fiche', async ({ page }, info) => {
  const name = unique(info, 'Frites Industriel');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  const bouton = sheet(page).getByRole('button', { name: /Acheté surgelé/ });
  await expect(bouton).toHaveAttribute('aria-pressed', 'false'); // rien d'imposé
  await bouton.click();
  await expect(sheet(page)).toContainText('Regardez la date sur le paquet');
  const choix = sheet(page).getByRole('group', { name: /Acheté surgelé/ });
  for (const b of await choix.getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(48);
  await choix.getByRole('button', { name: '18 mois' }).click();
  await expect(sheet(page)).toContainText('Se garde 18 mois au congélateur · ❄️ acheté surgelé');
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await expect(bouton).toHaveAttribute('aria-pressed', 'false'); // ne vaut que pour ce paquet
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  expect((await lotsDe(page, name))[0].surgele_mois).toBe(18);
  await expect(row(page, name)).toContainText('❄️');

  await row(page, name).click();
  await sheet(page).getByRole('button', { name: /changer/ }).click();
  await sheet(page).getByRole('button', { name: 'Non, congelé maison' }).click();
  await expect(sheet(page)).toContainText('durée des légumes');
  expect((await lotsDe(page, name))[0].surgele_mois).toBe(null);
  await sheet(page).getByRole('button', { name: /changer/ }).click();
  await sheet(page).getByRole('group', { name: /Acheté surgelé/ }).getByRole('button', { name: '1 an' }).click();
  await expect(sheet(page)).toContainText('Se garde 1 an au congélateur · ❄️ acheté surgelé');
});

// ---------- Courses : mémoire, quantité, retour (D-041) ----------
test('courses : un article tapé est proposé la fois suivante, dans sa rubrique et pendant la frappe', async ({ page }, info) => {
  const name = unique(info, 'Compote');
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  const champ = sheet(page).getByRole('textbox', { name: 'Autre article' });
  await champ.fill(name);
  await expect(sheet(page)).toContainText('Nouvel article : il vous sera proposé la prochaine fois.');
  await sheet(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(toast(page)).toContainText(name);
  await expect(sheet(page).locator('.classe')).toContainText('Petit-déj et goûter'); // rubrique trouvée toute seule
  await sheet(page).locator('.cat-tab', { hasText: 'Petit-déj' }).click();
  await expect(sheet(page)).toContainText('Vos articles');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  // Acheté : il quitte la liste.
  await courseRow(page, name).click();
  await page.locator('#dock').getByRole('button', { name: /Terminer les courses/ }).click();
  await sheet(page).getByRole('button', { name: /^✓ Terminer les courses/ }).click();
  await expect(courseRow(page, name)).toHaveCount(0);
  // Semaine suivante : depuis une autre rubrique, quelques lettres suffisent ; il revient dans la sienne.
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await expect(sheet(page).locator(`[data-p="${name}"]`)).toBeVisible();
  await sheet(page).locator('.cat-tab', { hasText: 'Boissons' }).click();
  await expect(sheet(page).locator(`[data-p="${name}"]`)).toHaveCount(0);
  await champ.pressSequentially(name.toLowerCase().slice(0, -1));
  await expect(champ).toBeFocused();
  await sheet(page).locator(`[data-p="${name}"]`).click();
  await expect(sheet(page).locator('[data-p="Eau plate"]')).toBeVisible(); // la grille normale revient
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  const c = (await (await page.request.get('/api/courses')).json()).liste.find((x) => x.produit === name);
  expect(c.rayon).toBe('petit_dej');
});

test('courses : quantité modifiable sur la ligne, au pouce', async ({ page, request }, info) => {
  const name = unique(info, 'Yaourt nature');
  await request.post('/api/courses', { headers: { 'x-device-id': 'e2e' }, data: { produit: name } });
  await nav(page, 'Courses');
  const ligne = page.locator('.course-row', { has: courseRow(page, name) });
  await ligne.getByRole('button', { name: /^Quantité de/ }).click();
  await expect(ligne.getByRole('button', { name: 'Un de moins' })).toBeDisabled();
  for (const n of ['Un de moins', 'Un de plus']) {
    const b = await ligne.getByRole('button', { name: n }).boundingBox();
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(48);
  }
  await ligne.getByRole('button', { name: 'Un de plus' }).click();
  await expect(ligne.locator('.stepper .v')).toHaveText('2');
  await ligne.getByRole('button', { name: 'Un de plus' }).click();
  await expect(ligne.locator('.stepper .v')).toHaveText('3');
  await ligne.getByRole('button', { name: 'Un de moins' }).click();
  await expect(ligne.locator('.stepper .v')).toHaveText('2');
  await ligne.locator('.stepper .v').click(); // toucher le nombre referme
  await expect(ligne.getByRole('button', { name: /^Quantité de/ })).toHaveText('× 2');
  await expect(courseRow(page, name)).toHaveAttribute('aria-pressed', 'false'); // pas mis dans le caddie par erreur
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('retour des courses : nombre de paquets, congélateur, poids et surgelé par article, facultatifs', async ({ page, request }, info) => {
  const H = { 'x-device-id': 'e2e' };
  const [a, b] = [unique(info, 'Barquette'), unique(info, 'Nuggets')];
  for (const produit of [a, b]) {
    const { id } = await (await request.post('/api/courses', { headers: H, data: { produit, categorie_id: 3 } })).json();
    await request.patch(`/api/courses/${id}`, { headers: H, data: { caddie: true } });
  }
  await nav(page, 'Courses');
  await page.locator('#dock').getByRole('button', { name: /Terminer les courses/ }).click();
  const item = (n) => sheet(page).locator('.fin-liste li', { hasText: n });
  await item(a).locator('.fin-item').click();
  await expect(item(a).locator('.stepper .v')).toHaveText('1 paquet');
  for (let k = 0; k < 3; k++) await item(a).getByRole('button', { name: 'Un paquet de plus' }).click();
  await expect(item(a).locator('.stepper .v')).toHaveText('4 paquets');
  await item(a).getByRole('button', { name: /Poids/ }).click();
  await item(a).getByRole('spinbutton', { name: 'Autre poids en grammes' }).fill('300');
  await item(b).locator('.fin-item').click();
  await item(b).getByRole('button', { name: /Acheté surgelé/ }).click();
  await item(b).getByRole('button', { name: '1 an' }).click();
  await expect(item(b)).toContainText('À manger avant le');
  for (const x of await sheet(page).locator('.fin-reglages button').all()) expect((await x.boundingBox()).height).toBeGreaterThanOrEqual(48);
  expect(await sheet(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await sheet(page).getByRole('button', { name: 'Terminer et ranger 2 produits' }).click();
  await expect(toast(page)).toContainText('2 produits rangés');
  const [la, lb] = [(await lotsDe(page, a))[0], (await lotsDe(page, b))[0]];
  expect([la.quantite, la.poids_g, la.surgele_mois]).toEqual([4, 300, null]);
  expect([lb.quantite, lb.poids_g, lb.surgele_mois]).toEqual([1, null, 12]);
});

test('plat fait maison : le dernier sorti ne propose pas les courses', async ({ page }, info) => {
  const name = unique(info, 'Gratin maison');
  await ajoutApi(page, { produit: name, categorie_id: 2 });
  await page.reload();
  await row(page, name).click();
  await sheet(page).getByRole('button', { name: /Sortir du congélateur/ }).click();
  await expect(toast(page)).toContainText("c'était le dernier");
  await expect(toast(page).getByRole('button', { name: 'Annuler' })).toBeVisible();
  await expect(toast(page).getByRole('button', { name: /Courses/ })).toHaveCount(0);
});

test('après un ajout, la fermeture automatique ne ferme ni une saisie ni un autre panneau', async ({ page }, info) => {
  await page.clock.install();
  await page.reload();
  const [a, b] = [unique(info, 'Minuteur'), unique(info, 'Suivant')];
  const champ = sheet(page).getByRole('textbox', { name: 'Autre produit' });
  const ajouter = async (nom) => {
    await champ.fill(nom);
    await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
    await sheet(page).locator('[data-a="go"]').click();
    await expect(toast(page)).toContainText(`Ajouté : ${nom}`);
  };
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await ajouter(a);
  await champ.fill('Bro'); // saisie commencée
  await page.clock.fastForward(9000);
  await expect(champ).toHaveValue('Bro');
  await ajouter(b);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await row(page, b).click(); // fiche ouverte juste après
  await page.clock.fastForward(9000);
  await expect(sheet(page).getByRole('button', { name: /Garder 1 mois/ })).toBeVisible();
  // Sans rien faire après un ajout, le panneau se ferme toujours de lui-même.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await ajouter(unique(info, 'Dernier'));
  await page.clock.fastForward(9000);
  await expect(sheet(page)).toHaveCount(0);
});

// ---------- Gestes quotidiens (D-042) ----------
test('ajout : 3 touches pour un produit habituel, dans toutes les catégories', async ({ page }, info) => {
  // Chaque catégorie a un produit que le foyer range souvent.
  const noms = [];
  for (let categorie_id = 1; categorie_id <= 6; categorie_id++) {
    const produit = unique(info, `Souvent${categorie_id}`);
    noms.push([produit, categorie_id]);
    for (let k = 1; k <= 12; k++) await ajoutApi(page, { produit, categorie_id, congele_le: new Date(Date.now() - k * 864e5).toISOString().slice(0, 10) });
  }
  await page.reload();
  for (const [produit, categorie_id] of noms) {
    await page.getByRole('button', { name: 'Ajouter un produit' }).click(); // 1
    await sheet(page).locator(`[data-p="${produit}"]`).click(); // 2
    await sheet(page).locator('[data-a="go"]').click(); // 3
    await expect(toast(page)).toContainText(`Ajouté : ${produit}`);
    expect((await lotsDe(page, produit)).every((i) => i.categorie_id === categorie_id)).toBe(true);
    await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  }
  for (const [produit] of noms) for (const l of await lotsDe(page, produit)) await page.request.post(`/api/items/${l.id}/sortie`, { headers: { 'x-device-id': 'e2e' }, data: { quantite: 'tout' } });
});

test('ajout : catégorie devinée pour un produit tapé, corrigée sans le retaper', async ({ page }, info) => {
  const name = `Dinde ${unique(info, 'fumée')}`;
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await expect(sheet(page).locator('.classe')).toContainText('Viandes');
  await sheet(page).locator('.cat-tab', { hasText: 'Plats' }).click();
  await expect(sheet(page).locator('.classe')).toContainText('Plats préparés');
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  expect((await lotsDe(page, name))[0].categorie_id).toBe(2);
});

test('courses : dans le panneau d\'ajout, « − » enlève un article à la fois, puis le retire', async ({ page }) => {
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  await sheet(page).locator('.cat-tab', { hasText: 'Animaux' }).click();
  const tuile = sheet(page).locator('[data-p="Antiparasitaire"]');
  for (let k = 0; k < 3; k++) { await tuile.click(); await expect(tuile.locator('.count')).toHaveText(k ? `✓ ×${k + 1}` : '✓'); }
  await expect(toast(page)).toContainText('Antiparasitaire (× 3)');
  const moins = sheet(page).locator('[data-moins="Antiparasitaire"]');
  const box = await moins.boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
  await moins.click();
  await expect(tuile.locator('.count')).toHaveText('✓ ×2');
  await moins.click();
  await expect(tuile.locator('.count')).toHaveText('✓');
  await moins.click();
  await expect(toast(page)).toContainText('Retiré des courses : Antiparasitaire');
  await expect(moins).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(tuile.locator('.count')).toHaveText('✓');
  await moins.click();
  expect(await sheet(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
});

test('jeter 1 paquet sur 3, puis corriger « sorti » en « jeté » dans l\'historique', async ({ page }, info) => {
  const name = unique(info, 'Abîmé');
  await ajoutApi(page, { produit: name, categorie_id: 3, quantite: 3 });
  await page.reload();
  await row(page, name).click();
  await sheet(page).getByRole('button', { name: 'Jeter 1 paquet' }).click();
  await expect(toast(page)).toContainText(`Jeté : 1 × ${name}`);
  await expect(sheet(page)).toContainText('2 paquets'); // la fiche reste ouverte
  await sheet(page).getByRole('button', { name: /Tout sortir/ }).click();
  await nav(page, 'Historique');
  const ligne = page.locator('.hist-row', { hasText: name });
  await expect(ligne).toHaveCount(2);
  await ligne.filter({ hasText: '2 paquets' }).getByRole('button', { name: /Plutôt jeté/ }).click();
  await expect(ligne.getByRole('button', { name: /Plutôt mangé/ })).toHaveCount(2);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(ligne.getByRole('button', { name: /Plutôt jeté/ })).toHaveCount(1);
  for (const b of await ligne.first().getByRole('button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(48);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

// ---------- Vider un congélateur : panne, dégivrage (D-043) ----------
test('congélateur en panne : jeter une partie, déplacer le reste, « Annuler » fait tout revenir', async ({ page }, info) => {
  const lieu = unique(info, 'Panne').slice(0, 30);
  const H = { headers: { 'x-device-id': 'e2e' } };
  await page.request.post('/api/congelateurs', { ...H, data: { nom: lieu } });
  const etat = async () => (await page.request.get('/api/state')).json();
  const id = (await etat()).congelateurs.find((f) => f.nom === lieu).id;
  const noms = Array.from({ length: 12 }, (_, k) => unique(info, `Vide${k}`));
  for (const [k, produit] of noms.entries()) await ajoutApi(page, { produit, categorie_id: 1 + (k % 6), quantite: 2, congelateur_id: id });
  await page.evaluate((x) => localStorage.setItem('congelo.congelateur', String(x)), id);
  await page.reload();
  await ouvrirReglage(page, 'Mes congélateurs');
  await page.locator(`[data-lieuvider="${id}"]`).click();
  await expect(sheet(page)).toContainText('12 choisis sur 12'); // tout est choisi d'office

  // Les actions restent au pouce, à 48 px, sans faire défiler la liste.
  const { height } = page.viewportSize();
  await sheet(page).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); // le panneau a fini de monter : on mesure sa vraie place
  for (const b of await sheet(page).locator('.vider-actions button').all()) {
    const box = await b.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(48);
    expect(box.y, 'moitié basse').toBeGreaterThan(height / 2);
    expect(box.y + box.height, 'visible').toBeLessThanOrEqual(height);
  }
  expect(await sheet(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  // Attendre la fin de l'animation d'ouverture (0,2 s) avant de mesurer.
  await expect.poll(async () => { const bas = await sheet(page).locator('.vider-actions').boundingBox(); return Math.abs(bas.y + bas.height - height); }, { message: 'rien ne dépasse sous la barre' }).toBeLessThanOrEqual(1);

  // Deux produits à jeter.
  await sheet(page).getByRole('button', { name: 'Tout décocher' }).click();
  await expect(sheet(page).getByRole('button', { name: /Jeter/ })).toBeDisabled();
  for (const n of noms.slice(0, 2)) await sheet(page).locator('.fin-item', { hasText: n }).click();
  await sheet(page).getByRole('button', { name: 'Jeter (2)' }).click();
  await expect(toast(page)).toContainText('2 produits jetés');
  await expect(sheet(page)).toContainText('10 choisis sur 10'); // le reste est choisi à nouveau
  // Le message ne cache pas les actions.
  const t = await toast(page).boundingBox();
  const jeter = await sheet(page).getByRole('button', { name: /Jeter/ }).boundingBox();
  expect(jeter.y + jeter.height).toBeLessThanOrEqual(t.y);

  // Sans réseau : message clair, le choix est gardé.
  await page.route('**/api/deplacements', (route) => route.abort('internetdisconnected'));
  await sheet(page).locator('.fin-item', { hasText: noms[5] }).click();
  await sheet(page).getByRole('button', { name: 'Cuisine' }).click();
  await expect(toast(page)).toContainText('Pas de connexion au serveur');
  await expect(sheet(page)).toContainText('9 choisis sur 10');
  await page.unroute('**/api/deplacements');

  await sheet(page).getByRole('button', { name: 'Cuisine' }).click();
  await expect(toast(page)).toContainText('9 produits → Cuisine');
  await expect(sheet(page)).toContainText('1 choisi sur 1');
  // Le dernier produit reste visible au-dessus des boutons, et la barre va jusqu'en bas (rien ne dépasse dessous).
  const seul = await sheet(page).locator('.fin-item').boundingBox();
  const barre = await sheet(page).locator('.vider-actions').boundingBox();
  expect(seul.y + seul.height).toBeLessThanOrEqual(barre.y + 1);
  expect(Math.abs(barre.y + barre.height - height)).toBeLessThanOrEqual(1);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(sheet(page)).toContainText('10 choisis sur 10'); // ils sont revenus dans la liste
  await sheet(page).getByRole('button', { name: 'Cuisine' }).click();
  await expect(sheet(page)).toHaveCount(0); // vide : le panneau se ferme
  const s = await etat();
  expect(s.stock.filter((i) => noms.includes(i.produit)).map((i) => i.congelateur_id)).toEqual(Array(10).fill(1));
  // Le congélateur vidé n'est plus proposé d'office à l'ajout, et peut être retiré.
  expect(await page.evaluate(() => localStorage.getItem('congelo.congelateur'))).toBe('1');
  await page.locator(`[data-lieuretirer="${id}"]`).click();
  await expect(toast(page)).toContainText('Congélateur retiré');
  await page.request.post('/api/sorties', { ...H, data: { ids: s.stock.filter((i) => noms.includes(i.produit)).map((i) => i.id) } });
});

// ---------- Rubriques précises (D-044) ----------
const tenirDansLEcran = async (page) => expect(await sheet(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);

test('courses : un article reconnu va dans sa rubrique ; un inconnu se classe d\'une touche, et l\'appli s\'en souvient', async ({ page }, info) => {
  const lessive = unique(info, 'Lessive');
  const zig = unique(info, 'Zigoto');
  const duServeur = async (p) => (await (await page.request.get('/api/courses')).json()).liste.find((c) => c.produit === p);
  await nav(page, 'Courses');
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click();
  const champ = sheet(page).getByRole('textbox', { name: 'Autre article' });
  const ajouter = async (n) => { await champ.fill(n); await sheet(page).getByRole('button', { name: 'Ajouter', exact: true }).click(); await expect(toast(page)).toContainText(n); };
  // Même avec une autre rubrique affichée, la lessive va à l'entretien.
  await sheet(page).locator('.cat-tab', { hasText: 'Fruits' }).click();
  await ajouter(lessive);
  await expect(sheet(page).locator('.classe')).toContainText('Entretien');
  expect((await duServeur(lessive)).rayon).toBe('entretien');
  await sheet(page).locator('.cat-tab', { hasText: 'Fruits' }).click(); // retour aux habituels : la lessive n'a pas bougé
  expect((await duServeur(lessive)).rayon).toBe('entretien');
  // Inconnu : ajouté quand même, puis une touche sur la bonne rubrique.
  await ajouter(zig);
  await expect(sheet(page).locator('.classe.tape')).toContainText('Touchez-la en haut');
  expect((await duServeur(zig)).rayon).toBe('a_classer');
  await tenirDansLEcran(page);
  await sheet(page).locator('.cat-tab', { hasText: 'Hygiène' }).click();
  await expect(toast(page)).toContainText('Hygiène et bébé');
  await expect(sheet(page).locator('.classe')).toHaveCount(0);
  expect((await duServeur(zig)).rayon).toBe('hygiene');
  // Mauvaise rubrique : « Changer ».
  await ajouter(zig);
  await sheet(page).getByRole('button', { name: 'Changer' }).click();
  await sheet(page).locator('.cat-tab', { hasText: 'Animaux' }).click();
  await expect(toast(page)).toContainText('Animaux');
  expect((await duServeur(zig)).rayon).toBe('animaux');
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await expect(page.locator('.section-title', { hasText: 'Entretien' })).toBeVisible();
  for (const p of [lessive, zig]) await page.request.post(`/api/courses/${(await duServeur(p)).id}/retirer`, { headers: { 'x-device-id': 'e2e-rub' } });
});

test('courses : « Classer » sur la liste, « À classer » disparaît une fois vide, rubrique modifiable depuis la quantité', async ({ page, request }, info) => {
  const name = unique(info, 'Bidule');
  const { id } = await (await request.post('/api/courses', { headers: { 'x-device-id': 'e2e' }, data: { produit: name } })).json();
  await page.reload();
  await nav(page, 'Courses');
  const titres = page.locator('.list.courses .section-title:not(.caddie-titre)');
  await expect(titres.last()).toContainText('À classer');
  const ligne = page.locator('.course-row', { has: courseRow(page, name) });
  const classer = ligne.getByRole('button', { name: /^Classer/ });
  const b = await classer.boundingBox();
  expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(48);
  await classer.click();
  await expect(sheet(page).locator('.cat-tab')).toHaveCount(12);
  await sheet(page).locator('.cat-tab', { hasText: 'Épicerie' }).click();
  await expect(toast(page)).toContainText(`${name} → 🥫 Épicerie`);
  await expect(sheet(page)).toHaveCount(0);
  await expect(ligne.getByRole('button', { name: /^Classer/ })).toHaveCount(0);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(ligne.getByRole('button', { name: /^Classer/ })).toHaveCount(1);
  await classer.click();
  await sheet(page).locator('.cat-tab', { hasText: 'Épicerie' }).click();
  await ligne.getByRole('button', { name: /^Quantité de/ }).click();
  const changer = page.getByRole('button', { name: new RegExp(`^Rubrique de ${name} : Épicerie`) });
  const place = await changer.boundingBox();
  expect(place.y + place.height, 'pas caché sous la barre').toBeLessThanOrEqual((await dock(page).boundingBox()).y + 1);
  await changer.click();
  await sheet(page).locator('.cat-tab', { hasText: 'Boissons' }).click();
  await expect(toast(page)).toContainText('Boissons');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await request.post(`/api/courses/${id}/retirer`, { headers: { 'x-device-id': 'e2e' } });
});

test('congélateur : pas de « Divers » ; un produit inconnu s\'ajoute quand même, puis se classe d\'une touche dans sa fiche', async ({ page }, info) => {
  const name = unique(info, 'Machin');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await expect(sheet(page).locator('.cat-tab')).toHaveCount(8); // habituels + 7 catégories
  await expect(sheet(page).locator('.cat-tab', { hasText: /Divers|À classer/ })).toHaveCount(0);
  for (const c of ['Pains et pâtes', 'Beurre et fromage']) {
    await sheet(page).locator('.cat-tab', { hasText: c }).click();
    await expect(sheet(page).locator(`[data-p="${c === 'Pains et pâtes' ? 'Pain' : 'Gruyère râpé'}"]`)).toBeVisible();
  }
  await sheet(page).locator('.cat-tab', { hasText: 'Habituels' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await expect(sheet(page).locator('.a-classer')).toContainText('quelle catégorie ?'); // facultatif : « Ajouter » marche déjà
  await tenirDansLEcran(page);
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  expect((await lotsDe(page, name))[0].categorie_id).toBe(6);
  await row(page, name).click();
  await sheet(page).getByRole('group', { name: 'Classer' }).getByRole('button', { name: /Légumes/ }).click();
  await expect(toast(page)).toContainText(`${name} → `);
  await expect(sheet(page).getByRole('group', { name: 'Classer' })).toHaveCount(0);
  expect((await lotsDe(page, name))[0].categorie_id).toBe(1);
});

test('courses : au retour, les légumes frais sont proposés ; on choisit le nombre de paquets et leur poids', async ({ page, request }, info) => {
  const brocolis = unique(info, 'Brocolis');
  const courgettes = unique(info, 'Courgettes');
  const salade = unique(info, 'Salade');
  await nav(page, 'Courses');
  for (const produit of [brocolis, courgettes, salade]) {
    const { id } = await (await request.post('/api/courses', { headers: { 'x-device-id': 'e2e' }, data: { produit, quantite: produit === brocolis ? 2 : 1 } })).json();
    await request.patch(`/api/courses/${id}`, { headers: { 'x-device-id': 'e2e' }, data: { caddie: true } });
  }
  await page.reload();
  await nav(page, 'Courses');
  await page.locator('#dock').getByRole('button', { name: /Terminer les courses/ }).click();
  const choix = (n) => sheet(page).locator('.fin-item', { hasText: n });
  await expect(choix(courgettes)).toHaveAttribute('aria-pressed', 'false'); // proposées, pas imposées
  await expect(choix(salade)).toHaveCount(0);
  await choix(brocolis).click();
  const reglages = sheet(page).locator('.fin-reglages');
  await expect(reglages).toContainText('2 paquets'); // la quantité achetée
  for (let k = 0; k < 2; k++) await reglages.getByRole('button', { name: 'Un paquet de plus' }).click();
  await reglages.getByRole('button', { name: /Poids/ }).click();
  await reglages.getByRole('button', { name: /^250/ }).click();
  await sheet(page).getByRole('button', { name: 'Terminer et ranger 1 produit' }).click();
  await expect(toast(page)).toContainText('1 produit rangé');
  const lots = await lotsDe(page, brocolis);
  expect(lots.map((l) => [l.quantite, l.poids_g, l.categorie_id])).toEqual([[4, 250, 1]]);
  expect(await lotsDe(page, courgettes)).toEqual([]);
});
