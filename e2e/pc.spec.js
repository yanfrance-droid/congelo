// Parcours PC (1440×900 et 1366×768) : toutes les fonctions, à la souris et au clavier.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }, info) => {
  test.skip(!['pc', 'petit-pc'].includes(info.project.name), 'parcours PC');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mon congélateur' })).toBeVisible();
});

const sheet = (page) => page.locator('#sheet-root .sheet');
const toast = (page) => page.locator('#toast');
const tableRow = (page, name) => page.locator(`table.data tr:has(input[data-edit="produit"][value="${name}"])`);

async function addOther(page, name) {
  await page.locator('.sidebar').getByRole('button', { name: /Ajouter/ }).click();
  await sheet(page).getByRole('textbox', { name: 'Autre produit' }).fill(name);
  await sheet(page).getByRole('button', { name: 'Choisir', exact: true }).click();
  await sheet(page).locator('[data-a="go"]').click();
  await expect(toast(page)).toContainText(`Ajouté : ${name}`);
  await sheet(page).getByRole('button', { name: 'Terminé' }).click();
}

test('tableau modifiable, Ctrl+Z / Ctrl+Y', async ({ page }) => {
  const name = `Tableau ${Date.now() % 100000}`;
  await addOther(page, name);
  const qty = tableRow(page, name).getByRole('spinbutton', { name: 'Quantité' });
  await expect(qty).toHaveValue('1');

  await qty.fill('3');
  await qty.press('Tab');
  await expect(toast(page)).toContainText('Modifié');
  await expect(tableRow(page, name).getByRole('spinbutton', { name: 'Quantité' })).toHaveValue('3');

  await page.getByRole('heading', { name: 'Mon congélateur' }).click(); // sortir du champ
  await page.keyboard.press('Control+z');
  await expect(toast(page)).toContainText(`Annulé : Modification ${name}`);
  await expect(tableRow(page, name).getByRole('spinbutton', { name: 'Quantité' })).toHaveValue('1');

  await page.keyboard.press('Control+y');
  await expect(toast(page)).toContainText(`Rétabli : Modification ${name}`);
  await expect(tableRow(page, name).getByRole('spinbutton', { name: 'Quantité' })).toHaveValue('3');
});

test('recherche, sortie, historique et restauration avec la date d\'origine', async ({ page }) => {
  const name = `Historique ${Date.now() % 100000}`;
  await addOther(page, name);
  await page.getByRole('textbox', { name: 'Rechercher' }).fill(name);
  await expect(page.locator('table.data tbody tr')).toHaveCount(1);

  await tableRow(page, name).getByRole('button', { name: 'Sortir 1' }).click();
  await expect(toast(page)).toContainText(`Sorti : 1 × ${name}`);
  await expect(tableRow(page, name)).toHaveCount(0);

  await page.locator('.sidebar').getByRole('button', { name: 'Historique' }).click();
  const line = page.locator('table.data tr', { hasText: name });
  await expect(line).toHaveCount(1);
  await line.getByRole('button', { name: 'Remettre' }).click();
  await expect(toast(page)).toContainText("Remis au congélateur avec sa date d'origine");
  await expect(page.locator('table.data tr', { hasText: name })).toHaveCount(0);

  await page.locator('.sidebar').getByRole('button', { name: 'Stock' }).click();
  await expect(tableRow(page, name)).toHaveCount(1);
});

test('export CSV : point-virgule, UTF-8 avec BOM', async ({ page, request }) => {
  const name = `Export ${Date.now() % 100000}`;
  await addOther(page, name);
  await expect(page.getByRole('link', { name: 'Export CSV' })).toHaveAttribute('href', '/api/export/stock.csv');
  const res = await request.get('/api/export/stock.csv');
  expect(res.headers()['content-type']).toContain('text/csv');
  const body = (await res.body()).toString('utf8');
  expect(body.startsWith('﻿Congélateur;Catégorie;Produit;Poids du paquet (g);Quantité')).toBe(true);
  expect(body).toContain(`;${name};;1;`);
});

