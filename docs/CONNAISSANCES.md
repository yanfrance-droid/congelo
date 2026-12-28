# Base de connaissances — Congélo

Référence des règles métier. En cas de doute, ce fichier fait foi ; s'il est faux, on le corrige ici d'abord.

## 1. Glossaire

| Terme | Définition |
|---|---|
| Denrée | Un produit présent (ou sorti) du congélateur, avec une quantité et une date de congélation. |
| Produit habituel | Un nom déjà utilisé, proposé en raccourci dans le panneau d'ajout. |
| Date de congélation | Jour de mise au congélateur. Par défaut : aujourd'hui. |
| Durée préconisée | Temps de conservation conseillé pour une catégorie. |
| Date limite | Date de congélation + durée préconisée (+ prolongations éventuelles). Toujours calculée, jamais saisie. |
| Paquet | Ce qu'on range et ce qu'on sort : un sachet, une barquette, une boîte. Seul mot utilisé dans l'interface (D-042). |
| Sortie | Retrait d'une denrée (totale ou partielle). Toujours restaurable depuis l'historique. |
| Mode inventaire (date) | Saisie de denrées déjà congelées avec une date choisie, conservée pour les ajouts suivants. |
| Inventaire complet | Vérification du congélateur réel, catégorie par catégorie, pour corriger l'appli (§4 bis). |
| Archive | Une sortie enregistrée dans la table `archives`. Jamais supprimée : sert à l'historique et au bilan. |
| Liste de courses | Articles à acheter, partagés par le foyer ; « dans le caddie » au magasin, puis achetés (§6 bis). |
| Bilan | Statistiques calculées depuis les archives et les courses : mangé, jeté, gaspillage (§6 ter). |
| Gaspillage | Paquets jetés ÷ (paquets mangés + jetés), en pour cent. |
| Annuler / Rétablir | Undo / redo : défait ou refait les dernières actions de l'appareil. |

## 1 bis. Plateformes

**Zone pouce (smartphone)** : toutes les commandes d'un écran sont regroupées dans une zone fixe juste au-dessus de la barre du bas (bandeaux d'information, filtres, onglets et boutons d'inventaire, annuler). Le haut de l'écran ne sert qu'à lire ; seules les lignes du stock, qui défilent, portent leur propre bouton « Sortir 1 ». Dans les panneaux, les actions principales sont en bas, les corrections repliées en haut. Le message « Ajouté · Annuler » s'affiche toujours en bas ; quand un panneau est ouvert, le panneau remonte le temps du message pour ne rien cacher. Toute cible fait au moins 48 × 48 px.


- **Smartphone (Android, iPhone)** : plateforme prioritaire, conçue et optimisée pour le pouce.
- **PC bureau** : toutes les fonctions aussi (ajout, sortie, modification, restauration, réglages), dans une mise en page large : tableau du stock modifiable, historique filtrable, raccourcis Ctrl+Z / Ctrl+Y, impression et export CSV.
- À la maison : `http://192.168.0.59:3002` ; à l'extérieur : via Tailscale, même port. Pas de HTTPS. L'interface s'adapte à l'appareil ; les deux restent synchronisés.

### Rafraîchissement automatique (D-048)

- Quand : toutes les 30 s, toutes les 5 s sur l'écran Courses, et au retour dans l'appli. Dans les Réglages, seulement au retour dans l'appli.
- **L'écran ne bouge jamais tout seul** : sans nouveauté, rien n'est redessiné. Avec une nouveauté, la ligne lue reste à la même hauteur.
- Il attend : la fin d'un défilement, d'un balayage, d'une saisie, ou la fermeture d'un panneau.
- Réseau perdu : la liste déjà affichée reste visible, avec « Hors ligne » en haut.

## 2. Catégories et durées préconisées

