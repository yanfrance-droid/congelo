# Journal des décisions — Congélo

Une entrée par décision structurante, la plus récente en haut. Une décision n'est jamais effacée : on la remplace par une nouvelle qui la cite.

Statuts : Proposée · Acceptée · Remplacée.

---

## D-048 — L'écran ne bouge jamais tout seul
- **Date** : 2026-12-28 · **Statut** : Acceptée
- **Contexte** : le rafraîchissement automatique (30 s, 5 s aux courses, retour dans l'appli) réécrivait tout l'écran, même sans nouveauté. La page remontait pendant la lecture d'une liste. Une coupure de réseau remplaçait l'Historique et le Bilan par un message d'erreur, puis la liste revenait tout en haut.
- **Décision** : tout l'affichage d'un écran passe par une seule fonction, `ecrire()` (`web/app.js`).
  - Rafraîchissement automatique et contenu identique : rien n'est touché.
  - Contenu nouveau : la ligne lue reste à la même hauteur, les filtres gardent leur position. L'affichage attend que la liste soit immobile.
  - Erreur pendant un rafraîchissement automatique : ce qui est affiché reste affiché.
  - Remontée en haut seulement quand l'utilisateur change d'écran, d'onglet, de page ou de partie des réglages.
- **Alternatives écartées** : supprimer le rafraîchissement automatique (les téléphones ne verraient plus la même chose) ; seulement remettre la position après coup (saut visible, et un défilement en cours serait interrompu).

## D-047 — Nextcloud : avec ou sans double authentification, au choix
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-030, D-046
- **Contexte** : la connexion marchait déjà dans les deux cas, mais l'écran ne parlait que du mot de passe d'application, et l'explication était repliée dans une longue aide.
- **Décision** :
  - Le formulaire pose la question : **« Double authentification ? » Oui / Non**. « Oui » par défaut : un mot de passe d'application marche dans tous les cas. Seuls les étapes affichées et le nom du champ changent ; le serveur reçoit un mot de passe dans les deux cas. Choix propre à l'appareil, rien en base.
  - « Oui » : trois étapes visibles, et un bouton qui ouvre la page Sécurité de ce Nextcloud. « Non » : le mot de passe habituel suffit.
  - Une adresse collée depuis le navigateur (« …/apps/files », « …/login ») est raccourcie, sans toucher à un sous-dossier (« /nextcloud »).
- **Alternatives écartées** : demander le code à 6 chiffres (il change sans arrêt, une sauvegarde de nuit échouerait) ; la connexion automatique de Nextcloud (« Login Flow ») : plus simple encore, mais bien plus de code pour un réglage fait une seule fois ; détecter la double authentification (Nextcloud répond « 401 » dans les deux cas).

## D-046 — Réglages : un sommaire, et tout s'enregistre tout seul
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-031 (onglets des réglages), D-042
- **Contexte** : un réglage modifié puis quitté sans toucher « Enregistrer » était perdu, sans aucun message. Les deux onglets faisaient plus de deux écrans chacun, et les sauvegardes montraient d'un coup les voyants, l'aide Nextcloud, le journal et la remise à zéro. « Vérifier », une action, se cachait au milieu des filtres.
- **Décision** :
  - **Sommaire** de cinq parties, au pouce : Mes congélateurs, Durées de conservation, Rappels, Sauvegardes, Apparence. Chaque ligne donne déjà la valeur actuelle. « ‹ Tous les réglages » ou le bouton retour du téléphone y ramène. Sur PC, il reste affiché à gauche.
  - **Chaque réglage s'enregistre dès qu'on le change**, avec « Annuler ». Seul le champ modifié est envoyé : deux téléphones ne s'écrasent pas. Valeur vide ou impossible : refusée avec les bornes, l'ancienne revient.
  - **Exception : la connexion Nextcloud** garde un bouton, « Enregistrer et tester » : adresse, utilisateur et mot de passe n'ont de sens qu'ensemble. Activer l'interrupteur ouvre le formulaire sans rien enregistrer, pour ne pas déclencher une fausse alerte la nuit suivante. La saisie en cours survit à un aller-retour dans Nextcloud ; la quitter affiche un message.
  - **Sauvegardes en deux niveaux** : l'état en une phrase et « Sauvegarder maintenant » ; tout le reste replié sous « Options avancées ». Un problème s'affiche toujours au premier niveau.
  - **« Vérifier » est un bouton à part**, à droite des filtres, toujours visible.
  - **Rien à filtrer, pas de filtres** : stock, courses et historique vides. « Vérifier » reste, pour un premier inventaire.
  - Tout ce qui se déplie porte la même flèche.
- **Alternatives écartées** : garder « Enregistrer » et avertir en quittant (une fenêtre de plus) ; un mode « expert » à activer (une fonction cachée est une fonction perdue).
- **Limite** : dans un champ chiffré, l'enregistrement se fait en quittant le champ, pas à chaque chiffre tapé.

## D-045 — Tablette, petit PC et téléphone couché
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : les deux mises en page (AGENTS.md §2 bis)
- **Contexte** : la mise en page était choisie sur la largeur seule. Une tablette couchée recevait donc le tableau du PC : boutons trop petits pour le doigt, « Sortir 1 » hors de l'écran (221 px de trop sur un iPad). Le même tableau dépassait sur un portable de 1 366 px. Téléphone couché, les filtres cachaient presque toute la liste.
- **Décision** :
  - **PC = au moins 1024 px ET une souris** (`pointer: fine`). Tout le reste a l'écran tactile, au pouce.
  - **À partir de 700 px sur l'écran tactile** : listes sur deux colonnes, panneaux centrés (720 px au plus). Aux courses, la colonne de gauche puis celle de droite, dans l'ordre du magasin.
  - **PC étroit** : menu et marges resserrés sous 1440 px ; sous 1300 px, la catégorie devient une icône et « Congelé le » se lit et se corrige dans la fiche. La colonne des actions reste collée à droite.
  - **Téléphone couché** : filtres sur une seule ligne, barre du bas plus basse.
- **Alternatives écartées** : une troisième mise en page propre à la tablette (à maintenir et à tester en plus) ; agrandir les boutons du tableau (encore plus large) ; bloquer la rotation (impossible sans installer l'appli).
- **Limite** : l'export CSV, l'impression et la recherche restent réservés au PC.

## D-044 — Des rubriques précises, plus de fourre-tout
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Remplace** : D-035 (rubriques) et la catégorie « Divers » de D-024 · **Précise** : D-041, D-042
- **Contexte** : tout ce qui n'était ni boisson ni pour animaux finissait dans « 🛒 Autres » (lait, lessive, couches…), et « 🧀 Divers » mêlait pain, beurre et herbes. Un article n'avait qu'une étiquette pour deux questions différentes : où l'acheter, où le ranger.
- **Décision** :
  - **Courses : 12 rubriques** dans l'ordre du magasin, sans « Autres ». `courses.rayon` (où il s'achète) est toujours renseigné ; `courses.categorie_id` (où il se range) seulement s'il se congèle. Les deux sont indépendants.
  - **Congélateur** : « Divers » est remplacé par 🥖 Pains et pâtes et 🧀 Beurre et fromage ; herbes en Légumes, glaçons en Desserts.
  - **Classement automatique** d'après le nom (`web/rayons.js`, partagé serveur / interface). Une correction du foyer l'emporte ensuite sur le dictionnaire.
  - **Retour des courses** : comme rien n'est coché d'avance, on propose largement, fruits et légumes frais compris, sauf une courte liste de ceux qui supportent mal la congélation.
  - **« ❓ À classer »** pour ce qui n'est pas reconnu : jamais proposée au choix, visible seulement si elle contient quelque chose, jamais bloquante. Elle ne peut pas redevenir un fourre-tout, puisqu'on ne peut pas y ranger exprès.
  - **Existant** : reclassé par la migration 009 et `server/src/classement.js`, dans la même transaction, y compris à la restauration d'une ancienne sauvegarde. Le numéro 6 est gardé (renommé) : aucune ligne n'est supprimée.
  - La liste des rubriques n'est plus figée dans la base (plus de `CHECK` sur `rayon`) : l'API la vérifie. Ajouter une rubrique ne demandera pas de migration.
- **Alternatives écartées** : des rubriques créées par l'utilisateur (réglages à remplir, contraire à la règle « personne ne prendra le temps ») ; demander la rubrique à chaque ajout (une touche de plus) ; ranger les inconnus dans Épicerie (erreur silencieuse) ; un service en ligne de reconnaissance (l'appli n'envoie rien sur Internet).
- **Limite** : le dictionnaire ne connaît pas toutes les marques ; elles se classent une fois à la main.

## D-043 — Vider un congélateur d'un coup (panne, dégivrage)
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-026
- **Contexte** : un congélateur s'arrête avec 30 produits dedans. Il fallait ouvrir 30 fiches pour les déplacer ou les jeter, et l'appli continuait d'afficher « Tranquille ».
- **Décision** :
  - Réglages → Mes congélateurs → **« Vider… »** (à la place de « Retirer » tant qu'il reste des produits). Un panneau liste tout le contenu, **déjà choisi** ; on décoche ce qui a un autre sort.
  - Trois actions au pouce : **Déplacer vers** un autre congélateur, **Sortir**, **Jeter**. Pas de confirmation : un seul « Annuler » par action. Après chaque action, ce qui reste est choisi à nouveau.
  - Un déplacement garde date, poids, quantité et origine du paquet.
  - Le serveur ne traite que les produits **encore dans ce congélateur** (`de`) : à deux téléphones, on ne jette pas ce que l'autre vient de déplacer.
  - Si le congélateur vidé était celui proposé à l'ajout sur ce téléphone, la destination le remplace.
  - Aide repliée « que garder, que jeter ? », d'après FoodSafety.gov (déjà source des durées). Aucune source officielle française trouvée.
  - Ce qui est jeté à cause d'une panne compte dans le gaspillage du Bilan, comme le reste : c'est bien de la nourriture perdue.
- **Alternatives écartées** : un état « en panne » par congélateur (à poser puis à enlever, pour un cas rare) ; un bouton sur l'écran Stock (encombre l'usage de tous les jours) ; un calcul automatique de ce qui est perdu (l'appli ne connaît pas la température).

## D-042 — Gestes quotidiens : 3 touches partout, jeter 1 paquet, un seul mot « paquet »
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-022, D-034, D-041
- **Contexte** : le panneau d'ajout s'ouvrait sur Légumes ; pour les 5 autres catégories il fallait 4 touches. Un produit tapé sans choisir de catégorie allait en Légumes sans le dire. Sur 4 paquets, on ne pouvait en jeter qu'en bloc. « Portion » et « paquet » désignaient la même chose. Un paquet pris en 3 fois comptait 3 dans le Bilan. Dans « Ajouter aux courses », une touche de trop ne se corrigeait pas.
- **Décision** :
  - **Ajout** : première vue = les 12 produits les plus rangés, toutes catégories confondues (`habituels_tous`), complétés par une proposition de chaque catégorie à tour de rôle. Les catégories restent au-dessus pour le reste. Si le stock est filtré sur une catégorie, le panneau s'ouvre dessus.
  - **Produit tapé** : catégorie devinée d'après le nom (`categorieProbable`), toujours écrite, corrigée d'une touche sans retaper.
  - **Jeter 1 paquet** dans la fiche. **« Plutôt jeté » / « Plutôt mangé »** dans l'historique : seul le motif change.
  - **« Paquet »** partout dans l'interface. Les noms techniques de l'API (`portions`) ne changent pas.
  - **Paquet entamé** : `archives.partie` (migration 008) marque une partie de paquet. Elle reste dans l'historique, mais le paquet compte **une fois** dans le Bilan et les suggestions, à sa dernière sortie et avec son motif.
  - **Courses** : dans le panneau d'ajout, « − » à côté d'un article déjà sur la liste en enlève un ; au dernier, il est retiré.
- **Alternatives écartées** : retenir la dernière catégorie (4 touches dès qu'on en change) ; compter des fractions de paquet (« 0,4 paquet mangé » ne parle à personne) ; demander « mangé ou jeté ? » à chaque sortie (une touche de plus).

## D-041 — Courses : articles retenus, plats maison, rangement article par article
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-032, D-033, D-035
- **Contexte** : la liste de courses est un pense-bête complet, mais un article tapé (« Compote ») devait être retapé chaque semaine. Un plat fait maison fini était proposé à l'achat. Au retour, une barquette partagée en 4 sachets entrait comme 1 paquet, et tout allait dans le même congélateur. La quantité ne se changeait que sur PC.
- **Décision** :
  - **Mémoire** calculée depuis `courses` (rien n'y est effacé), sans table nouvelle : tout article dont une ligne n'est pas `retire`, regroupé par nom normalisé, avec sa dernière rubrique. Retirer ou annuler une faute de frappe suffit donc à ne pas la retenir. Jusqu'à 12 « Vos articles » par rubrique, les plus fréquents sur un an d'abord ; les autres se retrouvent en tapant.
  - **Plats préparés** (catégorie 2) : jamais proposés d'office (dernier paquet, « Tout sorti », suggestions), sauf déjà achetés par la liste ou notés « Acheté surgelé ». Rien à saisir en plus.
  - **Retour des courses** : `ranger` accepte `{ id, quantite, congelateur_id, poids_g, surgele_mois }` par article. Les réglages n'apparaissent que sous un article choisi ; sans y toucher, le résultat est le même qu'avant (règle 2).
  - **Quantité** : −1 / +1 envoyés comme un écart (`ajout`), pour que deux téléphones ne s'écrasent pas. Pas de message : le nombre change sous le doigt.
- **Alternatives écartées** : demander « fait maison ou acheté ? » à l'ajout (une question de plus) ; une table d'articles favoris à gérer ; un écran par produit au retour (trop de touches).

## D-040 — « Urgent à manger », aliment reconnu dans tout le nom, « Acheté surgelé »
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-020, D-029 · **Modifie** : D-038 (durée par paquet)
- **Contexte** : le foyer veut qu'un produit arrivé à sa date soit simplement signalé comme urgent. « Steak haché » se gardait 3 mois mais « bœuf haché » 6 et « dinde hachée » 9 ; « saumon » 2 mois mais « pavé de saumon » 4. Le foyer range à la fois du fait maison et des surgelés du commerce, dont la date est sur le paquet.
- **Décision** :
  - Statut `depasse` dès `joursRestants <= 0`, affiché « Urgent à manger ». Pas de limite au nombre de « Garder 1 mois de plus » : le produit redevient urgent à chaque échéance.
  - Le début du nom décide toujours. Pour les viandes et les poissons, un aliment de la table nommé plus loin compte aussi, **seulement s'il raccourcit** la durée : dans le doute, l'appli prévient plus tôt. Aucune durée nouvelle : 3 mois pour la viande hachée de toute espèce (3 à 4 mois selon l'USDA, 2 à 3 selon Que Choisir), 2 mois pour le poisson gras.
  - « Acheté surgelé » : durée propre au paquet (`surgele_mois`, 1 à 24, migration 007, aussi dans `archives` pour « Remettre »). Quatre choix : 6, 12, 18, 24 mois. On choisit une **durée** ; la date limite, calculée, s'affiche pour la comparer au paquet (règle 6 respectée). Rien n'est coché d'avance, l'ajout reste en 3 touches (règle 2).
- **Alternatives écartées** : saisir la date du paquet (interdit par la règle 6) ; retenir « acheté surgelé » pour le produit (le même produit peut être maison la fois suivante) ; allonger une durée d'après un mot du milieu (« filet de poulet » à 9 mois) ; reconnaître partout dans les autres catégories (« pâte à pizza » n'est pas une pizza).

## D-039 — Vérification : corrections répétées, produit retrouvé, quantité protégée
- **Date** : 2026-12-26 · **Statut** : Acceptée · **Précise** : D-014, D-026
- **Contexte** : la vérification sert à remettre l'appli d'accord avec le congélateur, mais elle bloquait après une seule correction de ±1, et un produit retrouvé ailleurs était ajouté comme neuf, à la date du jour (il paraissait frais). « Corriger » renvoyait tous les champs et pouvait remettre une portion sortie sur un autre téléphone.
- **Décision** :
  - −1 / +1 envoient un **écart** (`ecart`), appliqué à la quantité actuelle du serveur : des touches rapides ou deux téléphones comptent tous. Le produit corrigé garde sa place jusqu'au suivant. Pas de message « Annuler » sur ces deux boutons : il couvrirait la ligne, et la touche inverse suffit.
  - Un lot n'a qu'**une ligne d'écart** par vérification dans `archives` : elle grandit, diminue, ou passe en `restauré`.
  - « Il est ici » (`POST /api/inventaire/retrouver`) déplace un produit du même nom (normalisé), rangé ailleurs ou noté absent, avec sa date d'origine. Il est proposé, jamais imposé.
  - Pour un produit vraiment nouveau, la date reste **facultative** (règle 2), mais mise en évidence ; elle ne vaut que pour ce produit.
  - Une quantité corrigée porte la quantité vue à l'écran (`quantite_vue`) : si elle a changé, refus 409.
- **Alternatives écartées** : rendre la date obligatoire pour un produit trouvé (une étape obligatoire de plus) ; déplacer automatiquement un produit du même nom (ce peut être un autre paquet).

## D-038 — Durée de conservation choisie par produit (facultative)
- **Date** : 2026-12-18 · **Statut** : Acceptée · **Précise** : D-029
- **Contexte** : le foyer voulait que l'appli demande le nombre de mois à garder. Une question à chaque ajout casserait les 3 touches (règle 2) ; la date limite saisie est interdite (règle 6).
- **Décision** : rien n'est demandé. Le conseil s'affiche dès le choix du produit ; « changer » (à l'ajout ou dans la fiche) propose 1 à 12 mois. Le choix est **retenu pour le produit** (nom normalisé, dans sa catégorie) et vaut pour tous ses paquets et les prochains : on ne le fait qu'une fois. On choisit une **durée** ; la date limite reste calculée (règle 6 respectée). Stockage dans `reglages.durees_perso` (JSON), sans table nouvelle ; changement annulable (journal), et oubli possible dans Réglages.
- **Alternatives écartées** : demander la durée à chaque ajout (une étape obligatoire de plus) ; une durée par paquet (à ressaisir à chaque fois, et deux paquets du même produit auraient deux règles).

## D-037 — Annuler / Rétablir bridés
- **Date** : 2026-12-18 · **Statut** : Acceptée · **Précise** : D-004
- **Contexte** : ↶ pouvait défaire, sans le voir, une action vieille de plusieurs jours ; une double touche défaisait deux actions.
- **Décision** : fenêtre de **10 minutes** (le serveur refuse au-delà, `journal.le` ; pour Rétablir, `journal.annule_le`, migration 006) ; le libellé de l'action est écrit sur le bouton ↶ ; anti-rafale de 0,6 s côté appareil, séparé pour ↶ et ↷ (Ctrl+Z puis Ctrl+Y reste possible). Les erreurs anciennes passent par l'Historique (« Remettre ») ou la fiche, qui gardent la date d'origine (règle 5).
- **Alternatives écartées** : confirmation avant d'annuler (interdite, §8) ; limite en nombre d'actions (ne protège pas d'une action ancienne).

## D-036 — Courses : « déjà au congélateur »
- **Date** : 2026-12-18 · **Statut** : Acceptée
- **Contexte** : on achetait ce qui dormait déjà au congélateur, parfois dans un autre.
- **Décision** : le serveur compare chaque article à acheter au stock de tous les congélateurs (nom normalisé, comme les doublons de la liste) et renvoie `au_congelateur` (portions, congélateurs). L'appli l'affiche sur la ligne et dans le message d'ajout, avec « Retirer de la liste » (= Annuler) ou « Garder » (`courses.garder`, migration 006) qui fait taire l'avertissement pour cet article. Pas de boîte de dialogue.

## D-035 — Courses : rubriques Animaux et Boissons
- **Date** : 2026-12-18 · **Statut** : Remplacée par D-044 · **Précise** : D-032
- **Contexte** : la rubrique « Autres » mélangeait tout ce qui n'est pas surgelé.
- **Décision** : colonne `courses.rayon` (`autres` | `animaux` | `boissons`, migration 006), renseignée seulement pour un article sans catégorie du congélateur ; les anciens articles hors congélateur passent en `autres`. Les listes de produits sont dans `web/logic.js` (`RAYONS_COURSES`), et un test vérifie qu'**aucun nom n'apparaît dans deux rubriques**, catégories du congélateur comprises. Pain et Beurre, qui se congèlent, restent dans Divers.

## D-034 — Bilan : statistiques dans l'Historique
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : les sorties sont archivées depuis la v0.1 pour de futurs KPI ; le foyer veut voir ce qui est mangé, jeté, acheté.
- **Décision** : un onglet « Bilan » dans l'Historique (pas de 6ᵉ entrée dans la barre du bas, qui rendrait les boutons trop petits). Tout est calculé à la demande par `GET /api/bilan` depuis `archives` (statut `sorti`) et `courses` : aucune table ni colonne nouvelle. Graphiques en HTML/CSS sans bibliothèque ; mangé en bleu, jeté en orange (paire validée pour le daltonisme en clair et en sombre, le vert / rouge du reste de l'appli ne l'est pas), chiffres toujours écrits et tableau disponible.

## D-033 — Fin des courses sans coche par défaut ; coches hors réseau et restauration
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : à la fin des courses, les surgelés étaient cochés d'avance pour le rangement ; une coche gardée hors réseau pouvait tomber sur un autre article si la base était restaurée avant son envoi (les numéros repartent de la sauvegarde).
- **Décision** : rien n'est coché d'avance, l'utilisateur choisit ce qu'il range (une touche de plus par produit, mais pas d'erreur de stock). La base porte un identifiant (`reglages.base_id`) renouvelé à chaque restauration et remise à zéro ; chaque coche en attente le transporte, le serveur refuse (409) une coche faite sur une autre base. Le manifeste des sauvegardes compte les articles de courses.

## D-032 — Liste de courses reliée au congélateur
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : le foyer veut une liste de courses « pratique et sympa ». Congélo sait déjà ce qui manque au congélateur.
- **Décision** :
  - 5ᵉ table métier `courses` (règle 11 mise à jour). Rien n'y est effacé : états `a_acheter` → `caddie` → `achete` / `retire`, base des suggestions et des futurs KPI.
  - Ajout en une touche (pas d'étape de validation : contrairement au congélateur, il n'y a rien de facultatif à régler). Proposition au dernier paquet sorti ; suggestions d'après la consommation des 6 derniers mois.
  - Au magasin : une touche = dans le caddie, balayage = retirer, « Annuler » partout (mutate / journal).
  - « Terminer » range au congélateur, en une action, les articles achetés qui y vont.
  - Barre du bas : Courses remplace Vérifier (occasionnel), qui passe dans la zone pouce du Stock.
  - Synchronisation toutes les 5 s sur l'écran Courses, sans redessiner pendant une saisie.
  - Coches gardées sur le téléphone sans réseau et renvoyées ensuite (PATCH idempotent). C'est un assouplissement de la règle 8, limité aux coches ; ce n'est pas un mode hors connexion.
- **Écartés** :
  - Supprimer un article coché : on perd l'historique et on ne peut plus ranger les achats au congélateur.
  - Un service worker : impossible sans HTTPS.
  - Une liste séparée par magasin : trop de touches pour un foyer.

## D-031 — Onglet Sauvegardes, copie sur l'appareil, tout restaurable
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : Réglages devenait long ; besoin d'une copie hors du serveur (règle 3-2-1) ; restaurer n'importe quelle sauvegarde, y compris celles d'avant mise à jour ; voir un journal.
- **Décision** : deux onglets dans la zone pouce (Général / Sauvegardes), pas de 6ᵉ bouton dans la barre du bas. Téléchargement d'une copie fraîche (`db.backup()`, comme les autres sauvegardes) ; import d'un fichier qui est **vérifié puis ajouté à la liste**, la restauration restant un geste séparé avec confirmation (D-019). Les copies `avant-maj_*` d'update.sh sont listées et restaurables (base brute + WAL éventuel appliqué à l'ouverture). Plus de limite à 30 dans la liste.
- **Écartés** : restaurer directement à l'import (trop facile de remplacer la base par erreur) ; copie automatique vers l'ordinateur (impossible sans logiciel sur le PC).

## D-030 — Voyants de sauvegarde et aide Nextcloud
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : savoir d'un coup d'œil si les sauvegardes marchent ; paramétrer Nextcloud avec la double authentification sans chercher.
- **Décision** : `GET /api/sauvegardes` renvoie un voyant par destination (`ok` / `echec` / `attente` / `inactif`), calculé depuis le journal et, pour Nextcloud, une vérification de connexion en direct. Messages d'erreur WebDAV traduits (401 → mot de passe d'application, 404, 403, 507, injoignable). Aide pas à pas repliable dans Réglages.
- **Écarté** : vérification Nextcloud en tâche de fond toutes les minutes (charge inutile ; la vérification à l'ouverture et la sauvegarde planifiée suffisent).

## D-029 — Durées conseillées par produit, avec sources
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : « on ne sait pas combien de temps conserver, c'est pour ça que je voulais une appli ». Une durée par catégorie est trop grossière (steak haché 3 mois, rôti 6 mois, saumon 2 mois, cabillaud 6 mois).
- **Décision** : table `DUREES_PRODUITS` dans `web/logic.js` (partagée serveur / interface), remplie d'après des sources publiques : [FoodSafety.gov](https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts) (gouvernement des États-Unis, revu le 19/09/2023) pour viandes, volailles, poissons, fruits de mer, soupes, pizza, quiche, nuggets ; [UFC-Que Choisir](https://www.quechoisir.org/conseils-conservation-des-aliments-quand-faut-il-les-jeter-n9595) (02/06/2021) pour beurre, fromage râpé, pain. Valeur basse de la fourchette (6 mois pour « 4 à 12 mois »). Reconnaissance par le début du nom, sans accents ni pluriel ; le nom le plus précis gagne ; seulement dans la catégorie prévue (un « Saumon » en Plats préparés est un plat cuisiné). Rien à saisir : la durée s'affiche dès le choix du produit.
- **Écartés** : sources françaises officielles (ANSES, ministères) sans tableau par aliment ; valeurs de Que Choisir pour les produits industriels (18 à 24 mois) qui concernent les surgelés du commerce, dont la date est sur le paquet. Produits sans source fiable (frites, glace, pâte à tarte, herbes, gâteaux…) : durée de leur catégorie.
- **Conséquences** : pas de changement de base ; les vues SQL `vue_congelateur` gardent la durée de la catégorie (lecture directe seulement), l'appli et les CSV utilisent la durée du produit. Durées pour la qualité : à −18 °C l'aliment reste sain au-delà.

## D-028 — Sortir une partie d'un paquet
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : on prend souvent 200 g d'un sachet de frites de 500 g ; il faut que le reste soit juste.
- **Décision** : dans la fiche produit, « Sortir une partie du paquet… » (100 / 200 / 250 / 500 g ou autre), seulement si le poids du paquet est connu. L'historique reçoit 1 paquet du poids sorti ; le paquet restant garde sa date. S'il y avait plusieurs paquets, un seul est entamé et passe sur sa propre ligne. Aucune colonne en plus : `archives.poids_g` porte le poids sorti, les KPI en grammes restent justes.
- **Conséquences** : « Sortir 1 » et le balayage ne changent pas (1 geste). Annulable comme toute sortie.

## D-027 — Présentation sobre
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : l'accueil était jugé « pas joli » : trop de couleurs sur le téléphone, tableau PC hérissé de champs.
- **Décision** : la couleur est réservée à l'urgence. Téléphone : trois compteurs en haut, cartes blanches avec une barre de couleur à gauche, délai en couleur, portions et lieu en gris, bouton « Sortir 1 » neutre. PC : quatre tuiles (les trois statuts avec le prochain produit concerné, plus « Au congélateur » par congélateur), tableau qui se lit comme un texte ; les champs n'apparaissent qu'au survol ou à la saisie (modification directe gardée).
- **Conséquences** : aucune fonction retirée ; test e2e « le tableau tient dans la largeur ».

## D-026 — Plusieurs congélateurs (Cuisine, Garage, Cellier)
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Modifie** la règle d'or 11 (3 → 4 tables)
- **Contexte** : le foyer a trois congélateurs ; il faut savoir où est rangé chaque produit.
- **Décision** : table `congelateurs` (nom, ordre, masque) et colonne `congelateur_id` sur `congelateur` et `archives` (migration 004, tout l'existant dans Cuisine). Choix à l'ajout préréglé sur le dernier congélateur utilisé du téléphone (`localStorage`), pour rester à 3 touches. Retirer = masquer, seulement si vide. Pas de clé étrangère sur les colonnes ajoutées (SQLite l'interdit avec une valeur par défaut) : le serveur vérifie. Annuler la création d'un congélateur qui contient des produits est refusé (409).
- **Conséquences** : filtre, « Déplacer vers… », Vérifier par congélateur, colonnes PC et CSV. Avec un seul congélateur, l'interface est inchangée. Tiroirs et étagères écartés (une étape de plus à chaque ajout).

## D-025 — Thème au choix : Auto / Clair / Sombre
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : le thème suivait seulement le réglage du téléphone ; on veut pouvoir le choisir.
- **Décision** : Réglages → Apparence, 3 boutons. Choix gardé sur chaque appareil (`localStorage`, clé `congelo.theme`), pas dans la base : chacun son écran. `web/theme.js`, chargé dans `<head>`, pose `data-theme` avant l'affichage (pas de flash) ; « Auto » suit le téléphone en direct.
- **Conséquences** : le CSS sombre dépend de `:root[data-theme="dark"]` et non plus de `prefers-color-scheme`.

## D-024 — Catégories Desserts et Divers
- **Date** : 2026-12-12 · **Statut** : Acceptée (« Divers » remplacée par D-044)
- **Contexte** : les glaces et le gruyère râpé n'entraient dans aucune des 4 catégories ; les ranger ailleurs donnait une date limite fausse.
- **Décision** : migration 003 ajoutant 🍨 Desserts (6 mois) et 🧀 Divers (4 mois, pour tout le reste), avec leurs produits proposés. Durées réglables comme les autres.
- **Conséquences** : 6 catégories ; panneau d'ajout en 2 lignes de 3 (boutons compacts, ≥ 48 px), vérification en une ligne de 6. Pas de création de catégorie par l'utilisateur pour l'instant (garder la base simple).

## D-023 — Poids facultatif par paquet ; « Vérifier » au lieu d'« inventaire »
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : le foyer congèle souvent un même produit en paquets de tailles différentes (500 g + 200 g) et veut sortir le bon. Par ailleurs, « Commencer l'inventaire » n'était pas compris.
- **Décision** : colonne `poids_g` (grammes d'un paquet, NULL = inconnu) dans `congelateur` et `archives` (migration 002) ; choix rapide facultatif dans l'ajout ; une ligne de stock par poids. Dans l'interface, l'inventaire devient « Vérifier le congélateur », avec une explication à l'écran ; noms de base et d'API inchangés.
- **Conséquences** : aucune étape obligatoire en plus ; statistiques en grammes possibles (`consommes_g`, `jetes_g`). Les actions journalisées avant la migration restent annulables (une colonne absente vaut NULL dans le contrôle de conflit). Les produits existants restent « sans poids ».

## D-022 — Ajout « choisir puis valider », « Supprimer » dans l'historique, remise à zéro
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Remplace** : la règle d’or n° 2 « 2 touches » · **Précise** : D-004, D-019, règle d'or n° 10
- **Contexte** : retour du foyer : toucher un produit l'ajoutait aussitôt, « sans laisser le choix » ; pour corriger une erreur, il faut pouvoir supprimer une ligne de l'historique ; il faut pouvoir remettre l'appli à zéro (après des essais).
- **Décision** :
  - Ajout : toucher un produit le **sélectionne** ; le gros bouton « Ajouter … (n portions) » valide. 3 touches. Portions et date restent facultatives.
  - Historique : bouton « Supprimer » à côté de « Remettre ». La ligne passe en `statut = 'supprimé'` (jamais effacée), hors historique, exports et KPI ; sans confirmation, annulable.
  - Remise à zéro dans les réglages : confirmation (comme la restauration, D-019), sauvegarde locale obligatoire juste avant, puis vidage de `congelateur`, `archives`, `inventaires`, `journal`. Réglages et catégories gardés.
- **Conséquences** : une touche de plus pour ajouter, mais plus d'ajout par erreur. La remise à zéro est la seule exception à « une archive n'est jamais effacée » ; elle reste réversible par la sauvegarde faite avant. Deux confirmations dans l'appli au lieu d'une.

## D-021 — Entretien automatique : journaux techniques seulement
- **Date** : 2026-12-12 · **Statut** : Acceptée
- **Contexte** : question du foyer « comment maintenir la base plus tard ? ». `archives` ne pèse qu'environ 100 Ko par an et doit rester complète (règle d'or n° 10). En revanche `journal` (copie complète de chaque action pour annuler) et `journal_sauvegardes` grossissaient sans fin, sans utilité au-delà de 50 actions par appareil.
- **Décision** : au plus une fois par semaine, juste après une sauvegarde réussie, suppression des actions abandonnées ou de plus d'un an dans `journal`, des lignes de plus d'un an dans `journal_sauvegardes` (en gardant les 100 dernières), puis `PRAGMA optimize`. Pas de `VACUUM` (inutile à ce volume, et il bloquerait la base). Aucune table métier n'est touchée.
- **Conséquences** : on ne peut pas annuler une action de plus d'un an (de toute façon refusée en pratique par le contrôle de conflit). La taille de la base et la date du dernier entretien sont visibles dans les réglages.

## D-020 — Accueil lisible : résumé et sections au lieu des tuiles (smartphone)
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Précise** : D-018
- **Contexte** : retour du foyer : « on ne comprend rien ». Le nombre à droite des lignes n'avait pas d'étiquette, les délais étaient abrégés (« dépassé de 31 j »), la ligne montrait la date de congélation au lieu du délai, les tuiles « Dépassé / Bientôt / OK » en bas ne ressemblaient pas à des boutons, le geste de sortie devait être expliqué par une phrase, et la fiche produit proposait 6 boutons dont deux identiques (« − » et « Sortir 1 »).
- **Décision** : sur smartphone, l'accueil commence par une phrase de résumé (lecture seule), puis la liste en trois sections « À manger vite / Bientôt / Tranquille » ; chaque ligne affiche les portions en toutes lettres, le délai en mots simples et un bouton « Sortir 1 » visible (le balayage reste). Les tuiles disparaissent du smartphone (gardées sur PC). L'ajout montre la catégorie en premier et un compteur de portions facultatif. La fiche produit n'a plus que des actions distinctes ; la quantité se corrige dans « Corriger une erreur ». Vocabulaire simple partout (« Garder 1 mois de plus », « Remettre », « Absent à l'inventaire »). Réglages : « Conservation » en premier, « Sauvegardes » replié.
- **Conséquences** : les boutons « Sortir 1 » et « Tout traiter » sont dans la liste qui défile, comme les lignes elles-mêmes l'étaient déjà ; le reste des commandes reste dans la zone pouce (D-018). Le panneau d'ajout peut défiler sur un petit écran quand il y a 12 produits habituels. Les textes viennent de fonctions pures partagées, testées. Valeurs en base inchangées.

## D-019 — Une seule confirmation : la restauration d'une sauvegarde
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Précise** : D-004
- **Contexte** : D-004 interdit les boîtes de confirmation. Restaurer une sauvegarde remplace pourtant toute la base, pour tout le foyer, et ne passe pas par « Annuler ».
- **Décision** : « Restaurer » une sauvegarde demande une confirmation, et c'est la seule de l'appli. L'état actuel est sauvegardé juste avant ; si cette copie échoue, rien n'est restauré.
- **Conséquences** : toute autre action reste immédiate, avec « Annuler ».

## D-018 — Zone pouce : commandes en bas, tuiles comprises
- **Date** : 2026-12-12 · **Statut** : Acceptée, précisée par D-020 (plus de tuiles sur smartphone) · **Précise** : D-008
- **Contexte** : la règle d'or n° 1 (tout élément interactif dans la moitié basse) était incompatible avec des tuiles d'alerte en haut de l'écran, prévues au départ sur smartphone.
- **Décision** : sur smartphone, toutes les commandes d'un écran (bandeaux, tuiles, filtres, onglets et boutons d'inventaire, annuler) sont regroupées dans une zone fixe au-dessus de la barre du bas ; le haut ne sert qu'à lire. Le message « Annuler » reste en bas, même panneau ouvert. Cibles de 48 × 48 px minimum. Le PC garde tuiles et bandeaux en haut.
- **Conséquences** : la zone pouce est un peu plus haute (filtres à 48 px, bandeau éventuel). Des tests de bout en bout vérifient sur 360×800 et 390×844 qu'aucune commande n'est dans la moitié haute, que toutes les cibles font 48 px, que les bandeaux sont dans la zone pouce et que le message ne cache pas les boutons d'un panneau.

## D-017 — Journal d'annulation `journal` à la place de `events`
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Remplace** : D-009
- **Contexte** : D-009 prévoyait une table `events` en ajout seul et des vues `stock` / `historique_sorties`. L'implémentation a retenu un modèle plus simple (D-010).
- **Décision** : la traçabilité permanente est portée par `archives` (jamais supprimée : `sorti`, `restauré`, `annulé`). L'annuler / rétablir s'appuie sur la table technique `journal` (état avant / après de chaque action, colonne `annule` : 0 actif, 1 annulé, 2 abandonné), 50 actions par appareil, avec contrôle de conflit sur `congelateur` et `archives`. Restauration de toute sortie sans limite de durée. Vues : `vue_congelateur`, `vue_archives`, `kpi_sorties_par_mois`.
- **Conséquences** : `journal` n'est pas une source de KPI et peut évoluer ; toute écriture passe par l'API.

## D-016 — Mot de passe Nextcloud lié à son serveur
- **Date** : 2026-12-12 · **Statut** : Acceptée · **Précise** : D-013
- **Contexte** : sans compte, tout appareil du réseau ou du tailnet peut modifier les réglages. En changeant l'adresse Nextcloud puis en touchant « Tester », il pouvait recevoir le mot de passe enregistré.
- **Décision** : changer l'adresse ou l'utilisateur Nextcloud sans fournir de mot de passe efface le mot de passe enregistré (`mdp_efface: true` dans la réponse, l'appli demande de le ressaisir). Annuler ce changement remet l'adresse et le mot de passe ensemble.
- **Conséquences** : une touche de plus pour le propriétaire s'il change d'adresse (rare) ; le mot de passe ne sort jamais vers un serveur non choisi avec lui.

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
- **Date** : 2026-12-11 · **Statut** : Remplacée par D-017 · **Remplace** : D-005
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
- **Date** : 2026-12-11 · **Statut** : Acceptée · **Précisée par** : D-019
- **Contexte** : chaque boîte de dialogue ajoute une touche et casse l'usage à une main.
- **Décision** : actions immédiates + bandeau « Annuler » 5 secondes.

## D-003 — Déploiement Docker, port 3002
- **Date** : 2026-12-11 · **Statut** : Acceptée
- **Contexte** : serveur Docker domestique géré avec Dockge ; ports pris : 22, 25, 3000, 3001, 5001, 8080, 8096, 8502.
- **Décision** : port hôte 3002, cohérent avec les autres applis perso (3000, 3001). Éviter 8920 (HTTPS Jellyfin).

## D-002 — Stock partagé via le serveur, sans compte
- **Date** : 2026-12-11 · **Statut** : Acceptée (accès extérieur tranché par D-011 : Tailscale)
- **Contexte** : l'appli est utilisée par plusieurs personnes du foyer ; des stocks séparés la rendraient inutile.
- **Décision** : une base SQLite unique sur le serveur ; tous les téléphones l'interrogent. Pas de compte utilisateur sur le réseau local.
- **Conséquences** : accès limité au réseau local tant que la question de l'accès extérieur n'est pas tranchée (VPN ou proxy authentifié).

## D-001 — PWA + Node.js/Fastify + SQLite
- **Date** : 2026-12-11 · **Statut** : Acceptée (sans service worker, voir D-011)
- **Contexte** : besoin d'une appli mobile rapide, installable, sans passer par les stores, hébergée à la maison.
- **Décision** : PWA légère côté front, API Fastify, SQLite dans un volume Docker.
- **Alternatives écartées** : appli native Flutter/React Native (stores, plus lourd) ; PostgreSQL (surdimensionné pour un foyer).