test('réglages sur PC : sommaire à gauche, enregistrement automatique, Ctrl+Z, version affichée', async ({ page }) => {
  await page.locator('.sidebar').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('heading', { name: 'Mes congélateurs' })).toBeVisible();
  await page.locator('.reg-menu').getByRole('button', { name: 'Rappels' }).click();
  await expect(page.locator('.reg-menu button[aria-current="page"]')).toContainText('Rappels'); // le sommaire reste là
  const seuil = page.getByRole('spinbutton', { name: 'Seuil Bientôt en jours' });
  const avant = await seuil.inputValue();
  await seuil.fill('45');
  await seuil.press('Enter');
  await expect(toast(page)).toContainText('Seuil Bientôt : 45 jours');
  await page.getByRole('heading', { name: 'Rappels' }).click(); // sortir du champ
  await page.keyboard.press('Control+z');
  await expect(toast(page)).toContainText('Annulé : Seuil « Bientôt »');
  await expect(seuil).toHaveValue(avant);
  await expect(page.getByText(/Congélo v\d+\.\d+\.\d+/)).toBeVisible();
});

test('congélateur : colonne modifiable dans le tableau, Ctrl+Z', async ({ page }) => {
  const name = `Lieu PC ${Date.now() % 100000}`;
  await addOther(page, name);
  const sel = tableRow(page, name).getByRole('combobox', { name: 'Congélateur' });
  await expect(sel).toHaveValue('1');
  await sel.selectOption({ label: 'Garage' });
  await expect(toast(page)).toContainText('Modifié');
  await expect(tableRow(page, name).getByRole('combobox', { name: 'Congélateur' })).toHaveValue('2');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect(tableRow(page, name).getByRole('combobox', { name: 'Congélateur' })).toHaveValue('1');
});

test('accueil PC : quatre tuiles, le tableau tient dans la largeur', async ({ page }) => {
  await expect(page.locator('.tiles.desk .tile')).toHaveCount(4);
  await expect(page.locator('.tile.total')).toContainText('Au congélateur');
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(deborde).toBe(false);
});

test('courses sur PC : ajout au clavier, coche, quantité, Vérifier dans la barre latérale', async ({ page }) => {
  const name = `Clavier ${Date.now() % 100000}`;
  await expect(page.locator('.sidebar').getByRole('button', { name: 'Vérifier' })).toBeVisible();
  await page.locator('.sidebar').getByRole('button', { name: /Courses/ }).click();
  const champ = page.getByRole('combobox', { name: 'Article à ajouter' });
  await champ.fill(name);
  await champ.press('Enter');
  await expect(toast(page)).toContainText(`Ajouté aux courses : ${name}`);
  await expect(champ).toBeFocused(); // on peut enchaîner au clavier
  await expect(page.locator('.sidebar .badge')).toBeVisible(); // nombre d'articles à acheter
  await page.getByRole('spinbutton', { name: `Quantité de ${name}` }).fill('3');
  await page.getByRole('spinbutton', { name: `Quantité de ${name}` }).blur();
  await expect(toast(page)).toContainText('Quantité modifiée');
  await page.getByRole('checkbox', { name: `${name} dans le caddie` }).check();
  await expect(page.getByRole('heading', { name: /Dans le caddie/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Imprimer/ })).toBeVisible();
});

test('bilan sur PC : onglet de l\'historique, graphiques côte à côte, détail au survol', async ({ page, request }) => {
  const H = { 'x-device-id': 'e2e-bilan' }; // au moins une sortie : le bilan n'est pas vide
  const { id } = await (await request.post('/api/items', { headers: H, data: { produit: 'Frites bilan', categorie_id: 1 } })).json();
  await request.post(`/api/items/${id}/sortie`, { headers: H, data: {} });
  await page.locator('.sidebar').getByRole('button', { name: /Historique/ }).click();
  await page.getByRole('tab', { name: /Bilan/ }).click();
  await expect(page.getByRole('heading', { name: /Mois par mois/ })).toBeVisible();
  await page.locator('.col').nth(11).hover();
  await expect(page.locator('.bilan-tip')).toBeVisible();
  await page.getByText('Voir les chiffres').click();
  await expect(page.locator('details.tableau tbody tr')).toHaveCount(12);
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(w).toBeLessThanOrEqual(1440);
});

