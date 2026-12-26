# API Congélo

API REST JSON servie sur le même port que l'interface (`3002`), préfixe `/api`.

- Chaque appel qui modifie des données envoie l'en-tête `X-Device-Id` (identifiant aléatoire de l'appareil, gardé dans le navigateur). Il sert à l'annuler / rétablir **par appareil**.
- Erreurs : statut HTTP 4xx/5xx et corps `{ "error": "message lisible en français" }`.
- Dates : `AAAA-MM-JJ` ; horodatages : ISO local `AAAA-MM-JJTHH:MM:SS`.
- Toute modification renvoie `{ ok: true, journalId }` et est enregistrée dans `journal` (annulable).

## Santé

| Méthode | Route | Réponse |
|---|---|---|
| GET | `/api/health` | `{ ok, version, db: "ok" }` — 200 si la base répond |

## État de l'écran principal

| GET | `/api/state` |
|---|---|

Réponse :
```json
{
  "version": "0.5.0",
  "today": "2026-12-12",
  "categories": [{ "id": 1, "nom": "Légumes", "icone": "🥦", "duree_mois": 10 }],
  "congelateurs": [{ "id": 1, "nom": "Cuisine", "ordre": 1, "produits": 9 }],
  "stock": [{ "id": 3, "produit": "Steak haché", "categorie_id": 3, "quantite": 2,
              "congele_le": "2026-11-01", "prolongation_mois": 0, "surgele_mois": null, "duree_mois": 2, "duree_source": "perso", "verifie_le": null, "congelateur_id": 1,
              "date_limite": "2027-01-01", "jours_restants": 20, "statut": "bientot" }],
  "tuiles": { "depasse": 0, "bientot": 1, "ok": 5 },
  "habituels": { "1": ["Haricots verts", "Petits pois"] },
  "habituels_tous": [{ "produit": "Steak haché", "categorie_id": 3 }],
  "reglages": { "seuil_alerte_jours": 30, "inventaire_rappel_mois": 3 },
  "undo": { "canUndo": true, "canRedo": false, "undoLabel": "Ajout Steak haché", "redoLabel": null, "fenetre_min": 10 },
  "durees_perso": { "3|steak hache": 2 },
  "sauvegarde": { "alerte": false, "derniere": "2026-12-12T03:00:00", "message": null },
  "inventaire": { "enCours": null, "dernier": "2026-10-01T10:00:00", "rappel": false, "progression": null, "ecarts": [] }
}
```