| Code | Catégorie | Icône | Durée par défaut | Fourchette indicative |
|---|---|---|---|---|
| `legumes` | Légumes | 🥦 | 10 mois | 8 à 12 mois |
| `plats` | Plats préparés | 🍲 | 3 mois | 2 à 3 mois |
| `viandes` | Viandes | 🥩 | 6 mois | 4 à 12 mois |
| `poisson` | Poisson | 🐟 | 4 mois | 3 à 6 mois |
| `desserts` | Desserts (glaces, sorbets, fruits rouges, gâteaux) | 🍨 | 6 mois | 2 à 12 mois (glace entamée : 1 à 2 mois) |
| `pains` | Pains et pâtes (pain, viennoiseries, brioche, pâte à tarte) | 🥖 | 4 mois | 1 à 6 mois |
| `fromages` | Beurre et fromage (beurre, gruyère râpé, mozzarella) | 🧀 | 4 mois | 3 à 12 mois |
| `a_classer` | À classer (numéro 6, l'ancien « Divers ») : visible seulement si un produit y est | ❓ | 4 mois | — |

Desserts vient de la migration 003 (D-024), Pains et pâtes et Beurre et fromage de la migration 009 (D-044), avec la durée que le foyer avait réglée pour « Divers ».
- **Pas de fourre-tout** : « Divers » n'existe plus. La catégorie d'un produit tapé est devinée d'après son nom (`categorieProduit`, `web/rayons.js`) : l'aliment qui commence le nom, le plus long l'emportant, sinon celui qui y figure (« Filet de **poulet** »).
- **À classer** : un nom non reconnu ne bloque jamais l'ajout. Le produit va dans « ❓ À classer » ; on touche sa catégorie dans le panneau, ou plus tard dans sa fiche (une touche). La catégorie n'est jamais proposée au choix et disparaît quand elle est vide.
- Affichage : dans le panneau d'ajout, « ⭐ Habituels » et les 7 catégories en 2 lignes de 4 ; pendant la vérification, 2 lignes de 4 aussi.

Les durées sont modifiables dans les réglages. Une modification **recalcule** la date limite de toutes les denrées en stock.

### Durées conseillées par produit (D-029)
L'appli connaît la durée des produits courants ; elle passe **avant** celle de la catégorie. Rien à saisir : la durée s'affiche dès le choix du produit (« ⏱ Se garde 3 mois au congélateur · conseil FoodSafety.gov ») et dans la fiche produit. Liste complète et sources : Réglages → Conservation → « Durées conseillées par produit ».

| Produits | Durée | Source (fourchette) |
|---|---|---|
| Steak haché, viande hachée, boulettes ; tout ce qui est « haché » (bœuf, veau, porc, volaille) | 3 mois | FoodSafety.gov (3 à 4 mois) |
| Poulet, dinde, pintade entiers | 1 an | FoodSafety.gov (1 an) |
| Poulet, dinde, canard en morceaux | 9 mois | FoodSafety.gov (9 mois) |
| Steak, côte de bœuf, rôti, côtes de porc, escalopes, gigot | 6 mois | FoodSafety.gov (4 à 12 mois) |
| Saucisses, merguez, chipolatas ; lardons, bacon ; jambon | 1 mois | FoodSafety.gov (1 à 2 mois) |
| Saumon, thon, maquereau, sardine, truite (poissons gras), entiers, en pavé ou en filet | 2 mois | FoodSafety.gov (2 à 3 mois) |
| Cabillaud, sole, églefin, flétan (poissons maigres) | 6 mois | FoodSafety.gov (6 à 8 mois) |
| Colin, lieu, merlu | 4 mois | FoodSafety.gov (4 à 8 mois) |
| Crevettes, gambas, calamars | 6 mois | FoodSafety.gov (6 à 18 mois) |
| Moules, Saint-Jacques, huîtres (décortiquées) | 3 mois | FoodSafety.gov (3 à 4 mois) |
| Crabe, homard | 2 mois | FoodSafety.gov (2 à 4 mois) |
| Soupe, velouté ; quiche | 2 mois | FoodSafety.gov (2 à 3 mois) |
| Pizza ; nuggets, cordons bleus | 1 mois | FoodSafety.gov (1 à 2 / 1 à 3 mois) |
| Beurre (doux) / beurre salé | 3 mois / 12 mois | UFC-Que Choisir |
| Gruyère, emmental, comté (râpés ou non) | 6 mois | UFC-Que Choisir |
| Pain, baguette (pas les viennoiseries) | 1 mois | UFC-Que Choisir |

- Règle : **valeur basse** de la fourchette de la source (6 mois pour « 4 à 12 mois »).
- **Reconnaissance (D-040)** : le début du nom décide. Pour les viandes et les poissons, un aliment nommé plus loin (« bœuf **haché** », « pavé de **saumon** ») compte aussi, seulement s'il **raccourcit** la durée. Un « filet de poulet » garde donc 6 mois (la catégorie), pas les 9 mois du poulet.
- Une durée ne vaut que dans sa catégorie : « Saumon » en Plats préparés prend la durée des plats préparés.
- Ce sont des durées de **qualité** (goût, texture) : à −18 °C, un aliment reste sain au-delà (FoodSafety.gov). Pour un produit acheté surgelé, la date du paquet prime : voir « Acheté surgelé » ci-dessous.
- Produits sans source fiable (frites, légumes, glace, gâteaux, pâte à tarte, herbes, plats cuisinés maison…) : durée de leur catégorie.
- Les vues SQL (`vue_congelateur`) gardent la durée de la catégorie (ou celle du paquet acheté surgelé) ; l'appli et les exports utilisent la durée du produit.
Les fourchettes sont indicatives et à revérifier auprès de sources officielles (ANSES, fabricants).

### Acheté surgelé (facultatif, D-040)
Un surgelé du commerce se garde plus longtemps qu'un produit congelé maison, et sa date est sur le paquet. « ❄️ Acheté surgelé », à l'ajout ou dans la fiche (« changer »), propose **6 mois, 1 an, 18 ou 24 mois** à partir de la date de congélation (= mise au congélateur). La date limite calculée s'affiche : si le paquet indique une date plus proche, on choisit moins.

- Vaut pour **ce paquet seulement**, et passe avant toutes les autres durées. Rien n'est retenu pour les ajouts suivants, rien n'est coché d'avance.
- Un paquet maison et un paquet acheté surgelé du même produit sont deux lignes. ❄️ les distingue dans le stock.
- L'origine suit le paquet : sortie partielle, historique, « Remettre », vérification. « Garder 1 mois de plus » s'ajoute comme d'habitude.
- Stockage : `surgele_mois` dans `congelateur` et `archives` (migration 007 ; NULL = congelé maison).
- Proposé aussi au retour des courses, sous chaque produit rangé (§6 bis).

### Durée choisie par le foyer (facultative, D-038)
Le foyer peut choisir combien de temps il garde **un produit** : elle passe avant le conseil du produit et celui de la catégorie. On choisit une **durée**, jamais une date : la date limite reste calculée (règle 6).

- **À l'ajout** : sous le congélateur, « ⏱ Se garde 3 mois au congélateur · conseil FoodSafety.gov · changer ». « changer » déplie 1, 2, 3, 4, 6, 9 mois, 1 an et « Conseil (3 mois) ». Rien n'est obligatoire : sans y toucher, le conseil s'applique, toujours en 3 touches.
- Le choix est **retenu pour ce produit** (même nom, sans tenir compte des majuscules, accents ni pluriel, dans sa catégorie) : il vaut pour tous ses paquets en stock et pour les prochains ajouts. Le panneau affiche ensuite « Se garde 2 mois · votre choix ».
- **Dans la fiche** : « changer » sous la durée, mêmes choix. Choisir la durée conseillée efface le choix (plus rien n'est retenu).
- **Réglages → Durées de conservation → « Vos durées »** : la liste des choix du foyer, chacun avec « Oublier ».
- Annulable comme le reste ; annuler l'ajout fait aussi oublier le choix fait dans le même ajout. De 1 à 24 mois.
- Stockage : `reglages.durees_perso` (JSON, clé `catégorie|nom normalisé` → mois). Aucune table nouvelle.

## 3. Statut d'alerte

Calcul : `joursRestants = dateLimite - aujourdhui` (en jours).

| Statut | Nom affiché | Couleur | Condition |
|---|---|---|---|
| `depasse` | Urgent à manger | Rouge | `joursRestants ≤ 0` : dès le jour où la date est atteinte (D-040) |
| `bientot` | Bientôt | Orange | `1 ≤ joursRestants ≤ seuil` (seuil par défaut : 30 jours) |
| `ok` | Tranquille | Vert | `joursRestants > seuil` |

**Accueil smartphone (D-020)** :
- En haut, une phrase de résumé à lire : « 3 produits urgents à manger » (ou « à manger bientôt », ou « Rien ne presse »), puis le total « 12 produits · 27 paquets au congélateur ».
- La liste est découpée en trois sections dans cet ordre : Urgent à manger, Bientôt, Tranquille ; une section vide n'est pas affichée. Dans chaque section, tri par date limite croissante.
- Chaque ligne (carte blanche, barre de couleur à gauche selon l'urgence, D-027) : nom ; délai en mots simples et en couleur (« 5 jours de retard », « à manger aujourd'hui », « encore 12 jours », « encore 3 mois ») ; en gris, le **nombre de paquets en toutes lettres** (« 1 paquet », « 3 paquets de 500 g ») et le congélateur. Un bouton « Sortir 1 » est visible sur la ligne ; le balayage vers la gauche fait la même chose.
- En haut, trois compteurs (Urgent à manger / Bientôt / Tranquille), puis le total et le nombre de produits par congélateur. **Tri** : par date limite, la plus proche d'abord, puis par nom.
- Ces textes viennent de fonctions pures partagées (`web/logic.js` : `texteRestant`, `paquets`, `STATUTS`), testées unitairement.
- Sur PC, les trois statuts restent des tuiles cliquables qui filtrent le tableau.

### Actions au terme du délai

Le bouton « Tout traiter » de la section Urgent à manger (PC : une touche sur une tuile) ouvre la liste des produits concernés. Chaque ligne propose **3 gros boutons, une seule touche, aucune saisie** :

| Bouton | Effet | Archivé comme |
|---|---|---|
| ✔ Sorti | Sort le produit (toute la quantité restante) | `motif = 'consommé'` |
| ⏳ Garder 1 mois | Repousse la date limite d'un mois ; un 2e appui ajoute un mois de plus. Pas de limite : à la fin du mois ajouté, le produit redevient « Urgent à manger » | rien : le produit reste au congélateur |
| 🗑 Jeté | Sort le produit (toute la quantité restante) | `motif = 'jeté'` (KPI gaspillage) |

- **Les N d'un coup** (Urgent à manger uniquement) : « Tout sorti » ou « Tout jeté » pour tous les produits affichés, en une touche.
- Toutes ces actions passent par le message « Annuler » et l'historique, comme les autres.
- Le balayage et le bouton « Sortir 1 » restent disponibles partout (= sorti, un paquet).
- Un produit prolongé affiche un petit ⏳ sur sa ligne, pour ne pas oublier qu'il a déjà été repoussé.

### Fiche d'un produit
Une touche sur une ligne ouvre la fiche : paquets, « à manger avant le … », délai, date de congélation et catégorie. Puis des actions sans doublon :
- plusieurs paquets : « Sortir 1 paquet », « Tout sortir (N paquets) », « Garder 1 mois de plus », « Jeter 1 paquet », « Tout jeter (N) » ;
- un seul paquet : « Sortir du congélateur », « Garder 1 mois de plus », « Jeter ».

Corriger une erreur (nom, catégorie, date de congélation, nombre de paquets) se fait dans « Corriger une erreur », replié. Une correction n'est pas une sortie : rien n'est archivé.

### Mots affichés pour les motifs d'archive
`consommé` → « Sorti » · `jeté` → « Jeté » · `écart inventaire` → « Absent à l'inventaire ». Les valeurs en base ne changent pas.

**Pourquoi « Garder 1 mois de plus » est légitime** : à −18 °C, un aliment reste sain ; la durée préconisée concerne surtout la qualité (goût, texture, brûlures de congélation). La décision reste au foyer.

## 4. Dates de congélation

- **Usage courant** : date du jour, sans rien demander.
- **Correction** : modifiable après coup en touchant la ligne. Seuls les champs changés sont enregistrés ; une quantité modifiée entre-temps sur un autre téléphone n'est jamais écrasée (D-039).
- **Mode inventaire** :
  1. Pastille « Date : aujourd'hui » au-dessus des catégories dans le panneau d'ajout.
  2. Choix rapides, appliqués d'une touche : Aujourd'hui · Il y a 1 mois · Il y a 3 mois · Il y a 6 mois. Ou bien choisir un mois (jour fixé au 1er) ou une date précise, puis toucher « Utiliser : <date> » en bas du panneau (sur téléphone, le calendrier signale un changement avant la fin du choix : on ne valide donc jamais tout seul).
  3. La date choisie reste active pour les ajouts suivants ; la pastille passe en orange. Exception : pendant une vérification, chaque produit trouvé a sa propre date (§4 bis).
  4. Retour automatique à aujourd'hui à la fermeture de l'appli ou via « Revenir à aujourd'hui ».
- Une date de congélation ne peut pas être dans le futur.

## 4 bis. Vérifier le congélateur (inventaire complet)

But : que l'appli corresponde **exactement** au contenu réel du congélateur, en quelques minutes, en touchant le moins possible.

Dans l'interface, le mot « inventaire » est remplacé par **« Vérifier »** (bouton « 📋 Vérifier » de l'écran Stock, « Commencer la vérification », « Vérification en cours », « Vérification terminée ») : le mot n'était pas compris. L'écran explique en clair à quoi ça sert et comment faire, avant le bouton. En base et dans l'API, les noms restent `inventaires`, `/api/inventaire/…`, motif `écart inventaire` (affiché « Absent à la vérification »).

### Lancer une vérification
- Bouton **« 📋 Vérifier »** en bas de l'écran Stock, à droite des filtres (smartphone), ou le menu (PC), puis « Commencer la vérification ».
- La date du dernier inventaire est affichée ; un bandeau discret le propose si le dernier date de plus de 3 mois (réglable : 1, 3, 6 mois ou jamais).
- Un inventaire commencé **peut être interrompu et repris** plus tard : la progression est conservée.

### Déroulement, catégorie par catégorie
L'écran suit l'ordre du congélateur : une catégorie à la fois (🥦 → 🍲 → 🥩 → 🐟 → 🍨 → 🧀), avec une barre de progression « 12 / 31 vérifiés ».

Pour chaque produit attendu, **une seule touche** :

| Bouton | Signification | Effet |
|---|---|---|
| ✔ Il y est | La quantité est juste | Marqué vérifié |
| −1 / +1 | Le nombre de paquets a changé (autant de touches qu'il faut) | Quantité corrigée, puis vérifié |
| ✗ Absent | Le produit n'est plus là | Sorti et archivé avec `motif = 'écart inventaire'` |

- **« ✔ Tout bon »** en bas de chaque catégorie : marque tous les produits restants de la catégorie comme présents, en une touche.
- **« ＋ Pas dans la liste »** : ajoute un produit trouvé dans le congélateur mais absent de l'appli. Le panneau d'ajout s'ouvre avec « Congelé quand ? » en évidence. La date reste facultative (aujourd'hui par défaut, rappelé sur le bouton « Ajouter ») et ne vaut que pour ce produit.
- **« 📍 Il est ici » (D-039)** : si un produit du même nom (normalisé) est rangé ailleurs et pas encore vérifié, ou a été noté absent pendant cette vérification, l'appli le propose. Il est alors déplacé (en entier, ou un paquet) avec sa date d'origine, et compte comme vérifié et corrigé. S'il avait été noté absent en entier, il ne compte plus comme absent.
- **Corrections** : le produit en cours de correction garde sa place et ses boutons jusqu'à « ✔ C'est bon » ou au produit suivant. −1 s'arrête à 1 paquet : le dernier se note « Absent ». Pour un même lot, les corrections d'une vérification font **une seule** ligne d'écart dans l'historique ; +1 la réduit, jusqu'à l'effacer (statut `restauré`).
- Les produits vérifiés passent en bas de la liste, grisés : on voit tout de suite ce qu'il reste à contrôler. « Modifier » leur rend leurs boutons.
- On peut vérifier **à plusieurs téléphones** en même temps : un produit déjà vérifié ne compte qu'une fois (double touche, ou l'autre téléphone). « Annuler » retire seulement son propre comptage du résumé, jamais celui des autres. « Corrigés » compte les produits dont la **première** vérification est une correction ; corriger encore un produit déjà vérifié ne le recompte pas. Une seule vérification est ouverte à la fois, même avec « Rétablir ».

