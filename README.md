<p align="center">
  <img src="docs/captures/entete.png" alt="Congélo : le congélateur familial, géré au pouce" width="100%">
</p>

<p align="center">
  <b>Ce qu'il y a dans le congélateur, quoi manger en premier, quoi racheter.</b><br>
  Une appli web pour tout le foyer, pensée pour le téléphone et utilisable d'une seule main.
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.5.1-0b5cab">
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-3c873a">
  <img alt="SQLite" src="https://img.shields.io/badge/base-SQLite-044a64">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-1d63ed">
  <img alt="tests" src="https://img.shields.io/badge/tests-70%20%2B%20107%20e2e-1e7d34">
</p>

<p align="center">
  <a href="docs/MODE-EMPLOI.md"><b>📖 Mode d'emploi</b></a> ·
  <a href="#-installation">Installation</a> ·
  <a href="#-mise-à-jour">Mise à jour</a> ·
  <a href="#-sauvegardes">Sauvegardes</a> ·
  <a href="#-développement">Développement</a>
</p>

---

## Pourquoi Congélo ?

Personne n'a envie de remplir un formulaire devant le congélateur ouvert. Congélo réduit chaque geste au minimum :

| | |
|---|---|
| ➕ **Ajouter en 3 touches** | « + », le produit, « Ajouter ». Date du jour par défaut. Le poids et le nombre de paquets sont facultatifs. |
| 👆 **Sortir d'un geste** | Un balayage ou « Sortir 1 ». Pas de « Êtes-vous sûr ? » : « Annuler » suffit. |
| 🔴 **Voir quoi manger en premier** | Le stock est rangé en *Urgent à manger / Bientôt / Tranquille*. La date limite est calculée toute seule, d'après des sources fiables (FoodSafety.gov, UFC-Que Choisir). |
| 🛒 **Faire les courses** | La liste est partagée et se met à jour sur tous les téléphones. Une touche met un article dans le caddie, et les surgelés achetés se rangent au congélateur en une touche. |
| 📊 **Comprendre sa consommation** | Ce qui est mangé, ce qui est jeté, le gaspillage mois par mois. |
| ↶ **Droit à l'erreur** | Annuler / rétablir, et tout ce qui sort est archivé : on peut toujours le remettre. |
| 💾 **Ne jamais rien perdre** | Sauvegardes automatiques sur le serveur et sur Nextcloud, copie sur l'ordinateur, voyants vert / rouge. |

Pas de compte, pas de photo, pas de date à saisir. Une seule base sur le serveur de la maison : tous les téléphones voient la même chose.

## Aperçu

### Sur le téléphone

<table>
  <tr>
    <td align="center"><img src="docs/captures/mobile-01-stock.png" width="240" alt="Écran Stock"><br><sub><b>Le stock</b>, trié par urgence</sub></td>
    <td align="center"><img src="docs/captures/mobile-03-ajout.png" width="240" alt="Ajout d'un produit"><br><sub><b>Ajouter</b> : choisir, puis valider</sub></td>
    <td align="center"><img src="docs/captures/mobile-04-sortie-annuler.png" width="240" alt="Sortie avec Annuler"><br><sub><b>Sortir</b> en un geste, avec « Annuler »</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/captures/mobile-05-courses.png" width="240" alt="Liste de courses"><br><sub><b>Les courses</b> : une touche = dans le caddie</sub></td>
    <td align="center"><img src="docs/captures/mobile-08-bilan.png" width="240" alt="Bilan"><br><sub><b>Le bilan</b> : mangé, jeté, gaspillage</sub></td>
    <td align="center"><img src="docs/captures/mobile-11-stock-sombre.png" width="240" alt="Thème sombre"><br><sub><b>Thème sombre</b>, automatique</sub></td>
  </tr>
</table>

### Sur une tablette

Les mêmes gestes que sur le téléphone, avec la liste sur deux colonnes.