## Congélateur

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| POST | `/api/items` | `{ produit, categorie_id, quantite=1, congele_le=aujourd'hui, poids_g=null, surgele_mois=null, congelateur_id=premier }` | Ajoute ; si même produit, catégorie, date, poids, origine et congélateur existent déjà, augmente la quantité. `poids_g` : grammes d'un paquet, 1 à 20000, facultatif (400 sinon). `congelateur_id` inconnu ou retiré : 400. `duree_mois` (facultatif, 1 à 24, D-038) : durée choisie, retenue pour ce produit dans sa catégorie (400 sinon) ; même action à annuler que l'ajout. `surgele_mois` (facultatif, 1 à 24, D-040) : paquet acheté surgelé, durée pour ce paquet seulement (400 sinon) |
| PUT | `/api/durees` | `{ produit, categorie_id, duree_mois: number \| null }` | Durée choisie pour un produit (D-038) ; `null` ou la durée conseillée = l'oublier. Renvoie `duree: { mois, source, fourchette }` (`source` : `perso`, le nom de la source du conseil, ou `null` pour la durée de la catégorie). Annulable (libellé « Durée : Poulet, 6 mois »). 400 si hors 1 à 24 |
| PATCH | `/api/items/:id` | `{ produit?, quantite?, quantite_vue?, congele_le?, categorie_id?, poids_g?, surgele_mois?, congelateur_id? }` | Modifie, seulement les champs envoyés (`quantite_vue` : quantité affichée avant la correction ; si elle a changé ailleurs, 409 et rien n'est modifié ; `poids_g: null` efface le poids, `surgele_mois: null` = congelé maison). Changer `congelateur_id` = déplacer (libellé « Poulet → Garage ») |
| POST | `/api/items/:id/sortie` | `{ quantite=1 \| "tout", motif="consommé" }` ou `{ grammes, motif? }` | Sort et archive (`motif` : `consommé`, `jeté`). Avec `grammes` : sort une partie d'un paquet (D-028), renvoie `{ grammes, reste_g, id }` (`id` = ligne du paquet entamé). 400 si le poids du paquet est inconnu ou si `grammes` ≥ poids du paquet |
| POST | `/api/items/:id/prolonger` | `{ mois=1 }` | Repousse la date limite |
| POST | `/api/deplacements` | `{ ids: [..], de, congelateur_id }` | « Vider » (D-043) : déplace tous ces produits du congélateur `de` vers `congelateur_id`, en une seule action annulable. Seuls ceux encore dans `de` bougent. Renvoie `traites`. 400 sans produit ou sans autre congélateur ; 409 s'il n'en reste aucun dans `de` |
| POST | `/api/sorties` | `{ ids: [..], motif, de? }` | « Tout traiter » : sort toute la quantité de chaque produit. Avec `de` (« Vider ») : seulement ceux encore dans ce congélateur, 409 s'il n'en reste aucun. Renvoie `traites` et `derniers: [{ produit, categorie_id }]` : produits consommés dont il ne reste rien et absents de la liste de courses |

## Congélateurs (D-026)

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| POST | `/api/congelateurs` | `{ nom }` | Crée (30 caractères au plus). Nom déjà pris : 400 ; nom d'un congélateur retiré : il revient |
| PATCH | `/api/congelateurs/:id` | `{ nom }` | Renomme. Nom déjà pris : 400 |
| POST | `/api/congelateurs/:id/retirer` | — | Masque un congélateur vide. 400 s'il contient des produits ou si c'est le dernier |

Toutes ces actions s'annulent. Annuler la création d'un congélateur qui contient des produits : 409.

## Archives (historique des sorties)

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/bilan?mois=12` | Bilan (D-034) sur 3, 6 ou 12 mois (autre valeur : 12) : `{ periode_mois, depuis, ce_mois, mois_precedent, total, mois[{mois, mange, jete, absent}], plus_manges[], plus_jetes[], duree_moyenne[{categorie_id, jours, portions}], courses{fois, articles, ranges, plus_achetes[]} }`. `ce_mois` / `total` ont `gaspillage` (% ou `null`). Sorties `statut = 'sorti'` uniquement |
| GET | `/api/archives?categorie_id=&congelateur_id=&depuis=&jusqu=&limit=200&offset=0` | Sorties, plus récentes en premier (statut `sorti` uniquement), avec `congelateur` (nom). `limit` : 200 par défaut, 5000 au plus ; `offset` : sorties à sauter (pages de 300 dans l'interface) |
| POST | `/api/archives/:id/restaurer` | Remet au congélateur avec la date d'origine ; l'archive passe en `restauré` |
| PATCH | `/api/archives/:id` | `{ motif: "consommé" \| "jeté" }` : corrige le motif, sans toucher au stock ; annulable (D-042). 400 pour un absent à la vérification, une partie de paquet ou une ligne retirée |
| POST | `/api/archives/:id/supprimer` | Retire la sortie de l'historique (erreur de saisie) sans remettre le produit ; l'archive passe en `supprimé` ; annulable. 400 si déjà retirée |

## Annuler / Rétablir

| Méthode | Route | Effet |
|---|---|---|
| POST | `/api/undo` | Annule la dernière action de l'appareil, si elle date de moins de 10 minutes (D-037) |
| POST | `/api/redo` | Rétablit la dernière action annulée de l'appareil, si elle a été annulée il y a moins de 10 minutes |

400 « Rien à annuler depuis 10 minutes… » au-delà de la fenêtre. `undo` (dans `/api/state` et `/api/courses`) : `{ canUndo, canRedo, undoLabel, redoLabel, fenetre_min }`, déjà filtré par la fenêtre.

409 si le produit a été modifié depuis par un autre appareil, ou si la sortie à annuler a été restaurée depuis l'historique ailleurs. Après annuler / rétablir, la sauvegarde automatique est reprogrammée.

## Inventaire

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| POST | `/api/inventaire/demarrer` | — | Démarre (ou reprend) un inventaire |
| POST | `/api/inventaire/verifier` | `{ item_id, action: "present" \| "absent" \| "quantite", ecart?, quantite? }` | Vérifie un produit. Avec `"quantite"` : `ecart` (−1, +1…) s'ajoute à la quantité actuelle (400 si le résultat est inférieur à 1), ou `quantite` la fixe (0 = absent). Renvoie `quantite`, ou `deja: true` si déjà vérifié présent |
| POST | `/api/inventaire/retrouver` | `{ item_id \| archive_id, congelateur_id?, quantite=tout }` | « Il est ici » (D-039) : déplace dans ce congélateur un produit rangé ailleurs (`item_id`) ou noté absent pendant cette vérification (`archive_id`, voir `inventaire.ecarts`), avec sa date d'origine, et le marque vérifié. 400 sans vérification en cours ou si la quantité est invalide, 404 s'il n'est plus noté absent |
| POST | `/api/inventaire/categorie-ok` | `{ categorie_id, congelateur_id? }` | « ✔ Tout bon » pour la catégorie (dans ce congélateur seulement si `congelateur_id`) |
| POST | `/api/inventaire/terminer` | — | Clôture et renvoie le résumé |

## Liste de courses (D-032)

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| GET | `/api/courses` | — | `{ liste, suggestions, caddie, base_id, undo }` — léger, pour la synchronisation toutes les 5 s. `liste` : articles `a_acheter` puis `caddie`, dans l'ordre du magasin, avec `rayon` (rubrique, toujours renseignée, D-044), `categorie_id` (catégorie du congélateur, null si l'article ne se congèle pas), `garder` (0 / 1) et `au_congelateur` (`{ portions, lieux: [noms] }` ou null ; seulement pour `a_acheter`, null si `garder`, D-036) ; `suggestions` : `{ produit, categorie_id, raison: "fini" \| "presque", consommations }` |
| POST | `/api/courses` | `{ produit, categorie_id?: number \| null, rayon?: string, quantite?, origine?: "manuel" \| "dernier" \| "suggestion" }` | Ajoute ; déjà « à acheter » : quantité ajoutée (manuel) ou rien (`deja: true`). Sans `rayon` : rubrique devinée (dernière choisie par le foyer, sinon d'après le nom, sinon `a_classer`) ; 400 « Rubrique inconnue. » si elle n'existe pas. Sans `categorie_id` (ou null) : déduite, null si l'article ne se congèle pas. Renvoie `rayon` et `au_congelateur` (voir GET). Variante `{ articles: [{ produit, categorie_id?, rayon? }], origine? }` : plusieurs articles en une seule action (un seul « Annuler »), ceux déjà sur la liste sont ignorés ; renvoie `ids` |
| PATCH | `/api/courses/:id` | `{ caddie?: boolean, quantite?, ajout?, garder?: boolean, rayon?, base? }` | Coche / décoche (idempotent : peut être renvoyé après une coupure), change la quantité (`quantite` : valeur ; `ajout` : écart, −1 / +1, borné de 1 à 99, D-041) ; `garder: true` = acheter quand même malgré « déjà au congélateur » (annulable) ; `rayon` : change la rubrique et redéduit la catégorie du congélateur (annulable, retenu pour la prochaine fois, D-044). 404 si l'article n'est plus sur la liste ; 409 si `base` (identifiant de base au moment de la coche) ne correspond plus : la base a été restaurée depuis |
| POST | `/api/courses/:id/retirer` | — | Retire (état `retire`, la ligne reste) |
| POST | `/api/courses/terminer` | `{ ranger: [id \| { id, quantite?, congelateur_id?, poids_g?, surgele_mois? }], congelateur_id? }` | Caddie → acheté ; les articles de `ranger` (avec catégorie) entrent au congélateur, congelés aujourd'hui. Sans précision : quantité achetée, congélateur commun, sans poids, congelé maison (D-041). 400 si caddie vide, article non rangeable ou valeur invalide (rien n'est alors modifié). Une seule action à annuler |

`/api/state` contient aussi `courses` (même forme) et `base_id` (identifiant de la base, renouvelé à chaque restauration et remise à zéro), et `POST /api/items/:id/sortie` renvoie `reste` (paquets restants de ce produit) , `sur_liste` et `fait_maison` (plat préparé jamais acheté, D-041) : l'interface propose les courses quand `reste = 0`, sauf pour un plat fait maison.

`/api/state` contient `courses_memoire` : `[{ produit, categorie_id, rayon, fois }]`, les articles déjà mis sur la liste et pas retirés (200 au plus), du plus au moins fréquent sur un an (D-041).

Rubriques (`rayon`, liste dans `web/rayons.js`) : `fruits_legumes`, `boulangerie`, `viandes`, `poisson`, `cremerie`, `surgeles`, `epicerie`, `petit_dej`, `boissons`, `entretien`, `hygiene`, `animaux`, et `a_classer` (non reconnu). L'ancienne valeur `autres` est encore acceptée en entrée : elle équivaut à « pas de rubrique donnée ».

`categories` : 1 Légumes, 2 Plats préparés, 3 Viandes, 4 Poisson, 5 Desserts, 7 Pains et pâtes, 8 Beurre et fromage, puis 6 « À classer » (en dernier). `historique_a_classer` : vrai si une ligne de l'historique est encore « À classer ».

## Réglages

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/reglages` | Réglages, durées par catégorie, réglages de sauvegarde (mot de passe jamais renvoyé : `nextcloud_mdp_enregistre: true/false`) |
| PUT | `/api/reglages` | `{ seuil_alerte_jours?, inventaire_rappel_mois?, durees?: {categorie_id: mois}, sauvegarde?: {...} }` → `{ ok, journalId, prochaine, mdp_efface? }`. Tout est facultatif : seul ce qui est envoyé change (l'interface envoie un réglage à la fois, D-046). Un seul réglage : l'annulation porte son nom (« Durée Viandes »). `mdp_efface: true` : l'adresse ou l'utilisateur Nextcloud a changé sans nouveau mot de passe, celui enregistré a été effacé. `nextcloud_url` : la page collée avec l'adresse (« …/apps/files », « …/login ») est retirée ; sans `http://` ou `https://` : 400. |

## Sauvegardes

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/sauvegardes` | Liste locale + Nextcloud, `journal` (50 dernières opérations), `maj` (copies d'avant mise à jour), `base: { taille_octets, archives, entretien_le }`, `voyants: { local, nextcloud }` avec chacun `{ etat: "ok" \| "echec" \| "attente" \| "inactif", message, le }` (Nextcloud : connexion vérifiée à chaque appel) |
| POST | `/api/sauvegardes/maintenant` | Sauvegarde immédiate, suivie de l'entretien de la base s'il est dû (au plus une fois par semaine) |
| POST | `/api/sauvegardes/tester-nextcloud` | Teste l'accès WebDAV avec les réglages enregistrés |
| POST | `/api/raz` | `{ confirmation: "RAZ" }` — sauvegarde locale puis vide congélateur, historique, inventaires et pile annuler ; garde réglages et catégories. 400 sans confirmation ; 500 et rien d'effacé si la sauvegarde échoue. Renvoie `{ produits, archives, sauvegarde, message }` |
| GET | `/api/sauvegardes/copie` | Copie fraîche de la base (`application/gzip`, `congelo_AAAA-MM-JJ_HH-MM.db.gz`) à enregistrer sur l'appareil ; rien n'est gardé sur le serveur ; notée au journal (`telechargement`, destination `ordinateur`) |
| POST | `/api/sauvegardes/importer` | Corps brut `application/octet-stream` (`.db.gz` ou `.db`, 200 Mo max), en-tête facultatif `X-Nom-Fichier` (encodé URI). Vérifiée (SQLite, intégrité, tables), rangée en `congelo_…-import.db.gz` avec les sauvegardes locales, jamais effacée par la rotation. Ne remplace rien. 400 si ce n'est pas une sauvegarde Congélo |
| POST | `/api/sauvegardes/restaurer` | `{ source: "local" \| "nextcloud" \| "maj", fichier }` (`maj` = copie `avant-maj_congelo.db.AAAA-MM-JJ_HH-MM-SS` faite par update.sh, listée dans `maj` de `GET /api/sauvegardes`) — sauvegarde l'état actuel puis restaure ; 500 et aucun changement si cette sauvegarde préalable échoue |

## Exports (PC)

| GET | `/api/export/stock.csv` (dernière colonne : « Acheté surgelé (mois) ») · `/api/export/archives.csv` |
|---|---|

CSV séparateur `;`, UTF-8 avec BOM.
