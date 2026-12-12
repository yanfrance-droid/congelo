# Congélo 🧊

Gestion du congélateur familial, au pouce. Ajouter en choisissant puis en validant, sortir en 1 geste, voir quoi manger en premier.

## Fonctionnalités (v0.1)

- Ajout « + » → choisir le produit → « Ajouter » ; date du jour par défaut, plusieurs portions d'un coup si besoin.
- « Vérifier le congélateur » (inventaire guidé), catégorie par catégorie (Il y est / −1 +1 / Absent / Pas dans la liste), expliqué à l'écran, reprise possible, résumé des écarts.
- Poids facultatif par paquet (500 g, 200 g…) : une ligne par poids, statistiques possibles en kilos.
- Vue inventaire organisée par catégorie et feuille imprimable sur PC.
- Saisie de l'existant avec une autre date de congélation.
- Accueil clair : « 3 produits à manger vite », puis le stock en sections À manger vite / Bientôt / Tranquille, calculées selon la durée de conservation de chaque catégorie.
- Sortie par le bouton « Sortir 1 » ou par balayage, annuler / rétablir (undo / redo) sur toutes les actions.
- Historique permanent des sorties : « Remettre » (retour au congélateur à la date d'origine) ou « Supprimer » (erreur de saisie), tous deux annulables.
- Remise à zéro (congélateur + historique) depuis les réglages, avec sauvegarde automatique juste avant.
- Stock partagé entre tous les appareils du foyer.
- Optimisée pour smartphone (Android, iPhone), au pouce ; toutes les fonctions aussi sur PC, en mise en page large.
- Base SQLite très simple : `categories`, `congelateur` (ce qu'il y a dedans), `archives` (tout ce qui est sorti, conservé pour les KPI). Vues prêtes à lire : `vue_congelateur`, `vue_archives`, `kpi_sorties_par_mois`.

## Installation (serveur Docker) — une seule ligne

Dans PuTTY, connecté au serveur, depuis n'importe quel dossier :

```bash
curl -fsSL https://raw.githubusercontent.com/yanfrance-droid/congelo/main/scripts/install.sh | sudo bash
```

Le script fait tout : récupère le code dans **`/opt/congelo`**, vérifie Docker et le port 3002, génère la clé secrète `.env`, construit l'image, démarre l'appli, vérifie qu'elle répond et affiche les adresses (maison et Tailscale). Ensuite, sur chaque téléphone : ouvrir l'adresse puis « Ajouter à l'écran d'accueil ».

Cette ligne suppose un dépôt GitHub **public** (il ne contient aucune donnée ni aucun secret : `data/`, `backups/` et `.env` restent sur le serveur). Avec un dépôt privé : copier `scripts/install.sh` sur le serveur, lancer `sudo bash install.sh`, puis suivre les indications pour ajouter la clé de déploiement affichée.

Congélo tourne dans `/opt/congelo` (code, `data/`, `backups/`, `.env`). Elle n'apparaît pas dans Dockge (qui ne lit que son dossier de piles) mais reste visible avec `docker ps`.

Si le script refuse de démarrer avec une erreur `$'\r'`, il a été enregistré au format Windows : `sed -i 's/\r$//' install.sh update.sh`.

## Mise à jour

Depuis ton dossier docker (ou n'importe où) :
```bash
sudo bash update.sh          # mise à jour + nettoyage des images de Congélo
sudo bash update.sh --all    # idem + suppression de toutes les images Docker non utilisées
```
Le script agit toujours sur `/opt/congelo` et utilise automatiquement sa dernière version.

Le script :
1. récupère le nouveau code depuis GitHub (`git pull`) ;
2. met l'image actuelle de côté et construit la nouvelle, pendant que l'appli tourne ;
3. arrête l'appli quelques secondes et sauvegarde la base dans `backups/` (10 dernières conservées) ;
4. redémarre et vérifie que l'appli répond ; **en cas d'échec, revient automatiquement à la version précédente et remet la base d'avant la mise à jour** ;
5. fait le ménage : ancienne image, images orphelines et cache de construction (`prune`).

## Développement

```bash
npm install
npm run dev          # http://localhost:3002, base dans ./data (réglages dans .env.dev)
npm test             # 24 tests : logique, API, annuler/rétablir, inventaire, sauvegardes
npm run e2e:install  # une fois : navigateurs de Playwright (Chromium, WebKit)
npm run e2e          # parcours de bout en bout : Android 360×800, iPhone 390×844, PC 1440×900
```

Avec Chrome ou Edge déjà installé, on peut se passer du Chromium de Playwright : `PW_CHANNEL=chrome npm run e2e -- --project=android --project=pc` (sous PowerShell : `$env:PW_CHANNEL='chrome'; npm run e2e -- --project=android --project=pc`). Le projet `iphone` a besoin de WebKit (`npm run e2e:install`).

Node.js 24 requis. Sous Windows, `better-sqlite3` est compilé à l'installation s'il n'existe pas de binaire prêt pour la version de Node : il faut alors les « Build Tools for Visual Studio » (charge de travail « Développement Desktop en C++ »). Sur le serveur, l'image Docker s'en charge.

## Sauvegarde

Réglages dans l'appli : **Réglages → Sauvegardes**.

- **Locale** : chaque jour à 03:00 par défaut, dans `backups/` sur le serveur (14 conservées).
- **Nextcloud** : même sauvegarde envoyée par WebDAV dans `Congelo/Sauvegardes` (30 conservées). Utiliser un **mot de passe d'application** Nextcloud (Paramètres → Sécurité).
- Heure, fréquence et conservation réglables ; boutons « Tester la connexion » et « Sauvegarder maintenant ».
- Un bandeau s'affiche dans l'appli si la dernière sauvegarde (locale ou Nextcloud) a échoué, ou si aucune n'a réussi depuis plus de 48 h (8 jours en hebdomadaire).
- Restauration depuis l'appli, avec sauvegarde automatique de l'état actuel juste avant (si elle échoue, rien n'est restauré).
- `scripts/update.sh` fait en plus une copie `avant-maj_…` avant chaque mise à jour.

**À conserver précieusement** : le fichier `.env` (clé secrète). Sans lui, le mot de passe Nextcloud enregistré devra être ressaisi.

## Sécurité

Pas de compte utilisateur, pas de HTTPS, aucun port ouvert sur Internet.
- À la maison : `http://192.168.0.59:3002`.
- À l'extérieur (au supermarché, par exemple) : via **Tailscale**, avec l'adresse Tailscale du serveur, port 3002.
- Ne jamais exposer l'appli directement sur Internet.

Sans HTTPS, les navigateurs n'autorisent ni mode hors connexion ni notifications : l'appli a besoin du réseau. Le raccourci sur l'écran d'accueil fonctionne (Android : Chrome → « Ajouter à l'écran d'accueil » ; iPhone : Safari → Partager → « Sur l'écran d'accueil »).

## Documentation

| Fichier | Contenu |
|---|---|
| [AGENTS.md](AGENTS.md) | Règles pour développer sur le projet (humains et agents IA) |
| [docs/CONNAISSANCES.md](docs/CONNAISSANCES.md) | Règles métier, durées, alertes, modèle de données |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Journal des décisions |
| [CHANGELOG.md](CHANGELOG.md) | Historique des versions |