test('historique : au-delà de 300 sorties, « Voir les sorties plus anciennes » affiche la suite', async ({ page }) => {
  const H = { 'x-device-id': 'e2e-histoire' };
  const nom = `Ancien ${Date.now() % 100000}`;
  let id;
  for (let i = 0; i < 4; i++) id = (await (await page.request.post('/api/items', { headers: H, data: { produit: nom, categorie_id: 6, quantite: 80 } })).json()).id;
  // La plus ancienne sortie, puis 300 autres plus récentes (jetées : elles ne changent pas « Les plus mangés »).
  const premier = `${nom} premier`;
  await page.request.post('/api/items', { headers: H, data: { produit: premier, categorie_id: 6 } });
  const p = (await (await page.request.get('/api/state')).json()).stock.find((x) => x.produit === premier);
  await page.request.post(`/api/items/${p.id}/sortie`, { headers: H, data: { quantite: 'tout', motif: 'jeté' } });
  for (let i = 0; i < 300; i++) await page.request.post(`/api/items/${id}/sortie`, { headers: H, data: { quantite: 1, motif: 'jeté' } });
  await page.locator('.sidebar').getByRole('button', { name: /Historique/ }).click();
  await expect(page.locator('table.data tbody tr')).toHaveCount(300);
  await expect(page.locator('table.data', { hasText: premier })).toHaveCount(0);
  await page.getByRole('button', { name: 'Voir les sorties plus anciennes' }).click();
  await expect(page.locator('table.data tbody tr', { hasText: premier })).toHaveCount(1);
  await page.locator('table.data tbody tr', { hasText: premier }).getByRole('button', { name: 'Remettre' }).click();
  await expect(page.locator('#toast')).toContainText("date d'origine");
});

test('bilan : sans aucune sortie sur la période, les courses restent affichées', async ({ page }) => {
  await page.route('**/api/bilan*', async (route) => {
    const b = await (await route.fetch()).json();
    const zero = (m) => ({ ...m, mange: 0, jete: 0, absent: 0, gaspillage: null });
    await route.fulfill({ json: { ...b, ce_mois: zero(b.ce_mois), mois_precedent: null, total: zero(b.total), mois: b.mois.map(zero),
      plus_manges: [], plus_jetes: [], duree_moyenne: [],
      courses: { fois: 1, articles: 2, ranges: 0, plus_achetes: [{ produit: 'Lait', categorie_id: null, fois: 1 }] } } });
  });
  await page.locator('.sidebar').getByRole('button', { name: /Historique/ }).click();
  await page.getByRole('tab', { name: /Bilan/ }).click();
  await expect(page.getByRole('heading', { name: 'Courses' })).toBeVisible();
  await expect(page.getByText('articles achetés')).toBeVisible();
  await expect(page.getByText('Pas encore de sorties')).toHaveCount(0);
});

test('bilan : une période avec seulement des produits introuvables à la vérification les cite', async ({ page }) => {
  await page.route('**/api/bilan*', async (route) => {
    const b = await (await route.fetch()).json();
    const zero = (m) => ({ ...m, mange: 0, jete: 0, absent: 0, gaspillage: null });
    await route.fulfill({ json: { ...b, ce_mois: zero(b.ce_mois), mois_precedent: null, total: { ...zero(b.total), absent: 2 },
      mois: b.mois.map(zero), plus_manges: [], plus_jetes: [], duree_moyenne: [],
      courses: { fois: 0, articles: 0, ranges: 0, plus_achetes: [] } } });
  });
  await page.locator('.sidebar').getByRole('button', { name: /Historique/ }).click();
  await page.getByRole('tab', { name: /Bilan/ }).click();
  await expect(page.getByText(/2 paquets introuvables à la vérification/)).toBeVisible();
  await expect(page.getByText('Rien à montrer')).toHaveCount(0);
});

