# AGENTS.md — Congélo

Instructions pour tout agent IA (ou développeur) qui travaille sur ce dépôt.
À lire en entier avant la première modification.

## 1. Le produit en une phrase

Congélo gère le contenu d'un congélateur familial depuis le téléphone, **d'une seule main, au pouce** :
ajouter en 3 touches sans surprise (choisir, puis valider), sortir en 1 geste, voir d'un coup d'œil quoi consommer en premier.

La cible réelle : un foyer où personne ne prendra le temps de remplir un formulaire.
**Chaque touche en plus est un bug.**

## 2. Règles d'or (non négociables)

1. **Pouce d'abord** : tout élément interactif est dans la moitié basse de l'écran. Cibles ≥ 48 px.
2. **3 touches pour ajouter** un produit habituel : « + », le produit (simple choix, rien n'est encore ajouté), puis « Ajouter … » qui valide (D-022). Le panneau s'ouvre sur les habituels de toutes les catégories (D-042). Paquets et date sont facultatifs. Ne jamais ajouter d'autre étape obligatoire.
3. **1 geste pour sortir** (balayage). Pas de boîte de confirmation : on propose « Annuler » à la place.
   Un produit rangé = un ou plusieurs **paquets** : c'est le seul mot de l'interface (jamais « portion », D-042).
4. **Date du jour par défaut** pour la congélation. Le mode inventaire permet une autre date (voir docs/CONNAISSANCES.md §4).
   La vérification du congélateur (inventaire complet, §4 bis) se fait en une touche par produit, catégorie par catégorie. Dans l'interface, on dit « Vérifier », jamais « inventaire ».
   Le poids d'un paquet est facultatif (D-023) : jamais obligatoire dans l'ajout.
5. **Droit à l'erreur** : toute action est réversible — annuler / rétablir (undo / redo), et restauration depuis l'historique avec la date d'origine.
6. **Pas de photo, pas de compte, pas de saisie de date limite.** La date limite est toujours calculée.
7. **Stock partagé** : une seule base sur le serveur, tous les téléphones du foyer voient la même chose.
8. **HTTP simple, accès via Tailscale** : pas de HTTPS, pas de port ouvert sur Internet. L'appli demande une connexion au serveur (Wi-Fi maison ou Tailscale). Pas de service worker ni de mode hors connexion (impossibles sans HTTPS) : en cas de perte réseau, afficher un message clair et ne rien perdre de la saisie en cours. Seule exception assumée (D-032) : au magasin, les coches de la liste de courses sont gardées sur le téléphone (`localStorage`) et envoyées dès que le serveur répond, avec un indicateur « en attente ».
9. **Smartphone d'abord** : l'appli est conçue et optimisée pour Android et iPhone, au pouce. Le PC a accès à **toutes les fonctions** (ajout, sortie, modification, restauration, réglages), avec une mise en page adaptée à la souris et au clavier.
10. **Rien ne disparaît** : tout ce qui sort du congélateur est archivé pour toujours dans `archives`, base du Bilan (D-034).
11. **Base très simple et lisible** : 5 tables en français (`categories`, `congelateurs`, `congelateur`, `archives`, `courses`), voir docs/CONNAISSANCES.md §7. La liste de courses (D-032) : rien n'y est effacé, un article acheté ou retiré change d'état. Plusieurs congélateurs (D-026) : chaque produit sait où il est rangé ; avec un seul congélateur, l'appli n'en parle pas.
12. **Sauvegardes à la pro** : locale + Nextcloud, planifiées et réglables dans l'appli (voir docs/CONNAISSANCES.md §8). Une sauvegarde ne bloque jamais l'appli ; un échec s'affiche sur l'écran principal.

## 2 bis. Deux mises en page, mêmes fonctions

| | Écran tactile : smartphone (prioritaire) et tablette | PC bureau |
|---|---|---|
| Détection (D-045) | Tout le reste, quelle que soit la largeur. À partir de 700 px (tablette, téléphone couché) : listes sur 2 colonnes, panneaux centrés | Écran ≥ 1024 px **et** souris (`pointer: fine`). Moins de 1440 px : marges resserrées ; moins de 1300 px : catégorie en icône, « Congelé le » dans la fiche |
| Ajout, sortie, modification, inventaire, réglages | Oui, au pouce | Oui, souris et clavier |
| Alertes | Résumé en haut + sections « Urgent à manger / Bientôt / Tranquille » (D-020, D-040) | Tuiles en grand, en haut |
| Stock | Une colonne, triée par urgence | Tableau : recherche, tri par colonne, regroupement par catégorie, modification directe dans les cellules |
| Historique des sorties | Onglet « Historique » (« Sorties » / « Bilan ») | Tableau complet avec filtres par date et catégorie ; « Bilan » en grille |
| Annuler / Rétablir | Boutons ↶ ↷ dans la barre du bas | Boutons ↶ ↷ + Ctrl+Z / Ctrl+Y |
| Liste de courses | Onglet « Courses » : une touche = dans le caddie, balayage = retirer, « × 1 » = quantité, « Terminer » range au congélateur | Liste à cocher, quantités modifiables, ajout au clavier, impression |
| Vérifier | Bouton « 📋 Vérifier » dans la zone pouce de l'écran Stock, à part des filtres | Barre latérale |
| Réglages (D-046) | Sommaire au pouce, une partie à la fois ; chaque réglage s'enregistre tout seul, avec « Annuler » | Sommaire à gauche, partie à droite |
| Impression, export CSV | Non | Oui |
| Synchronisation | Immédiate ; toutes les 5 s sur l'écran Courses | Immédiate (rafraîchissement auto toutes les 30 s ; 5 s sur l'écran Courses) |