<p align="center"><img src="docs/captures/tablette-01-stock.png" width="70%" alt="Stock sur tablette"></p>

### Sur le PC

Toutes les fonctions, à la souris et au clavier : un tableau modifiable directement dans les cellules, des filtres, l'export CSV, l'impression et les raccourcis Ctrl+Z / Ctrl+Y.

<p align="center"><img src="docs/captures/pc-01-stock.png" width="88%" alt="Stock sur PC"></p>

<table>
  <tr>
    <td align="center"><img src="docs/captures/pc-02-courses.png" alt="Courses sur PC"><br><sub>Liste de courses, imprimable</sub></td>
    <td align="center"><img src="docs/captures/pc-04-bilan.png" alt="Bilan sur PC"><br><sub>Bilan sur 3, 6 ou 12 mois</sub></td>
  </tr>
</table>

## Fonctionnalités

<details open>
<summary><b>Au quotidien</b></summary>

- **Ajout** : « + », un produit habituel de n'importe quelle catégorie (simple choix), puis « Ajouter Poulet (1 paquet) · Cuisine ». Le produit reste choisi pour ajouter un autre paquet.
- **Durée de conservation** par produit, affichée dès qu'on le choisit (« Se garde 9 mois »), avec sa source. « ❄️ Acheté surgelé » pour suivre la date du paquet.
- **Sortie** par balayage ou « Sortir 1 ». La fiche du produit permet aussi : tout sortir, sortir une partie du paquet (200 g d'un sachet de 500 g), garder 1 mois de plus, tout jeter, déplacer, corriger.
- **Plusieurs congélateurs** (Cuisine, Garage, Cellier…). Chaque produit sait où il est rangé. Avec un seul congélateur, l'appli n'en parle pas.
- **Poids facultatif** d'un paquet (500 g, 1 kg…).
- **Saisie de l'existant** avec une autre date de congélation (mois ou date précise).
</details>

<details>
<summary><b>Liste de courses</b></summary>

- **12 rubriques dans l'ordre du magasin** (fruits et légumes, boulangerie, crèmerie, épicerie, hygiène…). Un article tapé va tout seul dans la bonne ; un inconnu se classe d'une touche, une seule fois.
- Ajout en une touche depuis vos articles habituels.
- **Retient vos articles** : ce que vous tapez est reproposé la fois suivante, dans sa rubrique et dès les premières lettres.
- Suggestions d'après ce que le foyer consomme, et proposition « 🛒 Courses » quand on sort le dernier paquet d'un produit.
- Au magasin : une touche met l'article dans le caddie, un balayage le retire.
- **Synchronisée** entre les téléphones toutes les 5 s, sans jamais gêner une saisie en cours.
- **Sans réseau au fond du magasin ?** Les coches sont gardées sur le téléphone et envoyées dès le retour du réseau.
- « Terminer les courses » : on touche les surgelés qu'on range, ils entrent au congélateur avec la date du jour. Nombre de paquets, congélateur, poids et « Acheté surgelé » au choix pour chacun.
</details>

<details>
<summary><b>Vérifier le congélateur</b></summary>

Un inventaire complet guidé, catégorie par catégorie : « Il y est », −1 / +1, « Absent », « Pas dans la liste ». Un produit retrouvé dans un autre congélateur se déplace d'une touche (« Il est ici »), avec sa vraie date. On peut s'arrêter et reprendre plus tard, et un résumé des écarts s'affiche à la fin. Un rappel apparaît tous les 3 mois. Sur PC, une feuille imprimable est disponible.
</details>

<details>
<summary><b>Congélateur en panne</b></summary>

Réglages → Mes congélateurs → « Vider… » : tout son contenu est déjà coché, on le déplace vers un autre congélateur, on le sort ou on le jette d'un coup. Annulable, dates gardées, avec un rappel de ce qui peut être gardé.
</details>

<details>
<summary><b>Historique et bilan</b></summary>

- Historique permanent des sorties : « Remettre » au congélateur avec la date d'origine, ou « Supprimer » une erreur de saisie.
- **Bilan** : paquets mangés et jetés ce mois-ci, part du gaspillage, graphique mois par mois, produits les plus mangés et les plus jetés (avec un conseil), temps moyen au congélateur, résumé des courses.
- Couleurs lisibles par les daltoniens, et chiffres toujours écrits.
</details>

<details>
<summary><b>Réglages</b></summary>

- Un sommaire de cinq parties : Mes congélateurs, Durées de conservation, Rappels, Sauvegardes, Apparence. Chaque ligne montre la valeur actuelle.
- **Rien à enregistrer** : chaque réglage est gardé dès qu'on le change, avec « Annuler ».
- **Nextcloud** guidé pas à pas, avec ou sans double authentification.
</details>

<details>
<summary><b>Sauvegardes et sécurité des données</b></summary>

- Sauvegardes automatiques **sur le serveur** et **sur Nextcloud**, à l'heure choisie, avec des voyants vert / rouge.
- **Copie sur cet appareil** : télécharger la base sur un ordinateur, et la réimporter.
- **Tout se restaure** : serveur, Nextcloud, copies importées, copies faites avant chaque mise à jour.
- Journal lisible de toutes les opérations.
- Mot de passe Nextcloud chiffré, jamais renvoyé par l'API ni écrit dans les journaux.
</details>

## 🚀 Installation

Sur un serveur Linux avec Docker, en une seule ligne, depuis n'importe quel dossier :

```bash
curl -fsSL https://raw.githubusercontent.com/yanfrance-droid/congelo/main/scripts/install.sh | sudo bash
```

Le script fait tout :
- il récupère le code dans **`/opt/congelo`** et vérifie Docker et le port 3002 ;
- il génère la clé secrète (`.env`), construit l'image et démarre l'appli ;
- il vérifie qu'elle répond et affiche les adresses (maison et Tailscale).

**Ensuite, sur chaque téléphone**, ouvrir l'adresse (par exemple `http://192.168.0.59:3002`), puis :
- **iPhone** : Safari → Partager → « Sur l'écran d'accueil » ;
- **Android** : Chrome → ⋮ → « Ajouter à l'écran d'accueil ».

<details>
<summary>Dépôt privé, Dockge, erreur <code>$'\r'</code></summary>

- Le dépôt ne contient aucune donnée ni aucun secret : `data/`, `backups/` et `.env` restent sur le serveur.
- Avec un dépôt **privé** : copier `scripts/install.sh` sur le serveur, lancer `sudo bash install.sh`, puis ajouter la clé de déploiement affichée.
- Congélo tourne dans `/opt/congelo`. L'appli n'apparaît pas dans Dockge (qui ne lit que son propre dossier de piles), mais elle est visible avec `docker ps`.
- Si un script refuse de démarrer avec une erreur `$'\r'`, il a été enregistré au format Windows : `sed -i 's/\r$//' install.sh update.sh`.
</details>

## 🔄 Mise à jour

```bash
sudo bash /opt/congelo/scripts/update.sh          # mise à jour + nettoyage des images de Congélo
sudo bash /opt/congelo/scripts/update.sh --all    # idem + suppression de toutes les images Docker inutilisées
```

Le script :
1. récupère le nouveau code (`git pull`) et construit la nouvelle image pendant que l'appli tourne ;
2. arrête l'appli quelques secondes et **copie la base** (`backups/avant-maj_…`, les 10 dernières sont gardées) ;
3. redémarre et vérifie que l'appli répond. **En cas d'échec, il revient tout seul à la version précédente, avec la base d'avant** ;
4. fait le ménage (ancienne image, cache de construction).

Les migrations de la base s'appliquent toutes seules au démarrage, après une sauvegarde.

## 💾 Sauvegardes

Tout se règle dans l'appli : **Réglages → Sauvegardes**.

| | Où | Par défaut |
|---|---|---|
| **Serveur** | `backups/` dans `/opt/congelo` | chaque jour à 03:00, 14 gardées |
| **Nextcloud** | dossier `Congelo/Sauvegardes` (WebDAV) | même heure, 30 gardées |
| **Cet appareil** | téléchargement manuel (`.db.gz`) | à la demande |
| **Avant mise à jour** | `backups/avant-maj_…` | à chaque `update.sh`, 10 gardées |

- Nextcloud marche **avec ou sans double authentification** : l'appli pose la question, puis affiche les étapes. Avec, il faut un **mot de passe d'application** ; sans, le mot de passe habituel suffit.
- Un voyant rouge et un bandeau sur l'écran principal signalent tout échec, ou une sauvegarde trop ancienne.
- Avant chaque restauration, l'état actuel est d'abord sauvegardé. Si cette sauvegarde échoue, rien n'est remplacé.

> **À garder précieusement :** le fichier `/opt/congelo/.env` (clé secrète). Sans lui, il faudra ressaisir le mot de passe Nextcloud.

## 🔒 Sécurité et réseau

Pas de compte, pas de HTTPS, **aucun port ouvert sur Internet**.

- À la maison : `http://192.168.0.59:3002` (adresse du serveur, port 3002).
- Dehors, au magasin par exemple : avec **[Tailscale](https://tailscale.com)**, à l'adresse Tailscale du serveur, port 3002.
- **Ne jamais exposer l'appli directement sur Internet.**

Sans HTTPS, les navigateurs n'autorisent ni mode hors connexion ni notifications. L'appli a donc besoin du réseau, avec une exception : les coches de la liste de courses, gardées sur le téléphone.

## 🛠 Développement

```bash
npm install
npm run dev          # http://localhost:3002, base dans ./data (réglages dans .env.dev)
npm test             # 70 tests : logique, API, annuler / rétablir, courses, bilan, sauvegardes
npm run e2e:install  # une fois : navigateurs de Playwright (Chromium, WebKit)
npm run e2e          # 107 parcours : Android, iPhone, PC et petit PC, plus tablettes et téléphone couché
```

<details>
<summary>Notes Windows, Chrome déjà installé</summary>

- Avec Chrome ou Edge déjà installé, on peut se passer du Chromium de Playwright : `PW_CHANNEL=chrome npm run e2e -- --project=android --project=pc` (PowerShell : `$env:PW_CHANNEL='chrome'; npm run e2e -- --project=android --project=pc`). Le projet `iphone` a besoin de WebKit (`npm run e2e:install`).
- Node.js 24 requis. Sous Windows, `better-sqlite3` est compilé à l'installation s'il n'existe pas de binaire prêt : il faut alors les « Build Tools for Visual Studio » (charge « Développement Desktop en C++ »). Sur le serveur, l'image Docker s'en charge.
</details>

**Technique** : Node.js 24, Fastify, SQLite (better-sqlite3), HTML / CSS / JavaScript sans framework, croner, WebDAV en `fetch` natif, Docker Compose. Base lisible en 5 tables françaises : `categories`, `congelateurs`, `congelateur`, `archives`, `courses`.

## 📚 Documentation

| Fichier | Pour qui | Contenu |
|---|---|---|
| [docs/MODE-EMPLOI.md](docs/MODE-EMPLOI.md) | **Le foyer** | Mode d'emploi illustré, pas à pas |
| [CHANGELOG.md](CHANGELOG.md) | Tous | Ce qui change à chaque version |
| [AGENTS.md](AGENTS.md) | Développeurs, agents IA | Règles d'or du projet, conventions |
| [docs/CONNAISSANCES.md](docs/CONNAISSANCES.md) | Développeurs | Règles métier, durées, alertes, modèle de données |
| [docs/API.md](docs/API.md) | Développeurs | Contrat de l'API REST |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Développeurs | Journal des décisions (D-001 à D-048) |
