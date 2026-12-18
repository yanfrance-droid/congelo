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

- 🔴 **À manger vite** : la date conseillée est dépassée ou tout proche ;
- 🟠 **Bientôt** : à manger dans le mois ;
- 🟢 **Tranquille** : rien ne presse.

En dessous, le stock est **trié par urgence**. Chaque ligne indique le produit, le nombre de portions et le délai en clair (« encore 12 jours », « 5 jours de retard »).

**Toutes les commandes sont en bas**, à portée de pouce :
- les filtres (congélateur, catégorie) ;
- **↶** pour annuler ;
- **📋 Vérifier** pour l'inventaire ;
- la barre du bas : **Stock**, **Courses**, **+**, **Historique**, **Réglages**.

La date limite n'est **jamais à saisir** : Congélo la calcule à partir de la date de congélation et de la durée conseillée pour le produit (steak haché 3 mois, poulet 9 mois, pain 1 mois…).

<br clear="right">

---

## 3. Ajouter un produit

<img src="captures/mobile-03-ajout.png" width="260" align="right" alt="Ajouter un produit">

**3 touches** pour un produit habituel :

1. Toucher le gros **+** au milieu de la barre du bas.
2. Toucher la **catégorie**, puis le **produit** : il passe en bleu. Rien n'est encore ajouté, on peut changer d'avis.
3. Toucher le gros bouton **« Ajouter Poulet (1 portion) »**.

C'est fait ✅. La date du jour est mise toute seule.

**Facultatif, si besoin :**
- **Poids d'un paquet** : 500 g, 1 kg… Utile pour sortir une partie d'un paquet plus tard.
- **Portions** : − / + pour en ajouter plusieurs d'un coup.
- **Date** : « changer » pour ranger un produit congelé un autre jour.
- **Congélateur** : Cuisine, Garage… Le dernier utilisé est déjà choisi.
- **Autre produit** : un produit qui n'est pas dans la liste. Il sera proposé les fois suivantes.

Après « Ajouter », le produit reste choisi : un deuxième paquet, c'est une touche de plus.

<br clear="right">

<img src="captures/mobile-14-duree.png" width="260" align="right" alt="Choisir combien de temps le produit se garde">

**Combien de temps il se garde ?**
Juste au-dessus du bouton, Congélo indique combien de temps le produit se garde (« ⏱ Se garde 9 mois au congélateur »). Vous n'avez rien à faire.

Vous préférez une autre durée ? Touchez **« changer »** et choisissez (1 mois à 1 an). Congélo **s'en souvient pour ce produit** : pour les paquets déjà rangés et pour les prochains. Il affiche alors « votre choix ». **« Conseil »** revient à la durée conseillée.

<br clear="right">

---

## 4. Sortir un produit

<img src="captures/mobile-04-sortie-annuler.png" width="260" align="right" alt="Sortir avec Annuler">

**Un seul geste :** balayer la ligne du produit, ou toucher **« Sortir 1 »**.

Il n'y a pas de question « Êtes-vous sûr ? ». À la place, un message apparaît en bas avec **« Annuler »** : une touche et tout revient comme avant.

- Le bouton **↶** annule aussi la dernière action, et **↷** la rétablit. Il écrit **ce qu'il va annuler** (« ↶ Sorti Bolognaise ») : on sait sur quoi on appuie.
- ↶ ne remonte que **10 minutes** en arrière, pour ne jamais défaire par erreur une action d'il y a longtemps. Une double touche ne défait qu'une action. Pour une erreur plus ancienne : **Historique → Remettre**, ou la fiche du produit.
- Quand on sort **le dernier paquet** d'un produit, Congélo propose **« 🛒 Courses »** pour l'ajouter à la liste de courses. Avec **« Tout sorti »**, tous les produits finis sont proposés d'un coup.
- **Tout traiter** (dans la section « À manger vite ») sort d'un coup tout ce qui est dépassé.

Tout ce qui sort est gardé dans l'**Historique** : rien n'est jamais perdu.

<br clear="right">

---

## 5. La fiche d'un produit

<img src="captures/mobile-02-fiche.png" width="260" align="right" alt="Fiche produit">

Toucher le nom d'un produit ouvre sa fiche, avec la date de congélation, la date limite, le congélateur et la durée conseillée (avec sa source).

Ce qu'on peut y faire :
- **Sortir 1 portion** ou **Tout sortir** ;
- **Sortir une partie du paquet…** : par exemple 200 g d'un sachet de 500 g. Il reste 300 g, avec la même date ;
- **Garder 1 mois de plus** : le produit est encore bon, on repousse sa date ;
- **Déplacer vers** un autre congélateur ;
- **Tout jeter** : il sera compté comme « jeté » dans le bilan ;
- **Corriger une erreur** : nom, catégorie, date, nombre de portions, poids ;
- **changer** la durée de conservation (sous « ⏱ Se garde… ») : elle vaut pour tous les paquets de ce produit.

<br clear="right">

---

## 6. La liste de courses

<img src="captures/mobile-05-courses.png" width="260" align="right" alt="Liste de courses">

Onglet **Courses** dans la barre du bas. La pastille rouge indique le nombre d'articles à acheter.

**Remplir la liste**
- Toucher le **+** : la même grille que pour le congélateur s'ouvre, plus trois rubriques : **🛒 Autres** (lait, œufs, épicerie, entretien), **🐾 Animaux** (croquettes, pâtée, litière…) et **🥤 Boissons** (eau, jus, café, bière, vin…). **Une touche ajoute l'article** ; retoucher en ajoute un de plus.
- Congélo fait aussi des **suggestions** d'après ce que le foyer mange souvent (« Lasagnes · presque fini »). Une touche les ajoute.

