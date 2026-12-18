# Changelog

Toutes les modifications notables de Congélo sont consignées ici.

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) · Versions : [SemVer](https://semver.org/lang/fr/).
Rubriques : Ajouté · Modifié · Déprécié · Supprimé · Corrigé · Sécurité.

## [Non publié]

## [0.4.0] — 2026-12-18

Courses mieux rangées et attentives au congélateur, durée de conservation au choix, « Annuler » plus sûr. Migration de base 006 (rubriques des courses, « Garder », heure d'annulation), appliquée automatiquement au démarrage, après une sauvegarde.

### Ajouté
- Courses : rubriques « 🐾 Animaux » (croquettes, pâtée, litière…) et « 🥤 Boissons » (eaux, jus, sodas, café, thé, bière, vins…), à côté de « 🛒 Autres ». Aucun produit n'est dans deux rubriques. Sur PC, un menu « Rubrique » choisit où ranger un article tapé.
- Courses : un article déjà au congélateur l'indique (« 🧊 2 au congélateur · Garage »). À l'ajout, « Retirer de la liste » en une touche ; sur la ligne, « Garder » pour l'acheter quand même. La grille d'ajout montre les produits en stock (« 🧊2 »).
- Durée de conservation choisie, facultative : « changer » sous « ⏱ Se garde… », à l'ajout ou dans la fiche (1 mois à 1 an). Le choix est retenu pour ce produit, pour tous ses paquets et les prochains ; liste et « Oublier » dans Réglages → Conservation.

### Modifié
- Annuler / Rétablir : seulement pour les actions des 10 dernières minutes ; le bouton ↶ affiche ce qu'il va annuler ; une double touche ne défait qu'une action. Pour une erreur plus ancienne : Historique → « Remettre », ou la fiche du produit.

## [0.3.1] — 2026-12-12

Corrections issues de trois audits du code : rien ne se perd ni ne s'écrase entre les téléphones. Aucune migration de base.

### Corrigé
- Courses : une coche que le serveur refuse à cause d'une panne (erreur 500) n'est plus perdue. Elle reste « en attente » et repart toute seule, avec un message.
- Courses : « Annuler » ne peut plus défaire ce qu'un autre téléphone a fait entre-temps (coche, achat) : l'annulation est refusée avec un message. Annuler l'ajout d'un article le retire de la liste sans l'effacer de la base.
- Une date impossible (31 février, mois 13…) est refusée par le serveur.
- Vérifier à plusieurs : un produit déjà vérifié (double touche, ou l'autre téléphone) ne compte plus deux fois, et « Annuler » ne retire que son propre comptage, sans effacer celui de l'autre téléphone.
- Réglages, catégories, congélateurs : « Annuler » ne peut plus écraser un changement fait ensuite sur un autre téléphone (annulation refusée, avec un message).
- « Tout sorti » propose aussi « 🛒 Courses » pour les produits finis, tous en une touche (et un seul « Annuler »).
- Bilan : les courses s'affichent même s'il n'y a eu aucune sortie sur la période ; les portions introuvables à la vérification sont citées sur toute la période.
- Vérifier : un produit corrigé plusieurs fois ne compte qu'une fois dans « corrigés ». « Rétablir » ne peut plus ouvrir une 2ᵉ vérification en même temps qu'une autre.
- Courses : « Beurre » ou « Pain » ajoutés depuis « Autres » puis depuis le congélateur restent une seule ligne, avec la catégorie du congélateur (proposée au rangement).
- Historique : au-delà de 300 sorties, « Voir les sorties plus anciennes » affiche la suite, pour pouvoir « Remettre » une sortie ancienne.

## [0.3.0] — 2026-12-12

Liste de courses, bilan et sauvegardes complètes. Migration de base 005 (table `courses`) appliquée automatiquement au démarrage, après une sauvegarde.

### Ajouté
- **Liste de courses** (onglet « Courses ») :
  - Ajout en une touche, depuis la même grille que le congélateur ou « Autres » (lait, pain…).
  - Au magasin : une touche met l'article dans le caddie, un balayage le retire, avec « Annuler ».
  - Proposition « 🛒 Courses » quand on sort le dernier paquet d'un produit, et suggestions d'après ce que le foyer consomme.
  - « Terminer les courses » : on touche les surgelés qu'on range, ils entrent au congélateur avec la date du jour.
  - Synchronisée entre les téléphones toutes les 5 s, sans gêner une saisie. Les coches sont gardées sans réseau et envoyées ensuite.
  - Sur PC : liste à cocher, quantités modifiables, ajout au clavier, impression.
- **Bilan** (Historique → « 📊 Bilan ») : portions mangées et jetées ce mois-ci, part du gaspillage, graphique mois par mois, produits les plus mangés et les plus jetés (avec un conseil), temps moyen au congélateur par catégorie, résumé des courses. Sur 3, 6 ou 12 mois.
- **Sauvegardes** :
  - Réglages en deux onglets, au pouce : « Général » et « Sauvegardes ».
  - Voyant vert / rouge pour la sauvegarde locale et pour Nextcloud, avec l'explication en cas de problème.
  - Aide pas à pas « Comment paramétrer la sauvegarde Nextcloud » (mot de passe d'application, adresse, utilisateur).
  - Copie sur cet appareil : télécharger une copie complète sur un ordinateur ou un téléphone, et la réimporter (vérifiée, puis proposée dans « Restaurer »).
  - Toutes les sauvegardes se restaurent : serveur, Nextcloud, copies importées et copies faites avant chaque mise à jour du serveur.
  - Journal lisible des sauvegardes, copies et restaurations (50 dernières opérations).
  - Chaque sauvegarde indique le nombre de produits, d'archives et d'articles de courses.
- **Documentation** : README illustré de captures, [mode d'emploi](docs/MODE-EMPLOI.md) pas à pas pour le foyer.

### Modifié
- Barre du bas : « Courses » remplace « Vérifier », désormais en bouton « 📋 Vérifier » dans la zone pouce de l'écran Stock (toujours dans la barre latérale sur PC).
- Historique en deux onglets : « 🕘 Sorties » et « 📊 Bilan ».
- Messages d'erreur Nextcloud plus clairs : un refus 401 explique qu'avec la double authentification il faut un mot de passe d'application ; adresse injoignable, espace plein, accès interdit sont dits en clair.

### Corrigé
- Une coche de courses faite sans réseau n'est plus appliquée si la base a été restaurée entre-temps : elle est abandonnée avec un message.

## [0.2.0] — 2026-12-12

Mise à jour vérifiée sur le serveur (PC et iPhone). Migrations de base 002 à 004 appliquées automatiquement, sauvegarde faite avant.

### Ajouté
- Durées conseillées par produit, d'après des sources fiables (FoodSafety.gov, UFC-Que Choisir) : steak haché 3 mois, poulet 9 mois, saumon 2 mois, cabillaud 6 mois, pain 1 mois… Rien à saisir : la durée s'affiche dès le choix du produit et dans sa fiche ; liste et sources dans Réglages → Conservation.
- Fiche produit : « Sortir une partie du paquet… » (ex. 200 g d'un sachet de 500 g : il en reste 300 g, avec la même date).
- Nouvelle présentation : sur le téléphone, trois compteurs en haut et des cartes plus sobres (barre de couleur selon l'urgence) ; sur PC, quatre tuiles utiles et un tableau qui se lit comme un texte (les champs apparaissent au survol).
- Plusieurs congélateurs : Cuisine, Garage et Cellier. Chaque produit affiche où il est rangé ; choix du congélateur à l'ajout (le dernier utilisé est déjà choisi), filtre, « Déplacer vers… », Vérifier un congélateur à la fois, colonne dans l'historique, le tableau PC et les exports CSV. Réglages → Mes congélateurs pour en ajouter, renommer ou retirer. Les produits déjà saisis sont rangés dans Cuisine.
- Réglages → Apparence : thème Auto (comme le téléphone), Clair ou Sombre, gardé sur chaque appareil.
- Catégories 🍨 Desserts (glaces, sorbets, fruits rouges…, 6 mois) et 🧀 Divers (gruyère râpé, beurre, pain, pâte à tarte…, 4 mois).
- « Frites » dans les produits proposés de la catégorie Légumes.
- Poids facultatif d'un paquet à l'ajout (100 g, 200 g, 250 g, 500 g, 1 kg ou autre) : un même produit peut être rangé en paquets de tailles différentes, chacun sur sa ligne (« 2 portions de 500 g »). Le poids suit la sortie dans l'historique et l'export CSV.
- Historique : bouton « Supprimer » pour effacer une sortie saisie par erreur, sans remettre le produit au congélateur (annulable).
- Réglages : « Remettre l'appli à zéro » vide le congélateur et l'historique, après confirmation et une sauvegarde automatique juste avant (restaurable). Les réglages sont gardés.
- Entretien automatique de la base, une fois par semaine après une sauvegarde réussie : nettoie les journaux techniques (annuler / rétablir, suivi des sauvegardes) et optimise la base. L'historique des sorties n'est jamais touché.
- Réglages → Sauvegardes : taille de la base, nombre de sorties archivées et date du dernier entretien.
- Tests de bout en bout Playwright (`npm run e2e`) : ajout (choisir puis valider), balayage et « Annuler », zone pouce, cibles de 48 px, bandeaux, perte de réseau, inventaire (Android, iPhone) ; tableau modifiable, Ctrl+Z / Ctrl+Y, historique et restauration, export CSV (PC).
- `npm run dev` fonctionne aussi sous Windows (réglages dans `.env.dev`).

### Modifié
- « Inventaire » devient « Vérifier le congélateur », avec une explication à l'écran (à quoi ça sert, comment faire). Boutons « Commencer la vérification », « ＋ Pas dans la liste ».
- Ajout : après « Ajouter », le produit reste choisi pour ajouter un autre paquet ; le panneau reste ouvert 8 s.
- Ajout : toucher un produit le choisit seulement (il passe en bleu) ; le gros bouton « Ajouter … » confirme. Plus d'ajout involontaire.
- Refonte de lisibilité (smartphone) : l'accueil commence par un résumé (« 3 produits à manger vite ») et range le stock en sections « À manger vite / Bientôt / Tranquille » ; chaque ligne affiche le nombre de portions et le délai en clair (« encore 12 jours », « 5 jours de retard ») avec un bouton « Sortir 1 » visible. Les tuiles du bas disparaissent.
- Ajout : la catégorie s'affiche en premier, et un compteur permet d'ajouter plusieurs portions d'un coup (1 par défaut).
- Fiche produit : actions sans doublon (« Sortir 1 portion », « Tout sortir », « Garder 1 mois de plus », « Tout jeter ») ; la quantité se corrige dans « Corriger une erreur ».
- Mots plus simples partout : « Garder 1 mois de plus » au lieu de « +1 mois », « Remettre » dans l'historique, « Absent à l'inventaire », boutons d'inventaire « Il y est / −1 / +1 / Absent ».
- Réglages : « Conservation » (durées par catégorie, en mois) en premier ; les sauvegardes sont repliées dans une partie « avancé », qui s'ouvre d'elle-même en cas d'échec.
- Smartphone : zone pouce fixe en bas de l'écran (tuiles, filtres, inventaire, annuler) ; bouton « + » intégré à la barre du bas ; actions principales en bas des panneaux.
- Dossier d'installation sur le serveur : `/opt/congelo`.
- Alerte de sauvegarde : chaque destination (locale, Nextcloud) est vérifiée séparément ; en fréquence hebdomadaire, l'alerte « pas de sauvegarde » se déclenche après 8 jours au lieu de 48 h.
- Smartphone : les bandeaux (inventaire en cours, sauvegarde en échec, rappel d'inventaire) passent du haut de l'écran à la zone pouce ; le message « Annuler » reste en bas même quand un panneau est ouvert.
- Toutes les cibles tactiles font au moins 48 px (filtres, bouton ↶, boutons des bandeaux et du message, interrupteurs des réglages, restauration dans l'historique).
- L'appli affiche « Le serveur ne répond pas » au bout de 15 s au lieu d'attendre indéfiniment (3 min pour les sauvegardes).

### Corrigé
- Réglages : la section Sauvegardes ne se referme plus toute seule et une saisie en cours n'est plus effacée par le rafraîchissement automatique.
- L'export CSV de l'historique s'arrêtait à 5 000 lignes sans prévenir : il contient maintenant tout l'historique.
- Smartphone : les boutons réservés au PC (« Imprimer la feuille d'inventaire », « Export CSV ») apparaissaient dans l'écran Inventaire.
- Smartphone : choisir un mois ou une date précise de congélation était impossible (le panneau se fermait dès l'ouverture du calendrier, surtout sur iPhone). Le choix se valide maintenant avec « Utiliser : <date> ».
- `update.sh` : en cas de retour à la version précédente, la base d'avant la mise à jour est remise en place (une migration pouvait la rendre illisible pour l'ancienne version).
- Annuler une sortie déjà restaurée depuis l'historique sur un autre appareil doublait le produit : l'annulation est maintenant refusée.
- Un échec de la sauvegarde locale était masqué si l'envoi Nextcloud réussissait.
- Restauration d'une sauvegarde annulée si la copie de l'état actuel échoue (elle continuait sans filet).
- Annuler / rétablir un changement de réglages de sauvegarde reprogramme bien la sauvegarde automatique.

### Sécurité
- Changer l'adresse ou l'utilisateur Nextcloud efface le mot de passe enregistré : il ne peut plus être envoyé à un autre serveur.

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