### Fin de l'inventaire
Résumé en une carte :
- nombre de produits vérifiés, corrigés, absents et ajoutés ;
- liste des écarts, chacun annulable ;
- produits dépassés repérés pendant l'inventaire, avec les boutons Consommé / Jeté / +1 mois (§3).

Bouton **« Terminer »** : l'inventaire est daté et enregistré. Les produits non vérifiés restent tels quels (aucune suppression automatique).

### Vue « Inventaire » (consultation organisée)
- Stock **regroupé par catégorie**, avec pour chacune : nombre de produits, quantité totale, nombre en alerte.
- Dans chaque catégorie, produits triés par date limite.
- Sur PC : **feuille d'inventaire imprimable** (une page, cases à cocher, colonnes produit · quantité · congelé le · à consommer avant), pratique devant le congélateur, et export CSV.

### Données
```sql
CREATE TABLE inventaires (
  id          INTEGER PRIMARY KEY,
  debut       TEXT NOT NULL,          -- date et heure de début
  fin         TEXT,                   -- NULL = inventaire en cours
  verifies    INTEGER NOT NULL DEFAULT 0,
  corriges    INTEGER NOT NULL DEFAULT 0,
  absents     INTEGER NOT NULL DEFAULT 0,
  ajoutes     INTEGER NOT NULL DEFAULT 0
);
-- Dans la table congelateur : colonne verifie_le (date du dernier contrôle d'inventaire).
-- Un produit est « vérifié » pour l'inventaire en cours si verifie_le >= inventaires.debut.
-- Les absents sont archivés avec motif = 'écart inventaire' : exclus des KPI consommation et gaspillage, suivis à part.
```

## 4 ter. Plusieurs congélateurs (D-026)

- Le foyer a plusieurs congélateurs : **Cuisine, Garage, Cellier** (créés par la migration 004 ; les produits déjà saisis vont dans Cuisine).
- **Réglages → Mes congélateurs** : ajouter, renommer (toucher le nom), retirer. On ne retire qu'un congélateur **vide** ; il est masqué, pas effacé, et l'historique garde son nom. Il en reste toujours au moins un. Recréer un congélateur retiré du même nom le fait revenir.
- **Ajout** : « 5. Dans quel congélateur ? ». Le dernier utilisé **sur ce téléphone** est déjà choisi : toujours 3 touches. Le bouton dit où : « ＋ Ajouter Poulet (1 paquet) · Garage ».
- **Stock** : chaque produit affiche « 📍 Garage » ; filtre « Tous / Cuisine / Garage / Cellier » en bas ; le résumé donne le nombre de produits par congélateur. Sur PC : colonne « Congélateur » modifiable.
- **Fiche produit** : « Déplacer vers : 📍 Cuisine / 📍 Cellier » déplace tout le lot ; annulable.
- Le même produit, à la même date et au même poids, dans deux congélateurs = **deux lignes**.
- **Vérifier** : on choisit en bas le congélateur devant lequel on est ; « Tout bon » ne valide que ce congélateur. La progression reste globale.
- **Historique et CSV** : chaque sortie garde le congélateur d'où elle vient ; « Remettre » la range dans ce congélateur (ou dans le premier s'il a été retiré).
- Avec **un seul** congélateur, l'appli n'affiche rien de tout cela.
- **Vider un congélateur (D-043)** : panne, dégivrage. Réglages → Mes congélateurs → « Vider… » ouvre la liste de son contenu, déjà choisi en entier. « Déplacer vers », « Sortir » ou « Jeter » s'applique à tout ce qui est choisi, avec un seul « Annuler ». Date, poids et quantité sont gardés. Un produit déjà déplacé par un autre téléphone n'est pas touché.
- **Panne : que garder, que jeter ?** (FoodSafety.gov, coupure de courant) Porte fermée, un congélateur plein reste froid environ 48 h, 24 h à moitié plein. Encore des cristaux de glace : peut retourner dans un congélateur. Décongelé mais à 4 °C au plus : l'appli conseille de le cuire et de le manger vite. Plus de 2 h au-dessus de 4 °C, glace fondue, ou doute : à jeter, sans goûter. L'appli l'explique mais ne décide pas : elle ne connaît pas la température.
- Les durées de conservation sont les mêmes pour tous les congélateurs.