<br clear="right">

<img src="captures/mobile-13-courses-ajout.png" width="260" align="right" alt="Ajouter aux courses : rubrique Boissons">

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

Congélo propose les surgelés du caddie, **sans rien cocher d'avance**. On **touche ceux qu'on range** au congélateur, on choisit lequel, puis **« Terminer et ranger »**. Ils entrent au congélateur avec la date du jour, sans rien saisir.

Les autres articles (lait, pain…) sont simplement notés comme achetés.

<br clear="right">

---

## 7. Historique et bilan

<img src="captures/mobile-08-bilan.png" width="260" align="right" alt="Bilan">

L'onglet **Historique** a deux parties, en bas de l'écran.

**🕘 Sorties** : tout ce qui est sorti du congélateur, jour par jour. Pour une erreur :
- **Remettre** : le produit revient au congélateur avec sa date d'origine ;
- **Supprimer** : la sortie était une erreur de saisie, elle disparaît de l'historique.

Les 300 dernières sorties s'affichent d'abord ; **« Voir les sorties plus anciennes »**, tout en bas, montre les suivantes.

**📊 Bilan**, sur 3, 6 ou 12 mois :
- **ce mois-ci** : portions mangées, portions jetées, part du **gaspillage** ;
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
   - **−1 / +1** : il y a une portion de moins ou de plus ;
   - **✗ Absent** : il n'y est plus. Il passe dans l'historique comme « absent » ;
   - **＋ Pas dans la liste** : un produit oublié, à ajouter.
3. **« ✔ Tout bon »** valide une catégorie entière d'un coup.

On peut s'arrêter en cours de route et reprendre plus tard. À la fin, un résumé indique ce qui a changé.

<br clear="right">

---

## 9. Réglages et sauvegardes

<img src="captures/mobile-10-sauvegardes.png" width="260" align="right" alt="Réglages, sauvegardes">

**Réglages → Général**
- **Conservation** : la durée de chaque catégorie, et la liste des durées par produit avec leurs sources ;
- **Mes congélateurs** : en ajouter, en renommer, en retirer ;
- **Apparence** : Auto (comme le téléphone), Clair ou Sombre.

**Réglages → Sauvegardes**
- Deux **voyants** : 🟢 tout va bien, 🔴 problème (avec l'explication en clair).
- Sauvegarde **automatique** chaque nuit sur le serveur, et sur **Nextcloud** si elle est configurée. Une aide pas à pas explique comment faire (il faut un *mot de passe d'application* Nextcloud).
- **Copie sur cet appareil** : télécharger une copie complète sur l'ordinateur, et la réimporter plus tard.
- **Restaurer** : revenir à n'importe quelle sauvegarde. L'état actuel est d'abord sauvegardé, par sécurité.
- **Journal** : la liste de toutes les sauvegardes, copies et restaurations.
- **Remettre l'appli à zéro** : vide le congélateur, l'historique (donc le bilan) et la liste de courses. Les réglages sont gardés. Une confirmation est demandée et une sauvegarde est faite juste avant : on peut revenir en arrière.

<br clear="right">

---

## 10. Sur le PC

<img src="captures/pc-01-stock.png" alt="Congélo sur PC">

Même adresse, toutes les fonctions, avec une mise en page large :
- **Stock** : un tableau avec recherche, tri par colonne et **modification directe** dans les cellules ;
- **Courses** : ajout au clavier (Entrée) avec le menu **Rubrique** (Autres, Animaux, Boissons), quantités modifiables, « Garder », **impression** de la liste ;
- **Historique** : filtres par date, catégorie et motif, et **export CSV** pour Excel ;
- **Vérifier** : feuille d'inventaire imprimable ;
- **Ctrl+Z** pour annuler, **Ctrl+Y** pour rétablir (10 minutes, comme sur le téléphone).

---

## 11. Questions fréquentes

**J'ai sorti le mauvais produit !**
Touchez « Annuler » dans le message en bas, ou le bouton ↶ (pendant 10 minutes). Si c'était il y a plus longtemps : **Historique → Sorties → Remettre**.

**« Le serveur ne répond pas » s'affiche.**
Le téléphone n'arrive pas à joindre le serveur. Vérifiez le Wi-Fi de la maison, ou Tailscale si vous êtes dehors. Ce qui était en cours de saisie n'est pas perdu.

**Un voyant de sauvegarde est rouge.**
Ouvrez **Réglages → Sauvegardes** : le message dit ce qui ne va pas (mot de passe Nextcloud refusé, serveur injoignable, espace plein…).

**La durée conseillée ne me convient pas.**
Pour un produit : **« changer »** sous « ⏱ Se garde… », à l'ajout ou dans sa fiche ; Congélo s'en souvient. La liste de vos choix (avec « Oublier ») est dans **Réglages → Conservation**, où l'on change aussi la durée d'une catégorie. Pour un seul paquet encore bon, sa fiche permet **« Garder 1 mois de plus »**.

**On est plusieurs à utiliser l'appli en même temps ?**
Aucun problème : tout le monde voit la même liste. Chaque téléphone a son propre « Annuler ».

**Où sont mes données ?**
Uniquement sur le serveur de la maison, et dans vos sauvegardes (Nextcloud, copies sur l'ordinateur). Rien ne part sur Internet.