- Une seule base de code et une seule URL (`http://192.168.0.59:3002`) ; l'interface s'adapte à l'appareil.
- Toute fonctionnalité est d'abord conçue et validée sur smartphone, puis déclinée sur PC.
- Tester la vue mobile sur 360×800 (Android) et 390×844 (iPhone), Safari iOS et Chrome Android : `npm run e2e` (projets `android` et `iphone`, WebKit pour Safari).
- Tester la vue bureau sur 1440×900 et 1366×768, Chrome et Edge : `npm run e2e` (projets `pc` et `petit-pc`).
- Tablette et téléphone couché : `e2e/formats.spec.js` (projets `ipad-debout`, `ipad-couche`, `tablette-android`, `telephone-couche`). Ne jamais choisir la mise en page sur la largeur seule : même condition dans `app.js` (`PC`) et `styles.css`.
- Téléphone couché : les commandes tiennent sur une ligne au-dessus de la barre du bas (deux pour « Vérifier » ou avec un bandeau).
- **Zone pouce (smartphone)** : toutes les commandes d'un écran sont dans la zone fixe au-dessus de la barre du bas ; le haut de l'écran ne sert qu'à lire. Le test e2e « pouce d'abord » le vérifie.
- Côté iPhone : installation via Safari → Partager → « Sur l'écran d'accueil » ; respecter les zones sûres (`env(safe-area-inset-bottom)`) pour que le « + » ne soit pas sous la barre d'accueil.

Si une demande contredit une de ces règles, signale-le avant de coder.

## 3. Stack (voir docs/DECISIONS.md)

| Couche | Choix |
|---|---|
| Front | Page web mobile, raccourci sur l'écran d'accueil, HTML/CSS/JS sans framework lourd (Preact ou vanilla) |
| Back | Node.js 24 LTS avec Fastify, API REST JSON |
| Base | SQLite (fichier unique dans un volume Docker) |
| Déploiement | Docker Compose dans `/opt/congelo` (hors Dockge, D-015), scripts `install.sh` / `update.sh`, port hôte **3002** |
| Planification | `croner` (tâches à heure fixe, fuseau Europe/Paris) |
| Nextcloud | WebDAV avec `fetch` natif (PROPFIND, MKCOL, PUT, DELETE), sans bibliothèque |
| Tests | `node:test` intégré (`npm test` : logique, API, sauvegardes) + Playwright (`npm run e2e` : parcours Android, iPhone, PC, petit PC, tablettes, téléphone couché) |

