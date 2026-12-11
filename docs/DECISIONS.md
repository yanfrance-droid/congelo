# Journal des décisions — Congélo

Une entrée par décision structurante, la plus récente en haut. Une décision n'est jamais effacée : on la remplace par une nouvelle qui la cite.

Statuts : Proposée · Acceptée · Remplacée.

---

## D-015 — Installation dans /opt/congelo
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Précise** : D-012
- **Contexte** : le propriétaire veut les applis installées directement dans `/opt`.
- **Décision** : dossier d'installation `/opt/congelo` (code, `data/`, `backups/`, `.env`).
- **Conséquences** : la pile n'apparaît pas dans Dockge (qui ne lit que `/opt/stacks`) ; gestion par `install.sh`, `update.sh` et `docker compose`.

## D-014 — Inventaire complet guidé
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : l'appli doit refléter exactement le congélateur réel, sans saisie fastidieuse.
- **Décision** : inventaire catégorie par catégorie, une touche par produit (Présent, − / +, Absent), « Tout est bon » par catégorie, « + Oublié », reprise possible, résumé des écarts ; table `inventaires`, colonne `verifie_le`, archives `motif = 'écart inventaire'` hors KPI consommation.

## D-013 — Sauvegardes locale et Nextcloud, planifiées dans l'appli
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : les données du foyer et les archives (futurs KPI) ne doivent jamais être perdues ; Nextcloud tourne déjà sur le serveur.
- **Décision** : sauvegarde à chaud (`db.backup()`), contrôle d'intégrité, compression, copie locale + envoi WebDAV vers Nextcloud, planification réglable (heure, fréquence, conservation) dans Réglages → Sauvegardes. Mot de passe d'application chiffré en AES-256-GCM avec `CONGELO_SECRET`.
- **Alternatives écartées** : cron système (réglages hors de l'appli) ; synchronisation du dossier par le client Nextcloud (pas de contrôle d'intégrité ni de suivi des échecs).
- **Conséquences** : volume `./backups`, fichier `.env` à conserver, table `journal_sauvegardes`, bandeau d'alerte si échec ou plus de 48 h sans sauvegarde.

## D-012 — Scripts d'installation et de mise à jour
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : l'appli est installée et mise à jour sur le serveur Docker, sans manipulation manuelle.
- **Décision** : `install.sh` (vérifications, construction, démarrage, test de santé) et `update.sh` (git pull, sauvegarde de la base, construction, redémarrage, retour arrière automatique si l'appli ne répond pas, puis prune des images). Projet installé dans `/opt/congelo` (voir D-015). Node.js 24 LTS (Node 20 n'est plus maintenu).
- **Conséquences** : l'API doit exposer `GET /api/health`.

## D-011 — HTTP simple, accès extérieur via Tailscale
- **Date** : 2026-12-11 · **Statut** : Acceptée · **Précise** : D-002
- **Contexte** : Tailscale est déjà en place et donne accès aux applis sans ouvrir de port ; le HTTPS n'est pas souhaité.
- **Décision** : l'appli est servie en HTTP sur le port 3002, accessible sur le réseau maison et via Tailscale. Aucun port ouvert sur Internet.
- **Conséquences** : pas de service worker, donc pas de mode hors connexion ni de notifications push ; l'appli a besoin du réseau. Raccourci sur l'écran d'accueil possible. Les alertes restent visibles via les tuiles.

## D-010 — Base en 3 tables lisibles, archives permanentes pour les KPI
- **Date** : 2026-12-11 · **Statut** : Acceptée · **Précise** : D-009
- **Contexte** : la base doit se lire facilement, avec les catégories, et rien de ce qui sort ne doit disparaître.
- **Décision** : tables `categories`, `congelateur` (présent), `archives` (sorti, jamais supprimé, motif consommé / jeté, statut sorti / restauré), plus `journal` et `reglages` techniques. Noms en français. Plus de table `products` : les raccourcis viennent des noms les plus fréquents.
- **Conséquences** : les KPI (consommation, gaspillage, durée au congélateur) se calculent directement sur `archives` ; une erreur corrigée reste tracée.

