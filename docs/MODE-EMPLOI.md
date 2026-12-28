# 📖 Mode d'emploi de Congélo

Congélo tient la liste de ce qu'il y a dans le congélateur, dit quoi manger en premier et prépare les courses.
Tout le foyer partage la même liste : ce que l'un ajoute, l'autre le voit tout de suite.

> **En une phrase :** le **+** pour ajouter, un **balayage** pour sortir, et en cas d'erreur **« Annuler »**.

**Sommaire**
1. [Installer l'appli sur le téléphone](#1-installer-lappli-sur-le-téléphone)
2. [L'écran principal](#2-lécran-principal)
3. [Ajouter un produit](#3-ajouter-un-produit)
4. [Sortir un produit](#4-sortir-un-produit)
5. [La fiche d'un produit](#5-la-fiche-dun-produit)
6. [La liste de courses](#6-la-liste-de-courses)
7. [Historique et bilan](#7-historique-et-bilan)
8. [Vérifier le congélateur](#8-vérifier-le-congélateur)
9. [Réglages et sauvegardes](#9-réglages-et-sauvegardes)
10. [Sur le PC](#10-sur-le-pc)
11. [Questions fréquentes](#11-questions-fréquentes)

---

## 1. Installer l'appli sur le téléphone

Il n'y a rien à télécharger depuis un magasin d'applications : Congélo s'ouvre dans le navigateur et se range sur l'écran d'accueil comme une vraie appli.

1. Connecté au Wi-Fi de la maison, ouvrir l'adresse de Congélo, par exemple **`http://192.168.0.59:3002`**.
2. Ajouter le raccourci :
   - **iPhone** : dans Safari, bouton **Partager** → **« Sur l'écran d'accueil »** ;
   - **Android** : dans Chrome, menu **⋮** → **« Ajouter à l'écran d'accueil »**.
3. L'icône 🧊 Congélo apparaît sur l'écran d'accueil.

**Hors de la maison** (au magasin, par exemple), il faut que l'application **Tailscale** soit activée sur le téléphone, puis on ouvre l'adresse Tailscale du serveur. Demandez-la à la personne qui a installé Congélo.

---

## 2. L'écran principal

<img src="captures/mobile-01-stock.png" width="260" align="right" alt="Écran principal">

En haut, trois compteurs résument la situation :

- 🔴 **Urgent à manger** : la date conseillée est atteinte ou passée ;
- 🟠 **Bientôt** : à manger dans le mois ;
- 🟢 **Tranquille** : rien ne presse.

En dessous, le stock est **trié par urgence**. Chaque ligne indique le produit, le nombre de paquets et le délai en clair (« encore 12 jours », « 5 jours de retard »).

**Toutes les commandes sont en bas**, à portée de pouce :
- les filtres (congélateur, catégorie) ;
- **↶** pour annuler ;
- **📋 Vérifier**, à droite des filtres, pour comparer avec le vrai contenu ;
- la barre du bas : **Stock**, **Courses**, **+**, **Historique**, **Réglages**.

La date limite n'est **jamais à saisir** : Congélo la calcule à partir de la date de congélation et de la durée conseillée pour le produit (steak haché 3 mois, poulet 9 mois, pain 1 mois…).

<br clear="right">

---

## 3. Ajouter un produit

<img src="captures/mobile-03-ajout.png" width="260" align="right" alt="Ajouter un produit">

**3 touches** pour un produit habituel :

1. Toucher le gros **+** au milieu de la barre du bas.
2. Toucher le **produit** : ceux que vous rangez le plus souvent sont là, toutes catégories confondues. Il passe en bleu. Rien n'est encore ajouté, on peut changer d'avis.
3. Toucher le gros bouton **« Ajouter Poulet (1 paquet) »**.

C'est fait ✅. La date du jour est mise toute seule.

**Facultatif, si besoin :**
- **Poids d'un paquet** : 500 g, 1 kg… Utile pour sortir une partie d'un paquet plus tard.
- **Catégorie** : le produit n'est pas dans les habituels ? Touchez sa catégorie pour voir les autres. **⭐ Habituels** y revient.
- **Paquets** : − / + pour en ajouter plusieurs d'un coup.
- **Date** : « changer » pour ranger un produit congelé un autre jour.
- **Congélateur** : Cuisine, Garage… Le dernier utilisé est déjà choisi.
- **Autre produit** : un produit qui n'est pas dans la liste. Congélo devine sa catégorie et l'écrit ; si ce n'est pas la bonne, touchez la bonne en haut. Nom inconnu ? Touchez sa catégorie juste dessous, ou ajoutez-le tel quel : il ira dans **« ❓ À classer »** et sa fiche vous reposera la question. Il sera proposé les fois suivantes.

Après « Ajouter », le produit reste choisi : un deuxième paquet, c'est une touche de plus.

<br clear="right">

<img src="captures/mobile-14-duree.png" width="260" align="right" alt="Choisir combien de temps le produit se garde">

**Combien de temps il se garde ?**
Juste au-dessus du bouton, Congélo indique combien de temps le produit se garde (« ⏱ Se garde 9 mois au congélateur »). Vous n'avez rien à faire.

Vous préférez une autre durée ? Touchez **« changer »** et choisissez (1 mois à 1 an). Congélo **s'en souvient pour ce produit** : pour les paquets déjà rangés et pour les prochains. Il affiche alors « votre choix ». **« Conseil »** revient à la durée conseillée.

<br clear="right">

<img src="captures/mobile-16-achete-surgele.png" width="260" align="right" alt="Un paquet acheté surgelé">

**Acheté surgelé au magasin ?**
Ces produits se gardent plus longtemps que ceux que l'on congèle soi-même. Touchez **« ❄️ Acheté surgelé »**, puis 6 mois, 1 an, 18 ou 24 mois, **d'après la date du paquet**. Congélo affiche la date calculée : si le paquet indique une date plus proche, choisissez moins.

C'est facultatif, et cela ne vaut que pour **ce paquet**. Oublié ? Ouvrez sa fiche et touchez **« changer »** sous « ⏱ Se garde… ».

<br clear="right">

---

## 4. Sortir un produit

<img src="captures/mobile-04-sortie-annuler.png" width="260" align="right" alt="Sortir avec Annuler">

**Un seul geste :** balayer la ligne du produit, ou toucher **« Sortir 1 »**.

Il n'y a pas de question « Êtes-vous sûr ? ». À la place, un message apparaît en bas avec **« Annuler »** : une touche et tout revient comme avant.

- Le bouton **↶** annule aussi la dernière action, et **↷** la rétablit. Il écrit **ce qu'il va annuler** (« ↶ Sorti Bolognaise ») : on sait sur quoi on appuie.
- ↶ ne remonte que **10 minutes** en arrière, pour ne jamais défaire par erreur une action d'il y a longtemps. Une double touche ne défait qu'une action. Pour une erreur plus ancienne : **Historique → Remettre**, ou la fiche du produit.
- Quand on sort **le dernier paquet** d'un produit, Congélo propose **« 🛒 Courses »** pour l'ajouter à la liste de courses. Avec **« Tout sorti »**, tous les produits finis sont proposés d'un coup. Les plats préparés ne sont pas proposés, car ils sont souvent faits maison ; ceux que vous avez déjà achetés le sont.
- **Tout traiter** (dans la section « Urgent à manger ») ouvre la liste de ces produits : pour chacun, ou pour tous d'un coup, « Sorti » ou « Jeté ». « Garder 1 mois » repousse la date d'un produit ; il redeviendra urgent à la fin de ce mois.

Tout ce qui sort est gardé dans l'**Historique** : rien n'est jamais perdu.

<br clear="right">

---

## 5. La fiche d'un produit

<img src="captures/mobile-02-fiche.png" width="260" align="right" alt="Fiche produit">

Toucher le nom d'un produit ouvre sa fiche, avec la date de congélation, la date limite, le congélateur et la durée conseillée (avec sa source).

Ce qu'on peut y faire :
- **Sortir 1 paquet** ou **Tout sortir** ;
- **Sortir une partie du paquet…** : par exemple 200 g d'un sachet de 500 g. Il reste 300 g, avec la même date. Dans le bilan, un paquet pris en plusieurs fois compte pour **un seul**, quand il est fini ;
- **Garder 1 mois de plus** : le produit est encore bon, on repousse sa date ;
- **Déplacer vers** un autre congélateur ;
- **Jeter 1 paquet** ou **Tout jeter** : compté comme « jeté » dans le bilan ;
- **Corriger une erreur** : nom, catégorie, date, nombre de paquets, poids ;
- **changer** la durée de conservation (sous « ⏱ Se garde… ») : « ❄️ Acheté surgelé » pour ce paquet seulement, ou une durée pour tous les paquets congelés maison de ce produit.

<br clear="right">

---

## 6. La liste de courses

<img src="captures/mobile-05-courses.png" width="260" align="right" alt="Liste de courses">

Onglet **Courses** dans la barre du bas. La pastille rouge indique le nombre d'articles à acheter.

**Remplir la liste**
- Toucher le **+** : les articles que vous achetez le plus sont là. **Une touche ajoute l'article** ; retoucher en ajoute un de plus, et le **−** à côté en enlève un (au dernier, l'article quitte la liste).
- Pour le reste, **12 rubriques dans l'ordre du magasin** : fruits et légumes, boulangerie, viandes, poisson, crèmerie, surgelés, épicerie, petit-déj et goûter, boissons, entretien, hygiène et bébé, animaux. Retoucher la rubrique revient à vos articles.
- Congélo fait aussi des **suggestions** d'après ce que le foyer mange souvent (« Glace vanille · presque »). Une touche les ajoute.
- **La quantité** se change sur la ligne : touchez **« × 1 »**, puis **−** ou **+**. Touchez le nombre pour refermer.

<br clear="right">

<img src="captures/mobile-13-courses-ajout.png" width="260" align="right" alt="Ajouter aux courses : vos articles et les autres idées">

**Vos articles**
Un article qui n'est pas dans la grille ? Tapez-le en bas : Congélo **le range tout seul dans sa rubrique** (« Compote » → Petit-déj et goûter) et **le retient**. La prochaine fois, il est proposé dès l'ouverture, ou après ses premières lettres.

Pas la bonne rubrique ? **« Changer »**, puis touchez la bonne : Congélo s'en souviendra. Plus tard, c'est aussi possible depuis la liste : touchez **« × 1 »**, puis **« changer de rubrique »**.

Une faute de frappe ? Retirez l'article de la liste : il n'est pas retenu.

<br clear="right">

<img src="captures/mobile-18-a-classer.png" width="260" align="right" alt="Un article inconnu à classer">

**« ❓ À classer »**
Congélo ne connaît pas ce nom ? L'article est ajouté quand même. **Touchez sa rubrique en haut**, une seule fois : la prochaine, il ira tout seul au bon endroit.

Vous êtes pressé ? **« Plus tard »** : il attend en bas de la liste, avec un bouton **« Classer »**. Quand tout est classé, « À classer » disparaît.

**Déjà au congélateur ?**
Congélo regarde tous les congélateurs. Si un article de la liste y est déjà, la ligne l'écrit en orange (« 🧊 4 au congélateur · Cuisine »). Dans la grille, les produits en stock portent un petit « 🧊4 ».
- Au moment de l'ajout, le message propose **« Retirer de la liste »** : une touche.
- Vous l'achetez quand même ? Touchez **« Garder »** sur la ligne : l'avertissement disparaît.

**Au magasin**
- **Une touche** sur un article = il est **dans le caddie** ✓. Le compteur en haut avance (« 2 / 6 dans le caddie »).
- **Balayer** un article le retire de la liste. « Annuler » le fait revenir.
- La liste est **la même sur tous les téléphones**, mise à jour toutes les 5 secondes. On peut se partager les rayons !
- **Pas de réseau** au fond du magasin, ou serveur en panne ? Les coches restent sur le téléphone (« en attente ») et partent toutes seules dès que le serveur répond.

<br clear="right">

<img src="captures/mobile-06-fin-courses.png" width="260" align="right" alt="Fin des courses">

**De retour à la maison : « Terminer les courses »**

Congélo propose ce qui se congèle dans le caddie (surgelés, viande, poisson, pain, beurre, fruits et légumes frais…), **sans rien cocher d'avance**. On **touche ceux qu'on range** au congélateur, puis **« Terminer et ranger »**. Ils entrent au congélateur avec la date du jour, sans rien saisir.

Sous chaque produit touché, vous pouvez préciser, si vous le voulez :
- le **nombre de paquets** : une barquette partagée en 4 sachets, c'est 4 paquets ;
- le **congélateur**, différent pour chaque produit ;
- le **poids** d'un paquet, et **« ❄️ Acheté surgelé »**.

Vous n'en congelez qu'une partie ? Indiquez seulement ces paquets-là.

Les autres articles (lait, salade, lessive…) sont simplement notés comme achetés.

<br clear="right">

---

## 7. Historique et bilan

<img src="captures/mobile-08-bilan.png" width="260" align="right" alt="Bilan">

L'onglet **Historique** a deux parties, en bas de l'écran.

**🕘 Sorties** : tout ce qui est sorti du congélateur, jour par jour. Pour une erreur :
- **Remettre** : le produit revient au congélateur avec sa date d'origine ;
- **Plutôt jeté** / **Plutôt mangé** : vous aviez touché « Sortir », mais il est parti à la poubelle (ou l'inverse). Le bilan se corrige, le congélateur ne change pas. Sur PC, le choix se fait dans la colonne « Comment » ;
- **Supprimer** : la sortie était une erreur de saisie, elle disparaît de l'historique.

Les 300 dernières sorties s'affichent d'abord ; **« Voir les sorties plus anciennes »**, tout en bas, montre les suivantes.

**📊 Bilan**, sur 3, 6 ou 12 mois :
- **ce mois-ci** : paquets mangés, paquets jetés, part du **gaspillage** ;
- **mois par mois** : toucher une colonne pour voir le détail, et « Voir les chiffres » pour le tableau ;
- **les plus mangés** et **les plus jetés**, avec un petit conseil si un produit est souvent jeté ;
- **le temps moyen** passé au congélateur, par catégorie ;
- **les courses** : combien de fois, combien d'articles, les achats les plus fréquents.

Les erreurs corrigées (« Remettre », « Supprimer ») ne comptent jamais dans le bilan.

<br clear="right">

---

## 8. Vérifier le congélateur

<img src="captures/mobile-09-verifier.png" width="260" align="right" alt="Vérifier le congélateur">

De temps en temps (Congélo le rappelle tous les 3 mois), on vérifie que l'appli correspond bien au contenu réel du congélateur. Bouton **📋 Vérifier** sur l'écran Stock.

1. **« Commencer la vérification »**.
2. Pour chaque catégorie, ouvrir le tiroir et toucher, pour chaque produit :
   - **✓ Il y est** : rien ne change ;
   - **−1 / +1** : il y a un paquet de moins ou de plus. Touchez autant de fois qu'il faut, puis **« ✔ C'est bon »** (ou passez au produit suivant) ;
   - **✗ Absent** : il n'y est plus. Il passe dans l'historique comme « absent » ;
   - **＋ Pas dans la liste** : un produit trouvé que la liste ne montre pas (voir ci-dessous).
3. **« ✔ Tout bon »** valide une catégorie entière d'un coup.

Touché trop vite ? **Modifier**, sur un produit vérifié, rend ses boutons.

On peut s'arrêter en cours de route et reprendre plus tard. À la fin, un résumé indique ce qui a changé.

<br clear="right">

### Un produit trouvé, mais pas dans la liste

<img src="captures/mobile-15-il-est-ici.png" width="260" align="right" alt="Un produit retrouvé dans un autre congélateur">

Touchez **＋ Pas dans la liste** et choisissez le produit.

- **Congélo le connaît déjà** (il est noté dans un autre congélateur, ou vous l'avez marqué absent tout à l'heure) : il demande « C'est peut-être celui-ci ? ». Touchez **📍 Il est ici** : le produit est déplacé et **garde sa vraie date**.
- **C'est un autre paquet** : continuez, et indiquez à peu près quand il a été congelé (**Congelé quand ?**). Sans réponse, Congélo note aujourd'hui.

<br clear="right">

---

## 9. Réglages et sauvegardes

<img src="captures/mobile-19-reglages.png" width="260" align="right" alt="Le sommaire des réglages">

Touchez **Réglages** : cinq lignes, chacune avec sa valeur actuelle. Touchez-en une pour l'ouvrir, puis **« ‹ Tous les réglages »** (ou le bouton retour du téléphone) pour revenir.

- **Mes congélateurs** : en ajouter, en renommer, en retirer, ou en **vider** un d'un coup (panne, dégivrage : voir la question plus bas) ;
- **Durées de conservation** : la durée de chaque catégorie, vos choix, et les durées conseillées par produit avec leurs sources ;
- **Rappels** : à partir de quand un produit passe en « Bientôt », et tous les combien de mois vérifier le congélateur ;
- **Sauvegardes** : voir ci-dessous ;
- **Apparence** : Auto (comme le téléphone), Clair ou Sombre.

**Rien à enregistrer** : un réglage changé est gardé tout de suite. Un message le confirme, avec **« Annuler »** si c'était une erreur.

<br clear="right">

### Les sauvegardes

<img src="captures/mobile-10-sauvegardes.png" width="260" align="right" alt="L'écran des sauvegardes">

En haut, l'essentiel : **« ✅ Tout est sauvegardé »**, la date de la dernière et de la prochaine, et **💾 Sauvegarder maintenant**. En cas de problème, il s'affiche là, avec l'explication en clair. Le reste est rangé dans les **options avancées** ; touchez une ligne pour l'ouvrir.

- **Sauvegarde automatique** : chaque nuit sur le serveur. La fréquence et l'heure se changent.
- **Nextcloud** : une deuxième copie ailleurs, avec ou sans double authentification (voir juste après). C'est le seul réglage avec un bouton : **« Enregistrer et tester »**.
- **Copie sur cet appareil** : télécharger une copie complète sur l'ordinateur, et la réimporter plus tard.
- **Tout est dedans** : congélateurs, historique, courses et leurs rubriques, articles retenus, durées choisies, réglages. Automatique, manuelle ou téléchargée, c'est la même copie complète.
- **Restaurer une sauvegarde** : revenir à n'importe quelle sauvegarde, même d'une version plus ancienne (elle est mise à jour toute seule). L'état actuel est d'abord sauvegardé, par sécurité.
- **Journal** : la liste de toutes les sauvegardes, copies et restaurations.
- **Remise à zéro** : vide le congélateur, l'historique (donc le bilan) et la liste de courses. Les réglages sont gardés. Une confirmation est demandée et une sauvegarde est faite juste avant : on peut revenir en arrière.

<br clear="right">

### Relier Nextcloud

<img src="captures/mobile-20-nextcloud.png" width="260" align="right" alt="Relier Nextcloud, avec ou sans double authentification">

**Réglages → Sauvegardes → Nextcloud**, puis activez « Sauvegarde Nextcloud ».

1. **Adresse** : celle de Nextcloud dans le navigateur. Vous pouvez la coller en entier, Congélo garde la partie utile.
2. **Utilisateur** : votre identifiant Nextcloud.
3. **Double authentification ?** Nextcloud vous demande-t-il un code en plus du mot de passe ?
   - **🔐 Oui** : il faut un *mot de passe d'application*. Les étapes sont affichées, et un bouton ouvre la bonne page de Nextcloud. Créez-le, copiez-le, revenez le coller : ce que vous aviez déjà rempli est toujours là.
   - **Non** : votre mot de passe habituel suffit.
   - **Vous ne savez pas ?** Gardez « Oui », cela marche dans tous les cas.
4. **« Enregistrer et tester »** : le voyant passe au vert, ou le message dit ce qui ne va pas.

Congélo ne demande jamais le code à 6 chiffres.

<br clear="right">

---

## 10. Sur le PC

<img src="captures/pc-01-stock.png" alt="Congélo sur PC">

Même adresse, toutes les fonctions, avec une mise en page large :
- **Stock** : un tableau avec recherche, tri par colonne et **modification directe** dans les cellules ;
- **Courses** : ajout au clavier (Entrée) ; la **rubrique** se choisit toute seule, et se change dans le tableau. Les articles déjà connus sont proposés pendant la frappe. Quantités modifiables, « Garder », **impression** de la liste ;
- **Historique** : filtres par date, catégorie et motif, et **export CSV** pour Excel ;
- **Vérifier** : feuille d'inventaire imprimable ;
- **Ctrl+Z** pour annuler, **Ctrl+Y** pour rétablir (10 minutes, comme sur le téléphone).

Sur un petit écran de portable, la catégorie peut se réduire à son icône, et la date de congélation se trouver seulement dans la **« Fiche »**.

### Sur une tablette, ou téléphone couché

<img src="captures/tablette-01-stock.png" alt="Congélo sur une tablette">

C'est l'écran du téléphone, avec les **mêmes gestes** et la liste sur **deux colonnes**. Tournez l'appareil : l'affichage s'adapte tout seul. L'impression, l'export CSV et la recherche se font sur le PC.

---

## 11. Questions fréquentes

**J'ai sorti le mauvais produit !**
Touchez « Annuler » dans le message en bas, ou le bouton ↶ (pendant 10 minutes). Si c'était il y a plus longtemps : **Historique → Sorties → Remettre**.

**« Le serveur ne répond pas » s'affiche.**
Le téléphone n'arrive pas à joindre le serveur. Vérifiez le Wi-Fi de la maison, ou Tailscale si vous êtes dehors. Ce qui était en cours de saisie n'est pas perdu.

**Un congélateur est en panne !**

<img src="captures/mobile-17-vider.png" width="260" align="right" alt="Vider un congélateur">

Gardez la porte fermée : plein, il reste froid environ 48 heures (24 heures à moitié plein). Puis **Réglages → Mes congélateurs → « Vider… »** :
1. Tout son contenu est déjà coché. Décochez ce qui a un autre sort (ou **« Tout décocher »**, puis cochez).
2. Touchez **« Déplacer vers »** un autre congélateur, **« Sortir »** ou **« Jeter »**. Ce qui reste est coché à nouveau : on continue jusqu'à ce que la liste soit vide.

Chaque action s'annule d'une touche, et les dates d'origine sont gardées. « Panne : que garder, que jeter ? » rappelle les conseils. Le congélateur ne sera pas réparé ? Une fois vide, **« Retirer »** apparaît.

<br clear="right">

**Un voyant de sauvegarde est rouge.**
Ouvrez **Réglages → Sauvegardes** : le message dit ce qui ne va pas (mot de passe Nextcloud refusé, serveur injoignable, espace plein…).

**Où est passée la catégorie « Divers » ? Et « Autres » dans les courses ?**
Elles mélangeaient tout. Vos produits ont été reclassés tout seuls : pain et viennoiseries dans **Pains et pâtes**, beurre et gruyère dans **Beurre et fromage**, herbes dans Légumes, glaçons dans Desserts. Les courses ont 12 rubriques. Rien n'est perdu : ce que Congélo n'a pas reconnu est dans **« ❓ À classer »**, à ranger d'une touche.

**Après la mise à jour, certains produits sont devenus urgents.**
Les durées conseillées sont plus justes : tous les hachés se gardent 3 mois et tous les saumons 2 mois. Les dates des paquets déjà rangés ont donc été recalculées. Un paquet acheté surgelé ? Sa fiche → **« changer »** → **« ❄️ Acheté surgelé »**, d'après la date du paquet.

**La durée conseillée ne me convient pas.**
Pour un produit : **« changer »** sous « ⏱ Se garde… », à l'ajout ou dans sa fiche ; Congélo s'en souvient. La liste de vos choix (avec « Oublier ») est dans **Réglages → Durées de conservation**, où l'on change aussi la durée d'une catégorie. Pour un seul paquet encore bon, sa fiche permet **« Garder 1 mois de plus »**.

**On est plusieurs à utiliser l'appli en même temps ?**
Aucun problème : tout le monde voit la même liste. Les changements des autres s'affichent tout seuls, sans faire bouger la liste que vous êtes en train de lire. Chaque téléphone a son propre « Annuler ».

**Où sont mes données ?**
Uniquement sur le serveur de la maison, et dans vos sauvegardes (Nextcloud, copies sur l'ordinateur). Rien ne part sur Internet.
