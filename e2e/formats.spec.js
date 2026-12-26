// Formats d'écran (D-045) : tablette debout et couchée, téléphone couché, petit PC.
// La bonne mise en page, rien qui dépasse, les commandes toujours visibles.
import { test, expect } from '@playwright/test';

const PC = ['pc', 'petit-pc'];
const FORMATS = [...PC, 'ipad-debout', 'ipad-couche', 'tablette-android', 'telephone-couche'];
const H = { 'x-device-id': 'e2e-formats' };
const tactile = (info) => !PC.includes(info.project.name);
const sheet = (page) => page.locator('#sheet-root .sheet');
const toast = (page) => page.locator('#toast');
const menu = (page, info) => page.locator(tactile(info) ? '.bottom-nav' : '.sidebar');
const unique = (info, base) => `${base} ${info.project.name} ${Date.now() % 100000}`;
const rienNeDepasse = async (page, ecran) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), ecran).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page, request }, info) => {
  test.skip(!FORMATS.includes(info.project.name), 'formats tablette, téléphone couché et PC');
  // Le cas le plus large : deux congélateurs, un nom long, un poids, un état long (« … jours de retard »).
  const { congelateurs } = await (await request.get('/api/state')).json();
  if (congelateurs.length < 2) await request.post('/api/congelateurs', { headers: H, data: { nom: 'Garage du fond' } });
  for (const [produit, congele_le] of [['Gratin dauphinois aux poireaux de mamie', '2025-01-10'], ['Frites larges', '2025-01-10'], ['Petits pois larges', undefined], ['Saumon large', undefined]]) {
    await request.post('/api/items', { headers: H, data: { produit, categorie_id: 2, quantite: 12, poids_g: 1500, congele_le } });
  }
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mon congélateur' })).toBeVisible();
});

test('la bonne mise en page : tactile sur tablette et téléphone, tableau sur PC, rien ne dépasse', async ({ page }, info) => {
  await expect(page.locator('.bottom-nav')).toBeVisible({ visible: tactile(info) });
  await expect(page.locator('.sidebar')).toBeVisible({ visible: !tactile(info) });
  await expect(page.locator('table.data')).toHaveCount(tactile(info) ? 0 : 1);
  await rienNeDepasse(page, 'stock');
  for (const v of ['Courses', 'Historique', 'Réglages']) {
    await menu(page, info).getByRole('button', { name: new RegExp(v) }).click();
    await page.waitForLoadState('networkidle');
    await rienNeDepasse(page, v);
  }
});

test('tactile : liste sur deux colonnes, cibles d\'au moins 48 px, panneau centré', async ({ page }, info) => {
  test.skip(!tactile(info), 'écran tactile');
  const cadres = await page.locator('.list > .row-wrap').evaluateAll((l) => l.slice(0, 2).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: Math.round(r.y), d: r.right }; }));
  expect(cadres[1].y, 'côte à côte').toBe(cadres[0].y);
  expect(cadres[1].x).toBeGreaterThan(cadres[0].d);
  const petites = (racine) => page.locator(`${racine} button:visible`).evaluateAll((l) => l.map((e) => [e.innerText.trim(), e.getBoundingClientRect()])
    .filter(([, r]) => r.width < 47.5 || r.height < 47.5).map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`));
  expect(await petites('#app')).toEqual([]);
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  expect(await petites('#sheet-root')).toEqual([]);
  const b = await sheet(page).boundingBox();
  const largeur = page.viewportSize().width;
  expect(b.width).toBeLessThanOrEqual(720);
  expect(Math.abs(b.x - (largeur - b.x - b.width)), 'centré').toBeLessThanOrEqual(2);
});

test('tactile : ajouter, sortir, annuler, puis courses rangées sur deux colonnes', async ({ page, request }, info) => {
  test.skip(!tactile(info), 'écran tactile');
  const nom = unique(info, 'Frites');
  await page.getByRole('button', { name: 'Ajouter un produit' }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(nom);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${nom}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
  await page.getByRole('button', { name: `Sortir 1 paquet : ${nom}` }).click();
  await expect(toast(page)).toContainText(`Sorti : 1 × ${nom}`);
  await toast(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('button', { name: `Sortir 1 paquet : ${nom}` })).toBeVisible();

  for (const produit of ['Pommes', 'Baguette', 'Jambon', 'Lait', 'Pâtes', 'Lessive']) await request.post('/api/courses', { headers: H, data: { produit } });
  await menu(page, info).getByRole('button', { name: /Courses/ }).click();
  const x = (t) => page.locator('.groupe', { hasText: t }).evaluate((e) => e.getBoundingClientRect().x);
  await expect(page.locator('.groupe', { hasText: 'Entretien' })).toBeVisible();
  expect(await x('Entretien'), 'fin du magasin à droite').toBeGreaterThan(await x('Fruits et légumes') + 200);
  await page.locator('.groupe .course-row', { hasText: 'Pommes' }).locator('.row-main').click(); // pas celles déjà dans le caddie
  await expect(page.locator('#dock').getByRole('button', { name: /Terminer les courses \(\d+\)/ })).toBeVisible();
});

test('téléphone couché : les commandes tiennent sur une ligne, on voit la liste', async ({ page }, info) => {
  test.skip(info.project.name !== 'telephone-couche', 'téléphone couché');
  const dock = () => page.locator('#dock').evaluate((e) => e.offsetHeight);
  expect(await dock()).toBeLessThanOrEqual(60);
  // Tourner le téléphone : la zone pouce est mesurée de nouveau, la fin de liste n'est jamais cachée.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(dock).toBeGreaterThan(100);
  await expect.poll(async () => Number.parseInt(await page.evaluate(() => document.documentElement.style.getPropertyValue('--dock-h')), 10)).toBe(await dock());
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(dock).toBeLessThanOrEqual(60);
  await menu(page, info).getByRole('button', { name: /Historique/ }).click();
  await expect(page.locator('#dock').getByRole('tab', { name: /Bilan/ })).toBeInViewport({ ratio: 1 });
  expect(await dock()).toBeLessThanOrEqual(60);
});

test('PC : « Sortir 1 », « Fiche » et « Annuler » toujours visibles, de 1024 à 1440 px', async ({ page }, info) => {
  test.skip(tactile(info), 'PC');
  for (const width of [1024, 1152, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 768 });
    const ligne = page.locator('table.data tbody tr').first();
    for (const nom of ['Sortir 1', 'Fiche']) await expect(ligne.getByRole('button', { name: nom }), `${nom} à ${width}`).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.toolbar [data-action="undo"]')).toBeInViewport({ ratio: 1 });
    await rienNeDepasse(page, `${width}`);
    expect(await page.locator('.table-cadre').evaluate((e) => e.scrollWidth - e.clientWidth), `tableau à ${width}`).toBeLessThanOrEqual(0);
  }
});