## 4. Arborescence attendue

```
congelo/
├── AGENTS.md
├── README.md
├── CHANGELOG.md
├── compose.yaml
├── Dockerfile
├── scripts/
│   ├── install.sh         # installation sur le serveur Docker
│   └── update.sh          # mise à jour, sauvegarde, retour arrière, prune
├── docs/
│   ├── MODE-EMPLOI.md     # mode d'emploi illustré, pour le foyer
│   ├── captures/          # captures d'écran du README et du mode d'emploi
│   ├── CONNAISSANCES.md   # règles métier, modèle de données, glossaire
│   ├── API.md             # contrat de l'API REST
│   └── DECISIONS.md       # journal des décisions (ADR)
├── .env.dev               # réglages de développement local (aucun vrai secret)
├── playwright.config.js   # formats testés : Android, iPhone, PC, petit PC, tablettes, téléphone couché
├── e2e/                   # tests de bout en bout (parcours dans le navigateur)
├── server/                # API Fastify + SQLite
│   ├── migrations/        # 001_init.sql, 002_poids.sql, 003_desserts_divers.sql, 004_congelateurs.sql, 005_courses.sql, 006_rayons_garder_annule.sql, 007_achete_surgele.sql, 008_partie_paquet.sql, 009_rubriques.sql… : appliquées au démarrage
│   ├── src/               # index.js (entrée), app.js (routes), service.js (métier), backup.js, db.js, classement.js (reclassement de la migration 009), crypto.js
│   └── test/
└── web/                   # interface web (mobile + PC)
    ├── index.html
    ├── app.js
    ├── logic.js           # règles métier pures, partagées avec le serveur
    ├── rayons.js          # rubriques des courses et classement d'après le nom, partagés avec le serveur
    ├── styles.css
    ├── theme.js           # thème Auto / Clair / Sombre, appliqué avant l'affichage
    └── manifest.webmanifest   # icône et nom pour l'écran d'accueil
```

## 5. Commandes

```bash
npm install          # dépendances
npm run dev          # serveur + front en local, http://localhost:3002 (réglages dans .env.dev)
npm test             # tests unitaires et API
npm run e2e:install  # une fois : navigateurs de Playwright (Chromium, WebKit)
npm run e2e          # parcours de bout en bout (base neuve à chaque lancement)
docker compose up -d --build   # production locale
sudo ./scripts/install.sh      # première installation sur le serveur
sudo ./scripts/update.sh       # mise à jour sur le serveur
```

**Obligatoire** : le serveur expose `GET /api/health` (réponse 200 quand la base est accessible). Les scripts et le healthcheck Docker s'en servent pour valider une mise à jour ou revenir en arrière.
Variables d'environnement : `PORT`, `DB_PATH`, `BACKUP_DIR` (`/backups`), `CONGELO_SECRET` (fichier `.env`, généré par install.sh, jamais dans git).
Le point d'entrée est `server/src/index.js` ; la base est au chemin `DB_PATH` (`/data/congelo.db` dans le conteneur), le port dans `PORT` (3002).

## 6. Conventions

