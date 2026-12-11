# Congélo 🧊

Gestion du congélateur familial, au pouce. Ajouter en 2 touches, sortir en 1 geste, voir quoi manger en premier.

## Fonctionnalités (v0.1)

- Ajout rapide « + » → produit habituel, date du jour par défaut.
- Inventaire complet guidé, catégorie par catégorie (Présent / − + / Absent / Oublié), reprise possible, résumé des écarts.
- Vue inventaire organisée par catégorie et feuille imprimable sur PC.
- Saisie de l'existant avec une autre date de congélation.
- Tuiles d'alerte Dépassé / Bientôt / OK, calculées selon la durée préconisée de chaque catégorie.
- Sortie par balayage, annuler / rétablir (undo / redo) sur toutes les actions.
- Historique permanent des sorties, avec restauration à la date d'origine.
- Stock partagé entre tous les appareils du foyer.
- Optimisée pour smartphone (Android, iPhone), au pouce ; toutes les fonctions aussi sur PC, en mise en page large.
- Base SQLite très simple : `categories`, `congelateur` (ce qu'il y a dedans), `archives` (tout ce qui est sorti, conservé pour les KPI). Vues prêtes à lire : `vue_congelateur`, `vue_archives`, `kpi_sorties_par_mois`.

## Installation (serveur Docker)

1. Récupérer le code sur le serveur dans **`/opt/congelo`**. Le dépôt GitHub étant privé, on utilise une **clé de déploiement en lecture seule** (une seule fois) :
   ```bash
   sudo ssh-keygen -t ed25519 -f /root/.ssh/congelo_deploy -N "" -C "congelo-serveur"
   sudo cat /root/.ssh/congelo_deploy.pub
   # → GitHub : dépôt congelo → Settings → Deploy keys → Add deploy key (coller la clé, ne PAS cocher « Allow write access »)
   printf 'Host github-congelo\n  HostName github.com\n  User git\n  IdentityFile /root/.ssh/congelo_deploy\n  IdentitiesOnly yes\n' | sudo tee -a /root/.ssh/config
   sudo git clone github-congelo:yanfrance-droid/congelo.git /opt/congelo
   ```
2. Lancer :
   ```bash
   cd /opt/congelo
   sudo ./scripts/install.sh
   ```
3. Le script vérifie Docker et le port 3002, construit l'image, démarre l'appli, vérifie qu'elle répond et affiche les adresses (maison et Tailscale).
4. Sur chaque téléphone : ouvrir l'adresse puis « Ajouter à l'écran d'accueil ».

L'appli tourne dans `/opt/congelo`. Elle n'apparaît pas dans Dockge, qui ne lit que son propre dossier de piles : elle se pilote avec les scripts (et reste visible avec `docker ps`).

## Mise à jour

```bash
cd /opt/congelo
sudo ./scripts/update.sh          # mise à jour + nettoyage des images de Congélo
sudo ./scripts/update.sh --all    # idem + suppression de toutes les images Docker non utilisées
```

Le script :
1. récupère le nouveau code (`git pull` si c'est un dépôt git, sinon utilise les fichiers copiés) ;
2. met l'image actuelle de côté et construit la nouvelle, pendant que l'appli tourne ;
3. arrête l'appli quelques secondes et sauvegarde la base dans `backups/` (10 dernières conservées) ;
4. redémarre et vérifie que l'appli répond ; **en cas d'échec, revient automatiquement à la version précédente** ;
5. fait le ménage : ancienne image, images orphelines et cache de construction (`prune`).

## Développement

```bash
npm install
npm run dev      # http://localhost:3002, base dans ./data
npm test         # 12 tests : logique, API, annuler/rétablir, inventaire, sauvegardes
```

## Sauvegarde

Réglages dans l'appli : **Réglages → Sauvegardes**.

- **Locale** : chaque jour à 03:00 par défaut, dans `backups/` sur le serveur (14 conservées).
- **Nextcloud** : même sauvegarde envoyée par WebDAV dans `Congelo/Sauvegardes` (30 conservées). Utiliser un **mot de passe d'application** Nextcloud (Paramètres → Sécurité).
- Heure, fréquence et conservation réglables ; boutons « Tester la connexion » et « Sauvegarder maintenant ».
- Un bandeau s'affiche dans l'appli si la dernière sauvegarde a échoué ou date de plus de 48 h.
- Restauration depuis l'appli, avec sauvegarde automatique de l'état actuel juste avant.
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