## D-009 — Historique permanent, annuler / rétablir, vues lisibles
- **Date** : 2026-12-11 · **Statut** : Acceptée · **Remplace** : D-005
- **Contexte** : il faut voir ce qui reste, savoir ce qui est sorti, et pouvoir corriger n'importe quelle erreur.
- **Décision** : table `events` en ajout seul (jamais modifiée ni supprimée) ; undo / redo sur 50 actions par appareil ; restauration de toute sortie sans limite de durée ; vues SQL `stock` et `historique_sorties` aux colonnes en français.
- **Conséquences** : la table `movements` disparaît au profit de `events` ; toute écriture passe par l'API.

## D-008 — Smartphone d'abord, toutes les fonctions aussi sur PC
- **Date** : 2026-12-11 · **Statut** : Acceptée · **Remplace** : D-007
- **Contexte** : le PC doit pouvoir modifier, pas seulement consulter ; le smartphone reste l'usage principal.
- **Décision** : mêmes fonctions sur smartphone et PC ; conception et validation d'abord sur smartphone, puis mise en page large pour PC (tableau modifiable, raccourcis clavier, export).

## D-007 — Pilotage sur téléphone, suivi sur PC
- **Date** : 2026-12-11 · **Statut** : Remplacée par D-008
- **Contexte** : l'appli sert au quotidien devant le congélateur, téléphone en main ; le PC sert à consulter l'état du stock.
- **Décision** : toutes les actions (ajout, sortie, remise, inventaire, réglages) sont réservées à l'interface mobile Android/iPhone. La vue PC bureau est en lecture seule : tuiles, tableau du stock, export CSV, impression.
- **Conséquences** : une seule appli et une seule URL avec deux mises en page ; l'API refuse les écritures venant de la vue bureau ; tests sur les deux formats.

## D-006 — La date limite n'est jamais saisie ni stockée
- **Date** : 2026-12-11 · **Statut** : Acceptée
- **Contexte** : saisir une date limite ralentit l'ajout ; la stocker crée des incohérences quand les durées changent.
- **Décision** : date limite = date de congélation + durée préconisée de la catégorie, calculée à la lecture.
- **Conséquences** : changer une durée dans les réglages met à jour tout le stock instantanément.

## D-005 — Sorties réversibles 7 jours
- **Date** : 2026-12-11 · **Statut** : Remplacée par D-009
- **Contexte** : une sortie par erreur ne doit pas obliger à ressaisir la denrée.
- **Décision** : chaque sortie est un mouvement en base ; « Remettre » l'annule et restaure la date d'origine pendant 7 jours.
- **Conséquences** : table `movements` ; pas de suppression physique avant 7 jours.

## D-004 — Pas de confirmation, « Annuler » à la place
- **Date** : 2026-12-11 · **Statut** : Acceptée
- **Contexte** : chaque boîte de dialogue ajoute une touche et casse l'usage à une main.
- **Décision** : actions immédiates + bandeau « Annuler » 5 secondes.

## D-003 — Déploiement Docker, port 3002
- **Date** : 2026-12-11 · **Statut** : Acceptée
- **Contexte** : serveur Docker domestique géré avec Dockge ; ports pris : 22, 25, 3000, 3001, 5001, 8080, 8096, 8502.
- **Décision** : port hôte 3002, cohérent avec les autres applis perso (3000, 3001). Éviter 8920 (HTTPS Jellyfin).

## D-002 — Stock partagé via le serveur, sans compte
- **Date** : 2026-12-11 · **Statut** : Proposée
- **Contexte** : l'appli est utilisée par plusieurs personnes du foyer ; des stocks séparés la rendraient inutile.
- **Décision** : une base SQLite unique sur le serveur ; tous les téléphones l'interrogent. Pas de compte utilisateur sur le réseau local.
- **Conséquences** : accès limité au réseau local tant que la question de l'accès extérieur n'est pas tranchée (VPN ou proxy authentifié).

## D-001 — PWA + Node.js/Fastify + SQLite
- **Date** : 2026-12-11 · **Statut** : Proposée
- **Contexte** : besoin d'une appli mobile rapide, installable, sans passer par les stores, hébergée à la maison.
- **Décision** : PWA légère côté front, API Fastify, SQLite dans un volume Docker.
- **Alternatives écartées** : appli native Flutter/React Native (stores, plus lourd) ; PostgreSQL (surdimensionné pour un foyer).
