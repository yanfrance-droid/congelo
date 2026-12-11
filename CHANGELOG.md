# Changelog

Toutes les modifications notables de Congélo sont consignées ici.

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) · Versions : [SemVer](https://semver.org/lang/fr/).
Rubriques : Ajouté · Modifié · Déprécié · Supprimé · Corrigé · Sécurité.

## [Non publié]

### Modifié
- Smartphone : zone pouce fixe en bas de l'écran (tuiles, filtres, inventaire, annuler) ; bouton « + » intégré à la barre du bas ; actions principales en bas des panneaux.
- Dossier d'installation sur le serveur : `/opt/congelo`.

## [0.1.0] — 2026-12-12 (première version utilisable)

### Ajouté
- Ajout en 2 touches : bouton « + » puis produit habituel, quantité 1, date du jour.
- 4 catégories : Légumes, Plats préparés, Viandes, Poisson, avec durées préconisées par défaut.
- Champ « Autre… » qui enrichit les produits habituels.
- Mode inventaire (date) : date de congélation choisie et conservée pour les ajouts suivants.
- Inventaire complet guidé par catégorie : Présent, quantité − / +, Absent, Oublié, « Tout est bon », reprise, résumé des écarts.
- Vue inventaire regroupée par catégorie, feuille d'inventaire imprimable sur PC.
- Tableau de bord avec tuiles d'alerte Dépassé / Bientôt / OK et filtre par tuile.
- Actions en une touche au terme du délai : Consommé, Jeté, +1 mois ; « Tout traiter » sur les produits dépassés.
- Liste triée par date limite, avec le temps restant sur chaque ligne.
- Sortie d'une unité par balayage.
- Annuler / Rétablir (undo / redo) sur toutes les actions, 50 actions par appareil, Ctrl+Z / Ctrl+Y sur PC.
- Historique permanent des sorties, avec restauration à la date de congélation d'origine.
- Base simple en 3 tables lisibles : `categories`, `congelateur`, `archives`.
- Archivage permanent de toutes les sorties (motif consommé / jeté) pour les futurs KPI.
- Vues prêtes à lire : `vue_congelateur`, `vue_archives`, `kpi_sorties_par_mois`.
- Stock partagé entre tous les appareils du foyer (base unique sur le serveur).
- Déploiement Docker sur le port 3002 (compose.yaml, Dockerfile, healthcheck).
- Sauvegardes planifiées réglables dans l'appli : locale et Nextcloud (WebDAV), heure, fréquence, conservation, test de connexion, sauvegarde immédiate, restauration, journal des sauvegardes, alerte en cas d'échec.
- Script d'installation `scripts/install.sh` (génère la clé secrète `.env`).
- Script de mise à jour `scripts/update.sh` : sauvegarde de la base, retour arrière automatique, nettoyage des images (prune).
- Interface optimisée smartphone (Android, iPhone), installable sur l'écran d'accueil.
- Cahier des charges, base de connaissances, journal des décisions, contrat d'API (`docs/API.md`).
- Migrations de base automatiques (avec sauvegarde préalable), version affichée dans les réglages, 12 tests automatiques.
- Interface PC avec toutes les fonctions : tableau du stock modifiable, historique filtrable, export CSV, impression.