## 5. Ajout

- Parcours (D-022) : « + » → les 12 produits les plus rangés du foyer, toutes catégories confondues, complétés par une proposition de chaque catégorie (`habituels_tous`, D-042) → touche sur un produit = **simple choix** (le produit passe en bleu, rien n'est ajouté) → gros bouton « ＋ Ajouter Poulet (1 paquet) » = ajout. 3 touches.
- Changer d'avis : toucher un autre produit remplace le choix ; retoucher le produit choisi l'annule. Changer de catégorie annule le choix, sauf pour un produit tapé : on corrige alors seulement sa catégorie.
- Toucher une catégorie montre ses produits ; la retoucher revient aux habituels. Si le stock est filtré sur une catégorie, le panneau s'ouvre dessus.
- **Produit tapé** : rangé dans la catégorie affichée ; sinon dans celle que son nom laisse deviner (`categorieProbable` : nom connu ou aliment de la table des durées qui commence le nom, le plus long gagne) ; sinon la dernière choisie. La catégorie est toujours écrite sous le nom.
- Le panneau se lit de haut en bas : « 1. Catégorie », « 2. Produit » (et « Autre produit » + « Choisir »), « 3. Paquets et date », puis « Ajouter … » et « Terminé ». Après le choix d'un produit, le bouton « Ajouter » est amené à l'écran.
- Compteur de paquets **facultatif** (− / +, 1 par défaut, 99 au plus). Après chaque ajout, il revient à 1 et le choix est vidé. Le choix est gardé pendant le choix de la date et en cas d'échec réseau (il suffit de revalider).
- Ajouter plusieurs fois le même produit incrémente la quantité de la même saisie.

### Poids d'un paquet (facultatif, D-023)
- Étape « 3. Poids d'un paquet (facultatif) » : Sans (par défaut), 100 g, 200 g, 250 g, 500 g, 1 kg, ou « Autre… » (champ en grammes, 1 g à 20 kg).
- **Une ligne par poids** : même produit, même date et même poids = même ligne (la quantité augmente) ; un autre poids, ou pas de poids, = une autre ligne. « Sortir 1 » sort donc toujours un paquet connu.
- Affichage : « 2 paquets de 500 g » (« 1,5 kg » au-delà de 1 000 g), sur les lignes, la fiche, l'historique, la vérification ; colonne « Poids (g) » modifiable sur PC ; colonne « Poids du paquet (g) » dans les exports CSV.
- Après un ajout, le produit et le poids restent choisis (le panneau reste ouvert 8 s, plus tant qu'on le touche) : pour congeler 500 g + 200 g, « Ajouter » avec 500 g, puis 200 g et « Ajouter ».
- Le poids se corrige dans « Corriger une erreur » (vide = inconnu). Il suit la sortie dans `archives` et revient avec « Remettre ».
- KPI : `kpi_sorties_par_mois` ajoute `consommes_g` et `jetes_g` (somme quantité × poids des seules sorties au poids connu ; vide si aucun poids connu).
- « Autre produit » : un seul champ texte, puis « Choisir » ; le produit devient ensuite un produit habituel de sa catégorie.
- Les produits habituels sont triés par fréquence d'utilisation.
- Retour visuel : vibration courte + bandeau « Ajouté · Annuler » (5 s).

## 6. Sortie, historique et droit à l'erreur

### Sortie
- Smartphone : bouton « Sortir 1 » sur la ligne, ou balayage de la ligne vers la gauche = sortie d'un paquet. PC : bouton « Sortir 1 » sur la ligne.
- Si la quantité tombe à 0, la denrée quitte la table `congelateur` ; chaque sortie est archivée dans `archives`, pour toujours.
- Pas de confirmation : l'annulation est toujours possible.

### Sortir une partie d'un paquet (D-028)
- Fiche produit → « ✂️ Sortir une partie du paquet… » : 100 g, 200 g, 250 g, 500 g (seulement les valeurs plus petites que le paquet) ou « Autre ». Une touche sur une valeur sort tout de suite ; « Annuler » est proposé.
- Exemple : sachet de frites de 500 g, on sort 200 g → l'historique note 1 paquet de 200 g, il reste **1 paquet de 300 g**, même date de congélation, même congélateur.
- Plusieurs paquets (3 × 500 g) : un seul est entamé → 2 × 500 g et 1 × 300 g, sur deux lignes.
- Seulement si le poids du paquet est connu ; sinon, le renseigner d'abord dans « Corriger une erreur ».

### Historique des sorties
- Chaque sortie est archivée **pour toujours** : date et heure, produit, catégorie, quantité, date de congélation d'origine, motif (consommé par défaut, jeté en option).
- Smartphone : onglet « Historique », le plus récent en haut, filtres par catégorie.
- Affichage par pages de 300 sorties : « Voir les sorties plus anciennes » en bas de la liste passe aux 300 suivantes, « Revenir aux plus récentes » ramène au début (téléphone et PC). Aucune sortie n'est hors de portée de « Remettre », et l'écran ne porte jamais de liste géante.
- PC : tableau complet, filtres par période et catégorie, recherche, export CSV.

### Annuler / Rétablir (undo / redo)
- Boutons ↶ Annuler et ↷ Rétablir dans la barre du bas (smartphone) et la barre d'outils (PC), plus Ctrl+Z / Ctrl+Y sur PC.
- Concerne **toutes** les actions : ajout, sortie, modification de date ou de quantité, restauration, réglages.
- **Bridé (D-037)** :
  - **10 minutes** : ↶ ne défait que les actions des 10 dernières minutes, et ↷ ne refait qu'une annulation de moins de 10 minutes. Au-delà, ↶ disparaît ; une erreur plus ancienne se corrige dans l'Historique (« Remettre ») ou la fiche du produit.
  - **On voit ce qu'on annule** : le bouton ↶ porte le libellé de l'action (« ↶ Sorti Bolognaise », sur PC dans la bulle et le libellé du bouton).
  - **Anti-rafale** : une touche est ignorée moins de 0,6 s après la précédente, et pendant qu'une annulation est en cours. Une double touche ne défait qu'une action.
- Pile de 50 actions **par appareil** : on n'annule jamais par accident l'action de quelqu'un d'autre du foyer.
- Un réglage, une catégorie ou un congélateur changé ensuite sur un autre appareil : l'annulation est refusée, avec un message (sinon on écraserait son choix).
- Une nouvelle action après une annulation vide la pile « Rétablir » (comportement classique).
- Le bandeau « Ajouté · Annuler » / « Sorti · Annuler » (5 s) est un raccourci vers le même mécanisme.
- Si la denrée a été modifiée depuis par un autre appareil, l'annulation est refusée avec un message clair ; on passe alors par l'historique. Même chose si la sortie a entre-temps été restaurée depuis l'historique sur un autre appareil (sinon le produit compterait deux fois), et pour un article de la liste de courses coché, retiré ou acheté entre-temps ailleurs.
- Annuler ou rétablir un changement de réglages de sauvegarde reprogramme aussitôt la sauvegarde automatique.

### Remettre depuis l'historique
- Sur n'importe quelle sortie de l'historique, sans limite de durée : « Remettre » (remet le produit au congélateur ; le mot « Restaurer » est réservé aux sauvegardes).
- La denrée revient avec sa **date de congélation d'origine** et la quantité sortie.
- L'archive n'est pas supprimée : elle passe en statut « restauré » (exclue des KPI). La restauration peut elle-même être annulée.

### Supprimer une ligne de l'historique (erreur de saisie)
- Bouton « Supprimer » sur chaque sortie, sans confirmation : la ligne disparaît de l'historique, des exports et des KPI, et le produit **ne revient pas** au congélateur (à la différence de « Remettre »).
- En base, la ligne n'est jamais effacée : `statut = 'supprimé'`. « Annuler » la remet dans l'historique.
- Une ligne supprimée ne peut plus être remise au congélateur.

**Sécurité alimentaire** : « Remettre » corrige une erreur de saisie. Un aliment réellement décongelé ne se recongèle pas tel quel ; s'il est cuisiné ensuite, il s'ajoute comme une nouvelle denrée, à la date du jour.

## 6 bis. Liste de courses (D-032)

**But** : ne plus oublier ce qui manque, et ne rien ressaisir en rentrant.

- **Ajouter** :
  - en sortant le **dernier paquet** d'un produit (consommé, pas jeté), le message propose « 🛒 Courses » : une touche. Avec « Tout sorti », tous les produits finis sont proposés ensemble : une touche les ajoute tous, un seul « Annuler » les retire ;
  - **plats préparés** (D-041) : souvent faits maison, ils ne sont jamais proposés d'office (dernier paquet, « Tout sorti », suggestions), sauf s'ils ont déjà été achetés par la liste ou notés « Acheté surgelé ». On peut toujours les ajouter soi-même ;
  - **suggestions** en bas de l'écran Courses : produits consommés au moins 2 fois en 6 mois et finis (« fini »), ou réduits à 1 paquet après au moins 3 consommations (« presque ») ; une suggestion écartée revient au bout d'une semaine (réglage propre au téléphone) ;
  - le **＋** de l'écran Courses : 12 rubriques et les 10 articles que le foyer achète le plus. **Une touche ajoute** ; retoucher en ajoute un de plus.
  - Même nom ajouté deux fois : une seule ligne. Si l'un des ajouts vient du congélateur, sa catégorie est gardée, pour qu'il soit proposé au rangement.
  - Un article déjà « à acheter » n'est pas doublé : l'ajout manuel augmente sa quantité, une proposition automatique ne change rien.
- **Articles retenus (D-041)** : tout article mis sur la liste et pas retiré est reproposé.
  - À l'ouverture : les 10 articles les plus souvent ajoutés depuis un an, toutes rubriques confondues, complétés par des articles courants. Dans une rubrique : « Vos articles » en tête (12 au plus), sans répéter les propositions de départ.
  - Pendant la frappe : les articles connus de **toutes** les rubriques (début du nom d'abord).
  - Un nom = une entrée (sans majuscules, accents ni pluriel), avec la dernière écriture et la dernière rubrique. Un article retiré ou annulé sans jamais avoir été acheté n'est pas retenu.
  - Calculé depuis `courses` : aucune table en plus. La remise à zéro vide aussi cette mémoire.
- **Quantité** : au téléphone, toucher « × 1 » sur la ligne ouvre − / + ; toucher le nombre referme. Sur PC, dans le tableau.
- **Rubriques (D-044)** : 12, dans l'ordre où l'on traverse le magasin. 🥕 Fruits et légumes · 🥖 Boulangerie · 🥩 Viandes · 🐟 Poisson · 🧀 Crèmerie · ❄️ Surgelés · 🥫 Épicerie · 🍪 Petit-déj et goûter · 🥤 Boissons · 🧽 Entretien · 🧴 Hygiène et bébé · 🐾 Animaux. La liste, le caddie et l'impression suivent cet ordre.
  - **La rubrique dit où l'article s'achète** (`courses.rayon`), **la catégorie dit où il se range au congélateur** (`courses.categorie_id`, vide s'il ne se congèle pas). Le pain s'achète en Boulangerie et se range dans Pains et pâtes ; le beurre, en Crèmerie et dans Beurre et fromage.
  - **Proposé au rangement** : viandes, poisson, boulangerie, surgelés, et les fruits (→ Desserts) et légumes (→ Légumes) frais, sauf ceux qui supportent mal la congélation (`NON_CONGELABLES` : salades, endives, concombres, radis, pastèque, pommes de terre). En Crèmerie, seulement beurre et fromages connus. Ce que le foyer a déjà rangé au congélateur est toujours proposé.
  - **Rubrique automatique** : celle demandée, sinon la dernière choisie par le foyer pour ce nom, sinon d'après le nom (dictionnaire de `web/rayons.js` ; « lait de coco » → Épicerie, « lait » → Crèmerie). Un nom reconnu va dans sa rubrique même si une autre est affichée ; un inconnu va dans celle affichée.
  - **❓ À classer** : un article inconnu tapé sans rubrique affichée. Il est ajouté quand même, en fin de liste. Une touche le classe : dans le panneau juste après l'ajout, ou « Classer » sur sa ligne. La rubrique n'est jamais proposée au choix et disparaît quand elle est vide.
  - **Corriger** : « Changer » juste après l'ajout ; ou toucher la quantité sur la ligne, puis « changer de rubrique » ; sur PC, le menu de la ligne. La correction est retenue, et annulable.
  - Aucun nom n'est dans deux rubriques (un test le vérifie).
- **Déjà au congélateur (D-036)** : un article à acheter dont le nom est en stock (même nom sans majuscules, accents ni pluriel, tous congélateurs) affiche « 🧊 2 au congélateur · Garage ». Dans la grille d'ajout, les produits en stock portent un badge « 🧊2 ».
  - À l'ajout, le message dit « 🛒 Steak haché ajouté · 🧊 déjà 4 au congélateur » avec « Retirer de la liste » (une touche, comme Annuler).
  - « Garder » sur la ligne : on l'achète quand même, l'avertissement disparaît pour cet article (`courses.garder = 1`), annulable.
- **Au magasin** : une touche = **dans le caddie** (coché, barré, en bas de la liste) ; retoucher = remis à acheter. **Balayage** vers la gauche = retiré, avec « Annuler ». Barre de progression « 3 / 8 dans le caddie ».
- **Sans réseau** : la coche s'affiche tout de suite, est gardée sur le téléphone et part dès que le serveur répond (« ⏳ en attente de réseau »). Si le serveur répond mais en erreur (panne, erreur 5xx), la coche est gardée de la même façon, avec un message, et renvoyée à la synchronisation suivante. Une coche sur un article retiré ailleurs entre-temps est abandonnée. Si la base a été **restaurée** (ou remise à zéro) entre la coche et son envoi, la coche est refusée et abandonnée, avec un message : la base change d'identifiant (`base_id` dans `reglages`) à chaque restauration, et chaque coche en attente porte celui de sa base.
- **Synchronisation** : toutes les 5 s sur l'écran Courses (deux personnes au magasin). L'écran n'est redessiné que si la liste a changé, et jamais pendant une saisie, un balayage ou un panneau ouvert : le changement s'affiche juste après.
- **Terminer les courses** : tout ce qui est dans le caddie est **acheté**. Les articles du congélateur (avec une catégorie) sont proposés **sans être cochés** : l'utilisateur touche ce qu'il range (un surgelé rangé par erreur fausserait le stock). Les articles choisis sont congelés aujourd'hui. Sous chacun, des réglages **facultatifs** (D-041) : nombre de paquets (au départ, la quantité achetée ; une barquette partagée en 4 sachets = 4 paquets), congélateur (le dernier choisi), poids, « Acheté surgelé ». Ce qui n'a pas été acheté reste sur la liste. « Annuler » défait tout, liste et congélateur.
- **Rien n'est effacé** : états `a_acheter` → `caddie` → `achete` (avec `range_au_congelateur`), ou `retire`. Base des suggestions et des futures statistiques. « Annuler » l'ajout d'un article le passe en `retire` (« Rétablir » le remet à acheter). Seule la remise à zéro vide la liste.
- La barre du bas devient **Stock · Courses · ＋ · Historique · Réglages** ; « Vérifier » passe dans la zone pouce de l'écran Stock (sur PC, il reste dans la barre latérale).

## 6 ter. Bilan (D-034)

Onglet « 📊 Bilan » de l'Historique (à côté de « 🕘 Sorties »), sur 3, 6 ou 12 mois (12 par défaut). Rien de nouveau n'est enregistré : tout est calculé depuis `archives` et `courses`.

- **Seules les vraies sorties comptent** : `archives.statut = 'sorti'`. Une erreur corrigée (« Remettre » → `restauré`, « Supprimer » → `supprimé`) n'apparaît jamais dans le bilan.
- **Ce mois-ci** : paquets mangés (`consommé`), paquets jetés (`jeté`), **gaspillage** = jetés ÷ (mangés + jetés), arrondi au pour cent, comparé au mois précédent. Les paquets introuvables à la vérification (`écart inventaire`) sont cités à part, hors gaspillage : on ne sait pas s'ils ont été mangés ou jetés.
- **Paquet entamé (D-042)** : une partie de paquet (`archives.partie = 1`) reste dans l'historique avec son poids, mais ne compte pas ici. Le paquet compte pour **1**, à sa dernière sortie et avec le motif de celle-ci.
- **Corriger un motif** : « Plutôt jeté » / « Plutôt mangé » dans l'historique (liste dans la colonne « Comment » sur PC). Seul le motif change, pas le stock. Pas pour un absent à la vérification ni pour une partie de paquet.
- **Mois par mois** : une colonne par mois, mangé (bleu) et jeté (orange) empilés ; le détail d'un mois s'affiche en touchant sa colonne ; « Voir les chiffres » ouvre le tableau.
- **Les plus mangés / les plus jetés** : top 5 en paquets (même produit = même nom, sans tenir compte des majuscules). Un produit jeté 2 fois ou plus donne un conseil (« en congeler moins à la fois »).
- **Temps au congélateur** : durée moyenne entre congélation et sortie des paquets mangés, par catégorie (moyenne pondérée par le nombre de paquets).
- **Courses** : nombre de fois où les courses ont été terminées (une date de fin = une fois), articles achetés, articles rangés au congélateur, top 5 des achats.
- Le message « Rien à montrer » ne s'affiche que s'il n'y a **ni** sortie, **ni** paquet introuvable à la vérification, **ni** achat sur la période. Les paquets introuvables sont cités pour le mois et pour toute la période.
- Couleurs : bleu / orange (paire lisible par les daltoniens, en clair et en sombre) ; chaque chiffre est aussi écrit, la couleur n'est jamais seule.

## 7. Base de données (SQLite) — simple et lisible

**Principe** : 5 tables à lire, en français, une ligne = une chose concrète.

| Table | Contient | Une ligne = |
|---|---|---|
| `categories` | Les 7 catégories (et « À classer ») avec leur durée | une catégorie |
| `congelateurs` | Les congélateurs du foyer (Cuisine, Garage, Cellier…) | un congélateur |
| `congelateur` | **Ce qu'il y a dans le congélateur maintenant** | un produit présent |
| `archives` | **Tout ce qui est sorti, pour toujours** (base du Bilan) | une sortie |
| `courses` | La liste de courses, et tout ce qui a été acheté ou retiré (D-032) | un article |

Plus des tables techniques : `journal` (annuler / rétablir), `reglages` et `journal_sauvegardes` (§8).

Migration 006 : `courses.garder` (0 / 1 : « Garder » malgré « déjà au congélateur », D-036), `journal.annule_le` (D-037).

Migration 009 (D-044) : catégories 7 (Pains et pâtes) et 8 (Beurre et fromage), 6 renommée « À classer » ; `courses.rayon` = rubrique du magasin pour **tous** les articles (12 identifiants de `web/rayons.js`, ou `a_classer` ; vérifiés par l'API, pas par la base). Dans la même transaction, `server/src/classement.js` reclasse d'après leur nom les produits, l'historique, les durées choisies et les articles existants. Rien n'est supprimé : un nom inconnu va dans « À classer ». La même conversion s'applique à une ancienne sauvegarde qu'on restaure.

```sql
CREATE TABLE categories (
  id          INTEGER PRIMARY KEY,
  nom         TEXT NOT NULL UNIQUE,      -- Légumes, Plats préparés, Viandes, Poisson
  icone       TEXT NOT NULL,
  duree_mois  INTEGER NOT NULL           -- durée de conservation préconisée
);

CREATE TABLE congelateur (               -- ce qu'il y a dedans, maintenant
  id            INTEGER PRIMARY KEY,
  produit       TEXT NOT NULL,           -- « Steak haché »
  categorie_id  INTEGER NOT NULL REFERENCES categories(id),
  quantite      INTEGER NOT NULL CHECK (quantite > 0),  -- nombre de paquets
  poids_g       INTEGER,                 -- poids d'UN paquet en grammes, facultatif (NULL = inconnu) — migration 002
  surgele_mois  INTEGER,                 -- acheté surgelé : durée de ce paquet en mois (NULL = congelé maison) — migration 007
  congele_le    TEXT NOT NULL,           -- AAAA-MM-JJ
  prolongation_mois INTEGER NOT NULL DEFAULT 0,  -- ajouté par « +1 mois »
  verifie_le    TEXT,                    -- dernier contrôle d'inventaire
  ajoute_le     TEXT NOT NULL,           -- date et heure de saisie
  congelateur_id INTEGER NOT NULL DEFAULT 1  -- où il est rangé (congelateurs.id) — migration 004
);

CREATE TABLE congelateurs (              -- migration 004 (D-026)
  id     INTEGER PRIMARY KEY,
  nom    TEXT NOT NULL UNIQUE COLLATE NOCASE,  -- Cuisine, Garage, Cellier
  ordre  INTEGER NOT NULL DEFAULT 0,     -- ordre d'affichage
  masque INTEGER NOT NULL DEFAULT 0      -- 1 = retiré : plus proposé, jamais effacé (l'historique garde son nom)
);

CREATE TABLE archives (                  -- ce qui est sorti : jamais supprimé
  id            INTEGER PRIMARY KEY,
  produit       TEXT NOT NULL,
  categorie_id  INTEGER NOT NULL REFERENCES categories(id),
  quantite      INTEGER NOT NULL,        -- quantité sortie
  poids_g       INTEGER,                 -- poids d'un paquet, repris du congélateur (NULL = inconnu)
  surgele_mois  INTEGER,                 -- repris du congélateur, pour « Remettre » (migration 007)
  congele_le    TEXT NOT NULL,           -- date de congélation d'origine
  sorti_le      TEXT NOT NULL,           -- date et heure de sortie
  motif         TEXT NOT NULL DEFAULT 'consommé',  -- consommé | jeté | écart inventaire
  statut        TEXT NOT NULL DEFAULT 'sorti',     -- sorti | restauré (« Remettre ») | supprimé (« Supprimer », erreur de saisie) | annulé (sortie défaite par « Annuler »)
  congelateur_id INTEGER,                -- d'où il est sorti — migration 004
  partie        INTEGER                  -- 1 = une partie d'un paquet, hors Bilan (NULL sinon) — migration 008
);

CREATE TABLE journal (                   -- technique : annuler / rétablir
  id        INTEGER PRIMARY KEY,
  le        TEXT NOT NULL,
  appareil  TEXT NOT NULL,               -- identifiant aléatoire de l'appareil
  action    TEXT NOT NULL,               -- ajout | sortie | modification | restauration | reglage
  avant     TEXT,                        -- état avant (JSON)
  apres     TEXT,                        -- état après (JSON)
  annule    INTEGER NOT NULL DEFAULT 0,
  annule_le TEXT                         -- migration 006 : heure de l'annulation (fenêtre de 10 min pour Rétablir, D-037)
);

CREATE TABLE reglages (
  cle     TEXT PRIMARY KEY,              -- seuil_alerte_jours
  valeur  TEXT NOT NULL
);

INSERT INTO categories (nom, icone, duree_mois) VALUES
  ('Légumes', '🥦', 10), ('Plats préparés', '🍲', 3), ('Viandes', '🥩', 6), ('Poisson', '🐟', 4);
INSERT INTO reglages VALUES ('seuil_alerte_jours', '30');
```

### Règles
- **Sortie** : la quantité baisse dans `congelateur` et une ligne est ajoutée dans `archives`. À 0, la ligne quitte `congelateur` ; l'archive, elle, reste pour toujours.
- **Restauration** (erreur) : la ligne d'archive passe en `statut = 'restauré'` — elle n'est **pas supprimée** — et le produit revient dans `congelateur` avec sa date d'origine. Les KPI ignorent les lignes restaurées.
- **Motif** : « consommé » par défaut (aucune touche en plus). « Jeté » se choisit dans les listes d'alerte (§3), pour mesurer le gaspillage.
- La date limite et le statut d'alerte ne sont pas stockés : ils se calculent.
- Les raccourcis « produits habituels » viennent des noms les plus fréquents de `congelateur` + `archives` : pas de table en plus.
- Toute modification passe par l'API (sinon elle échappe au journal et à l'annulation).

### Vues prêtes à lire

```sql
-- Ce qu'il y a dans le congélateur, par catégorie, le plus urgent en haut
CREATE VIEW vue_congelateur AS
SELECT c.icone || ' ' || c.nom AS categorie, g.produit, g.quantite, g.congele_le,
       date(g.congele_le, '+' || (COALESCE(g.surgele_mois, c.duree_mois) + g.prolongation_mois) || ' months') AS a_consommer_avant,
       CAST(julianday(date(g.congele_le, '+' || (COALESCE(g.surgele_mois, c.duree_mois) + g.prolongation_mois) || ' months')) - julianday('now','localtime') AS INTEGER) AS jours_restants,
       CASE WHEN g.prolongation_mois > 0 THEN 'prolongé de ' || g.prolongation_mois || ' mois' ELSE '' END AS prolongation,
       CASE WHEN g.surgele_mois IS NOT NULL THEN 'acheté surgelé' ELSE '' END AS origine   -- migration 007
FROM congelateur g JOIN categories c ON c.id = g.categorie_id
ORDER BY c.nom, a_consommer_avant;

-- Tout ce qui est sorti (hors erreurs corrigées), le plus récent en haut
CREATE VIEW vue_archives AS
SELECT a.sorti_le, c.icone || ' ' || c.nom AS categorie, a.produit, a.quantite, a.motif,
       a.congele_le,
       CAST(julianday(a.sorti_le) - julianday(a.congele_le) AS INTEGER) AS jours_au_congelateur
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
ORDER BY a.sorti_le DESC;

-- Exemple de KPI : sorties par mois et par catégorie
CREATE VIEW kpi_sorties_par_mois AS
SELECT strftime('%Y-%m', a.sorti_le) AS mois, c.nom AS categorie,
       SUM(CASE WHEN a.motif = 'consommé' THEN a.quantite ELSE 0 END) AS consommes,
       SUM(CASE WHEN a.motif = 'jeté' THEN a.quantite ELSE 0 END) AS jetes
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
GROUP BY mois, categorie
ORDER BY mois DESC, categorie;
```

### KPI futurs rendus possibles par `archives`
- Quantités consommées par mois et par catégorie.
- Taux de gaspillage (jeté / total sorti).
- Fiabilité de l'appli : écarts constatés à chaque inventaire.
- Durée moyenne passée au congélateur, par produit ou catégorie.
- Produits sortis après leur date limite.
- Produits les plus consommés (pour les courses).

## 8. Sauvegardes

Deux destinations, réglables dans **Réglages → Sauvegardes** (smartphone et PC) : le serveur lui-même (local) et Nextcloud. Une sauvegarde automatique par jour par défaut, à 03:00.

### Réglages proposés

| Réglage | Valeur par défaut | Choix |
|---|---|---|
| Sauvegarde automatique | Activée | Activée / désactivée |
| Fréquence | Tous les jours | Tous les jours · Chaque semaine (jour au choix) |
| Heure | 03:00 | Heure et minutes, fuseau Europe/Paris |
| Sauvegarde locale | Activée | Activée / désactivée |
| Conservation locale | 14 sauvegardes | 3 à 90 |
| Sauvegarde Nextcloud | Désactivée | Activée / désactivée |
| Adresse Nextcloud | `http://192.168.0.59:8080` | URL du serveur Nextcloud |
| Utilisateur | — | Identifiant Nextcloud |
| Double authentification (D-047) | Oui | Oui → mot de passe d'application (étapes affichées) ; Non → mot de passe habituel. Ne change que l'aide |
| Mot de passe | — | D'application (Nextcloud → Paramètres personnels → Sécurité) ou habituel |
| Dossier Nextcloud | `Congelo/Sauvegardes` | Créé automatiquement s'il n'existe pas |
| Conservation Nextcloud | 30 sauvegardes | 3 à 365 |

Boutons : **Sauvegarder maintenant** (premier niveau) · **Enregistrer et tester** (connexion Nextcloud).

### Écran Sauvegardes, copie sur l'appareil, restauration, journal (D-031)
- **Réglages (D-046)** : un sommaire de cinq parties (Mes congélateurs, Durées de conservation, Rappels, Sauvegardes avec son voyant, Apparence). Chaque réglage s'enregistre dès qu'il change, avec « Annuler » ; une valeur vide ou hors bornes est refusée. Seule la connexion Nextcloud a un bouton, « Enregistrer et tester ».
- **Sauvegardes, deux niveaux** : d'abord l'état en une phrase (« Tout est sauvegardé », dernière, prochaine), les voyants et « Sauvegarder maintenant » ; puis, repliés sous « Options avancées » : restaurer, copie sur cet appareil, sauvegarde automatique, Nextcloud, journal, remise à zéro.
- **Copie sur cet appareil** : « ⬇️ Télécharger une copie » enregistre une copie fraîche de toute la base (`.db.gz`) sur l'ordinateur ou le téléphone. « ⬆️ Importer une copie… » la renvoie au serveur : vérifiée (base SQLite, intégrité, tables de Congélo), puis rangée dans « Restaurer » → « Copies importées ». **Rien n'est remplacé** tant qu'on ne touche pas « Restaurer » (confirmation, D-019). Les copies importées ne sont jamais effacées par la rotation automatique.
- Une copie téléchargée ne compte pas comme sauvegarde planifiée (l'alerte « pas de sauvegarde depuis… » reste juste).
- **Restaurer** : toutes les sauvegardes sont restaurables, sans limite — sur le serveur, sur Nextcloud, importées, et celles faites par `update.sh` **avant chaque mise à jour** (`backups/avant-maj_congelo.db.*`). Les 5 plus récentes de chaque groupe sont affichées, les autres sous « Voir les N autres ». L'état actuel est toujours sauvegardé juste avant.
- **Contenu** : une sauvegarde (automatique, manuelle, Nextcloud ou téléchargée) est une copie de **toute** la base : stock, historique, courses et leurs rubriques, articles retenus, durées choisies, congélateurs, réglages. Une donnée ajoutée à la base est donc sauvegardée d'office ; `server/test/sauvegardes.test.js` compare toutes les tables après restauration, pour chaque chemin.
- **Sauvegarde d'une version plus ancienne** : elle est mise à jour (migrations et reclassement) avant de remplacer la base.
- Chaque sauvegarde indique aussi le nombre d'articles de la liste de courses (« 4 articles de courses »).
- **Journal** : les 50 dernières opérations (sauvegardes automatiques et manuelles, copies téléchargées et importées, restaurations, copies avant restauration ou remise à zéro), avec ✔ / ✖ et le message d'erreur.

### Voyants et aide (D-030)
- Un **voyant par destination** : 🟢 vert = OK, 🔴 rouge = problème (avec l'explication en clair), gris = pas encore de sauvegarde ou désactivée. Un seul voyant résume les deux sur la ligne « Sauvegardes » du sommaire des réglages.
- Nextcloud : la connexion est vérifiée **en direct** à chaque ouverture des Réglages ; une dernière sauvegarde en échec reste rouge jusqu'à la prochaine réussie (« Sauvegarder maintenant »).
- **Double authentification** : Nextcloud refuse alors le mot de passe principal pour WebDAV. Il faut un **mot de passe d'application** (Nextcloud → Paramètres personnels → Sécurité → « Créer un nouveau mot de passe d'application »). Un refus 401 l'explique dans le message.
- Messages : 401 → mot de passe refusé (mot de passe d'application) ; 404 → adresse ou utilisateur introuvable ; 403 → accès interdit ; 507 → espace plein ; pas de réponse → adresse/port faux ou Nextcloud éteint.
- Les étapes du mot de passe d'application sont dans le formulaire, avec un bouton vers la page Sécurité de Nextcloud (D-047). Le reste (adresse, utilisateur, voyant rouge) est sous « ❓ Aide ».

### Déroulement d'une sauvegarde
1. Copie à chaud de la base avec l'API de sauvegarde SQLite (`db.backup()`) : l'appli reste utilisable, la copie est cohérente.
2. Contrôle d'intégrité de la copie (`PRAGMA integrity_check`) ; si elle échoue, la sauvegarde est rejetée.
3. Compression : `congelo_AAAA-MM-JJ_HH-MM.db.gz`, accompagnée d'un `.json` (version de l'appli, date, nombre de produits au congélateur et d'archives, empreinte SHA-256).
4. Écriture locale dans `/backups` (dossier `backups/` du serveur).
5. Envoi vers Nextcloud par WebDAV (`/remote.php/dav/files/<utilisateur>/<dossier>/`), puis vérification de la taille reçue.
6. Suppression des sauvegardes les plus anciennes au-delà de la conservation choisie, de chaque côté.
7. Résultat inscrit dans le journal des sauvegardes.

En cas d'échec Nextcloud (serveur arrêté, mot de passe changé), la sauvegarde locale est quand même faite, et l'appli réessaie 3 fois à 10 minutes d'intervalle.

### Suivi
- L'état en une phrase dans **Réglages → Sauvegardes** : « ✅ Tout est sauvegardé », « ⚠️ Un problème de sauvegarde », « Pas encore de sauvegarde » ou « Les sauvegardes sont arrêtées », avec la dernière et la prochaine.
- **Bandeau d'alerte sur l'écran principal** si la dernière sauvegarde d'une destination active (locale ou Nextcloud, vérifiées séparément) a échoué, ou si aucune sauvegarde n'a réussi depuis plus de **48 h** (fréquence quotidienne) ou **8 jours** (fréquence hebdomadaire). C'est la seule alerte de sauvegarde visible au quotidien.
- Table lisible `journal_sauvegardes` : date, déclenchement (automatique / manuel / avant restauration), destination, fichier, taille, résultat, message d'erreur.

### Entretien automatique de la base
- **Une fois par semaine au plus**, juste après une sauvegarde **réussie** (automatique ou « Sauvegarder maintenant ») : ce qui est nettoyé existe donc encore dans la sauvegarde. Sans aucune sauvegarde réussie, pas d'entretien.
- Ne nettoie que les journaux techniques :
  - `journal` (annuler / rétablir) : actions abandonnées (au-delà des 50 dernières par appareil, ou « rétablir » perdu) et actions de plus d'un an ;
  - `journal_sauvegardes` : lignes de plus d'un an, en gardant toujours les 100 dernières.
- **Ne touche jamais** `categories`, `congelateur`, `archives` ni `inventaires` : l'historique des sorties est gardé pour toujours (règle d'or n° 10). Volume attendu : environ 100 Ko par an pour `archives`, sans conséquence pour SQLite.
- Puis `PRAGMA optimize` et remise à zéro du fichier WAL. Date du dernier entretien : réglage `entretien_le`.
- Si la sauvegarde automatique est désactivée, l'entretien ne se fait qu'après « Sauvegarder maintenant ».
- **Réglages → Sauvegardes → Journal** affiche la taille de la base, le nombre de sorties archivées et la date du dernier entretien.

### Remise à zéro (D-022)
- **Réglages → Sauvegardes → Remise à zéro → « Remettre l'appli à zéro… »**, avec une confirmation (une des deux seules de l'appli, avec la restauration).
- Vide `congelateur`, `archives`, `courses` (liste et articles retenus), `inventaires` et `journal` (plus rien à annuler). Garde `categories`, `reglages` (durées, sauvegardes, Nextcloud) et `journal_sauvegardes`.
- Une sauvegarde locale (`avant_raz`) est faite juste avant ; si elle échoue, **rien n'est effacé**. Pour revenir en arrière : restaurer cette sauvegarde.
- Côté API, la demande doit porter `{ "confirmation": "RAZ" }`.
- C'est la seule action qui efface vraiment des lignes de `archives`.

### Restauration
- Depuis **Réglages → Sauvegardes → Restaurer une sauvegarde** : liste des sauvegardes locales et Nextcloud, avec date, taille et contenu (nombre de produits et d'archives).
- « Restaurer » demande une confirmation (seule confirmation de l'appli, car l'action remplace toute la base).
- Avant de restaurer, l'appli fait **automatiquement une sauvegarde locale de l'état actuel** : une restauration se défait donc elle aussi. Si cette copie échoue, la restauration est annulée et rien ne change.
- Vérification de l'empreinte SHA-256 et de l'intégrité avant de remplacer la base.

### Sécurité
- Le mot de passe Nextcloud (d'application ou habituel) est chiffré en base (AES-256-GCM) avec la clé `CONGELO_SECRET` du fichier `.env`, générée à l'installation.
- L'API ne renvoie jamais le mot de passe : le champ affiche « ••••••• enregistré » et ne peut être que remplacé.
- Changer l'adresse Nextcloud ou l'utilisateur sans saisir de mot de passe **efface le mot de passe enregistré** : il ne peut jamais partir vers un autre serveur que celui pour lequel il a été saisi. L'appli demande alors de le ressaisir.
- Un **mot de passe d'application** Nextcloud est conseillé, et obligatoire avec la double authentification : il se révoque sans rien casser. Sans double authentification, le mot de passe habituel est accepté.
- Les sauvegardes faites par `scripts/update.sh` avant une mise à jour sont rangées dans le même dossier `backups/`, avec le préfixe `avant-maj_`.

### Modèle de données
```sql
-- Réglages de sauvegarde (dans la table reglages existante)
-- sauvegarde_auto (1/0), sauvegarde_frequence (jour|semaine), sauvegarde_jour (1-7), sauvegarde_heure (HH:MM),
-- local_actif (1/0), local_conservation, nextcloud_actif (1/0), nextcloud_url, nextcloud_utilisateur,
-- nextcloud_mdp_chiffre, nextcloud_dossier, nextcloud_conservation

CREATE TABLE journal_sauvegardes (
  id            INTEGER PRIMARY KEY,
  le            TEXT NOT NULL,          -- date et heure
  declenchement TEXT NOT NULL,          -- automatique | manuel | avant_restauration | restauration | avant_raz
  destination   TEXT NOT NULL,          -- local | nextcloud
  fichier       TEXT,
  taille_octets INTEGER,
  resultat      TEXT NOT NULL,          -- ok | echec
  message       TEXT
);
```

## 9. Hors périmètre (volontairement)

Photos, comptes utilisateurs, unités (g, kg), emplacements/tiroirs, code-barres, saisie de date limite. (Les statistiques sont arrivées avec le Bilan, §6 ter.)
Ces sujets peuvent revenir plus tard via une entrée dans `DECISIONS.md`.

## 10. Questions ouvertes

- Liste de départ des produits habituels par catégorie : à fixer avec le foyer.