test('vérifier sur PC : −1 plusieurs fois ; quantité du tableau protégée si un téléphone l\'a changée', async ({ page }) => {
  const name = `VerifPC ${Date.now() % 100000}`;
  const { id } = await (await page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: name, categorie_id: 1, quantite: 5, congelateur_id: 1 } })).json();
  await page.reload();
  // Le tableau affiche 5 ; un téléphone en sort une ; la cellule modifiée ici ne l'écrase pas.
  const qty = tableRow(page, name).getByRole('spinbutton', { name: 'Quantité' });
  await expect(qty).toHaveValue('5');
  await page.request.post(`/api/items/${id}/sortie`, { headers: { 'x-device-id': 'autre' }, data: {} });
  await qty.fill('6');
  await qty.press('Tab');
  await expect(toast(page)).toContainText('il en reste 4');
  await expect(qty).toHaveValue('4');

  await page.locator('.sidebar').getByRole('button', { name: /Vérifier/ }).click();
  const zone = page.locator('.desk-block');
  const commencer = page.locator('#view').getByRole('button', { name: /Commencer la vérification/ });
  if (await commencer.count()) await commencer.click();
  await zone.getByRole('button', { name: /Cuisine/ }).click();
  await zone.locator('.cat-tab').first().click();
  const ligne = page.locator('.inv-item', { hasText: name });
  await ligne.getByRole('button', { name: 'Une de moins' }).click();
  await expect(ligne).toContainText('3 paquets');
  await ligne.getByRole('button', { name: 'Une de moins' }).click();
  await expect(ligne).toContainText('2 paquets');
  await zone.getByRole('button', { name: 'Terminer' }).click();
  await expect(sheet(page)).toContainText(`${name} × 2`);
});

test('PC : tuile « Urgent à manger », paquet acheté surgelé repéré dans le tableau', async ({ page }) => {
  const name = `SurgelePC ${Date.now() % 100000}`;
  await page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: name, categorie_id: 3, surgele_mois: 24 } });
  await page.reload();
  await expect(page.locator('.tile.depasse')).toContainText('Urgent à manger');
  await expect(tableRow(page, name).locator('[title="acheté surgelé"]')).toBeVisible();
  await tableRow(page, name).getByRole('button', { name: 'Fiche' }).click();
  await expect(sheet(page)).toContainText('Se garde 24 mois');
  // « à manger aujourd'hui » est le texte le plus long de la colonne État : le tableau reste aligné sur les tuiles.
  const now = new Date(); const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const { id } = await (await page.request.post('/api/items', { headers: { 'x-device-id': 'e2e' }, data: { produit: `${name} jour`, categorie_id: 2 } })).json();
  await page.route('**/api/state', async (route) => {
    const r = await route.fetch(); const s = await r.json();
    Object.assign(s.stock.find((i) => i.id === id), { date_limite: today, jours_restants: 0, statut: 'depasse', surgele_mois: 12, prolongation_mois: 1 });
    await route.fulfill({ response: r, json: s });
  });
  await page.reload();
  await expect(tableRow(page, `${name} jour`)).toContainText("à manger aujourd'hui");
  const droite = (l) => l.evaluate((e) => Math.round(e.getBoundingClientRect().right));
  expect(await droite(page.locator('table.data'))).toBeLessThanOrEqual(await droite(page.locator('.tile').last()) + 1);
});

test('courses sur PC : un article déjà acheté revient avec sa rubrique', async ({ page }) => {
  const name = `Tisane ${Date.now() % 100000}`;
  const H = { 'x-device-id': 'e2e' };
  const { id } = await (await page.request.post('/api/courses', { headers: H, data: { produit: name, rayon: 'boissons' } })).json();
  await page.request.patch(`/api/courses/${id}`, { headers: H, data: { caddie: true } });
  await page.request.post('/api/courses/terminer', { headers: H, data: {} });
  await page.reload();
  await page.locator('nav, aside').getByRole('button', { name: /Courses/ }).first().click();
  const champ = page.getByRole('combobox', { name: 'Article à ajouter' });
  await expect(page.locator(`#articles-connus option[value="${name}"]`)).toHaveCount(1);
  await champ.fill(name.toLowerCase());
  await expect(page.locator('[data-form="course-pc"] select[name="cat"]')).toHaveValue('boissons'); // celui du formulaire, pas ceux des lignes
  await champ.press('Enter');
  await expect(page.locator('.courses-table tr', { hasText: name }).getByRole('combobox', { name: /Rubrique/ })).toHaveValue('boissons');
});