- **Langue** : interface et docs en français. Code (variables, fonctions) en anglais.
- **Dates** : stockées en ISO `YYYY-MM-DD` (date locale Europe/Paris, sans heure pour la congélation).
- **Calculs métier** (date limite, statut d'alerte) : une seule fonction pure, côté serveur ET partagée avec le front, testée unitairement. Jamais dupliquée.
- **Commits** : Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- **Versions** : SemVer. Toute modification visible par l'utilisateur ajoute une ligne dans `CHANGELOG.md` sous `[Non publié]`.
- **Publier une version** : tests verts, puis le numéro dans `package.json`, `package-lock.json`, le badge du README et l'exemple de `docs/API.md` ; `[Non publié]` du CHANGELOG devient `[X.Y.Z] — date` ; commit `chore: version X.Y.Z`, étiquette `vX.Y.Z`, push sur `main` (c'est ce que `update.sh` récupère).
- **Décision structurante** (techno, modèle de données, règle métier) : une entrée dans `docs/DECISIONS.md`.
- **Règle métier modifiée** : mettre à jour `docs/CONNAISSANCES.md` dans le même commit.

## 6 bis. Exigences « pro » transverses

- **Migrations de base** : schéma versionné (`PRAGMA user_version`), migrations SQL numérotées dans `server/migrations/`, appliquées au démarrage, après une sauvegarde automatique. Jamais de perte de données à la mise à jour.
- **Contrat d'API d'abord** : écrire `docs/API.md` (routes, entrées, sorties, erreurs) avant de coder les routes.
- **Version visible** : numéro de version (SemVer, issu de `package.json`) affiché dans Réglages et renvoyé par `/api/health`.
- **Export** : CSV du stock et des archives depuis le PC (séparateur `;`, UTF-8 avec BOM pour Excel).
- **Journaux** : journaux structurés en JSON sur la sortie standard (`docker compose logs`), sans aucun secret.
- **Accessibilité** : contrastes AA, libellés sur les boutons-icônes, taille de texte du téléphone respectée.
- **Thème** : clair / sombre selon le réglage du téléphone par défaut (« Auto »), ou choisi dans Réglages → Apparence (D-025).

## 7. Définition de « terminé »

Une fonctionnalité est terminée quand :

- [ ] elle respecte les règles d'or du §2 ;
- [ ] elle est testée (unitaire pour la logique, e2e pour le parcours) ;
- [ ] elle fonctionne sur un écran de 360 px de large, d'une main ;
- [ ] le CHANGELOG est à jour ;
- [ ] la base de connaissances est à jour si une règle métier a bougé ;
- [ ] le mode d'emploi (`docs/MODE-EMPLOI.md`) explique la fonctionnalité, en mots simples, et ses captures montrent l'écran actuel.

## 8. À ne pas faire

- Ajouter un champ obligatoire dans le parcours d'ajout.
- Ajouter une fenêtre de confirmation (utiliser « Annuler »). Seules exceptions : la restauration d'une sauvegarde (D-019) et la remise à zéro (D-022), qui remplacent ou vident toute la base.
- Mettre un bouton d'action en haut de l'écran.
- Ajouter un bouton « Enregistrer » dans les réglages : chaque réglage s'enregistre dès qu'on le change, avec « Annuler » (D-046). Seule exception : la connexion Nextcloud (« Enregistrer et tester »).
- Écrire le contenu d'un écran avec `innerHTML` : passer par `ecrire()` (`web/app.js`). Un rafraîchissement automatique ne fait jamais bouger la page (D-048, vérifié par `e2e/defilement.spec.js`).
- Supposer que tout le monde a (ou n'a pas) la double authentification Nextcloud : l'écran pose la question et guide dans les deux cas (D-047).
- Supprimer une ligne de `archives` : une sortie est archivée pour toujours (base du Bilan). Une erreur corrigée passe en `statut = 'restauré'` (« Remettre ») ou `'supprimé'` (« Supprimer »). Seule exception : la remise à zéro, après une sauvegarde réussie (D-022).
- Modifier la base sans passer par l'API (sinon l'action échappe à l'historique et à l'annulation).
- Exposer l'appli sur Internet sans authentification (voir README, section sécurité).
- Renvoyer le mot de passe Nextcloud par l'API, l'écrire dans les journaux ou le stocker en clair.
- Copier le fichier de base « à la main » pendant que l'appli tourne : utiliser `db.backup()`.