test('PC : « Sorti » corrigé en « Jeté » dans le tableau de l\'historique', async ({ page }) => {
  const name = `MotifPC ${Date.now() % 100000}`;
  const H = { 'x-device-id': 'e2e' };
  const { id } = await (await page.request.post('/api/items', { headers: H, data: { produit: name, categorie_id: 3 } })).json();
  await page.request.post(`/api/items/${id}/sortie`, { headers: H, data: {} });
  await page.locator('.sidebar').getByRole('button', { name: 'Historique' }).click();
  const ligne = page.locator('table.data tr', { hasText: name });
  const motif = ligne.getByRole('combobox', { name: /Sorti ou jeté/ });
  await expect(motif).toHaveValue('consommé');
  await motif.selectOption('jeté');
  await expect(page.locator('#toast')).toContainText(`Jeté, pas mangé : ${name}`);
  await expect(motif).toHaveValue('jeté');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('PC : vider un congélateur depuis les Réglages', async ({ page }) => {
  const H = { headers: { 'x-device-id': 'e2e' } };
  const nom = `PannePC ${Date.now() % 100000}`;
  await page.request.post('/api/congelateurs', { ...H, data: { nom } });
  const id = (await (await page.request.get('/api/state')).json()).congelateurs.find((f) => f.nom === nom).id;
  for (let k = 0; k < 15; k++) await page.request.post('/api/items', { ...H, data: { produit: `${nom} p${k}`, categorie_id: 2, congelateur_id: id } });
  await page.reload();
  await page.locator('.sidebar').getByRole('button', { name: 'Réglages' }).click();
  await page.locator(`[data-lieuvider="${id}"]`).click();
  const sh = page.locator('#sheet-root .sheet');
  await expect(sh.getByRole('button', { name: 'Jeter (15)' })).toBeInViewport({ ratio: 1 });
  await sh.getByRole('button', { name: 'Garage' }).click();
  await expect(page.locator('#toast')).toContainText('15 produits → Garage');
  await expect(sh).toHaveCount(0);
  const stock = (await (await page.request.get('/api/state')).json()).stock.filter((i) => i.produit.startsWith(nom));
  await page.request.post('/api/sorties', { ...H, data: { ids: stock.map((i) => i.id), motif: 'jeté' } });
  await page.request.post(`/api/congelateurs/${id}/retirer`, { ...H, data: {} });
});

test('courses sur PC : rubrique automatique, inconnue à classer, modifiable dans le tableau', async ({ page }) => {
  const n = Date.now() % 100000;
  await page.locator('.sidebar').getByRole('button', { name: /Courses/ }).click();
  const champ = page.getByRole('combobox', { name: 'Article à ajouter' });
  const choix = page.getByRole('combobox', { name: 'Rubrique', exact: true });
  await expect(choix.locator('option')).toHaveCount(13); // automatique + 12
  await champ.fill(`Shampoing ${n}`);
  await expect(choix).toHaveValue('hygiene');
  await champ.press('Enter');
  await expect(page.getByRole('combobox', { name: `Rubrique de Shampoing ${n}` })).toHaveValue('hygiene');
  await champ.fill(`Zigoto ${n}`);
  await expect(choix).toHaveValue('');
  await champ.press('Enter');
  const sel = page.getByRole('combobox', { name: `Rubrique de Zigoto ${n}` });
  await expect(sel).toHaveValue('a_classer');
  await sel.selectOption('epicerie');
  await expect(toast(page)).toContainText('Épicerie');
  await expect(sel).toHaveValue('epicerie');
  await expect(sel.locator('option')).toHaveCount(12);
});
