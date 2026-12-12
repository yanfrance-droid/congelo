# API Congélo — v0.1

API REST JSON servie sur le même port que l'interface (`3002`), préfixe `/api`.

- Chaque appel qui modifie des données envoie l'en-tête `X-Device-Id` (identifiant aléatoire de l'appareil, gardé dans le navigateur). Il sert à l'annuler / rétablir **par appareil**.
- Erreurs : statut HTTP 4xx/5xx et corps `{ "error": "message lisible en français" }`.
- Dates : `AAAA-MM-JJ` ; horodatages : ISO local `AAAA-MM-JJTHH:MM:SS`.
- Toute modification renvoie `{ ok: true, journalId }` et est enregistrée dans `journal` (annulable).

## Santé

| Méthode | Route | Réponse |
|---|---|---|
| GET | `/api/health` | `{ ok, version, db: "ok" }` — 200 si la base répond |

## État de l'écran principal

| GET | `/api/state` |
|---|---|

Réponse :
```json
{
  "version": "0.1.0",
  "today": "2026-12-12",
  "categories": [{ "id": 1, "nom": "Légumes", "icone": "🥦", "duree_mois": 10 }],
  "stock": [{ "id": 3, "produit": "Steak haché", "categorie_id": 3, "quantite": 2,
              "congele_le": "2026-07-01", "prolongation_mois": 0, "verifie_le": null,
              "date_limite": "2027-01-01", "jours_restants": 20, "statut": "bientot" }],
  "tuiles": { "depasse": 0, "bientot": 1, "ok": 5 },
  "habituels": { "1": ["Haricots verts", "Petits pois"] },
  "reglages": { "seuil_alerte_jours": 30, "inventaire_rappel_mois": 3 },
  "undo": { "canUndo": true, "canRedo": false, "undoLabel": "Ajout Steak haché" },
  "sauvegarde": { "alerte": false, "derniere": "2026-12-12T03:00:00", "message": null },
  "inventaire": { "enCours": null, "dernier": "2026-10-01T10:00:00", "rappel": false }
}
```

## Congélateur

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| POST | `/api/items` | `{ produit, categorie_id, quantite=1, congele_le=aujourd'hui, poids_g=null }` | Ajoute ; si même produit, catégorie, date et poids existent déjà, augmente la quantité. `poids_g` : grammes d'un paquet, 1 à 20000, facultatif (400 sinon) |
| PATCH | `/api/items/:id` | `{ produit?, quantite?, congele_le?, categorie_id?, poids_g? }` | Modifie (`poids_g: null` efface le poids) |
| POST | `/api/items/:id/sortie` | `{ quantite=1 \| "tout", motif="consommé" }` | Sort et archive (`motif` : `consommé`, `jeté`) |
| POST | `/api/items/:id/prolonger` | `{ mois=1 }` | Repousse la date limite |
| POST | `/api/sorties` | `{ ids: [..], motif }` | « Tout traiter » : sort toute la quantité de chaque produit |

## Archives (historique des sorties)

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/archives?categorie_id=&depuis=&jusqu=&limit=200` | Sorties, plus récentes en premier (statut `sorti` uniquement) |
| POST | `/api/archives/:id/restaurer` | Remet au congélateur avec la date d'origine ; l'archive passe en `restauré` |
| POST | `/api/archives/:id/supprimer` | Retire la sortie de l'historique (erreur de saisie) sans remettre le produit ; l'archive passe en `supprimé` ; annulable. 400 si déjà retirée |

## Annuler / Rétablir

| Méthode | Route | Effet |
|---|---|---|
| POST | `/api/undo` | Annule la dernière action de l'appareil |
| POST | `/api/redo` | Rétablit la dernière action annulée de l'appareil |

409 si le produit a été modifié depuis par un autre appareil, ou si la sortie à annuler a été restaurée depuis l'historique ailleurs. Après annuler / rétablir, la sauvegarde automatique est reprogrammée.

## Inventaire

| Méthode | Route | Corps | Effet |
|---|---|---|---|
| POST | `/api/inventaire/demarrer` | — | Démarre (ou reprend) un inventaire |
| POST | `/api/inventaire/verifier` | `{ item_id, action: "present" \| "absent" \| "quantite", quantite? }` | Vérifie un produit |
| POST | `/api/inventaire/categorie-ok` | `{ categorie_id }` | « Tout est bon » pour la catégorie |
| POST | `/api/inventaire/terminer` | — | Clôture et renvoie le résumé |

## Réglages

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/reglages` | Réglages, durées par catégorie, réglages de sauvegarde (mot de passe jamais renvoyé : `nextcloud_mdp_enregistre: true/false`) |
| PUT | `/api/reglages` | `{ seuil_alerte_jours?, durees?: {categorie_id: mois}, sauvegarde?: {...} }` → `{ ok, journalId, prochaine, mdp_efface? }`. `mdp_efface: true` : l'adresse ou l'utilisateur Nextcloud a changé sans nouveau mot de passe, celui enregistré a été effacé. |

## Sauvegardes

| Méthode | Route | Effet |
|---|---|---|
| GET | `/api/sauvegardes` | Liste locale + Nextcloud, 20 dernières lignes du journal, `base: { taille_octets, archives, entretien_le }` |
| POST | `/api/sauvegardes/maintenant` | Sauvegarde immédiate, suivie de l'entretien de la base s'il est dû (au plus une fois par semaine) |
| POST | `/api/sauvegardes/tester-nextcloud` | Teste l'accès WebDAV avec les réglages enregistrés |
| POST | `/api/raz` | `{ confirmation: "RAZ" }` — sauvegarde locale puis vide congélateur, historique, inventaires et pile annuler ; garde réglages et catégories. 400 sans confirmation ; 500 et rien d'effacé si la sauvegarde échoue. Renvoie `{ produits, archives, sauvegarde, message }` |
| POST | `/api/sauvegardes/restaurer` | `{ source: "local" \| "nextcloud", fichier }` — sauvegarde l'état actuel puis restaure ; 500 et aucun changement si cette sauvegarde préalable échoue |

## Exports (PC)

| GET | `/api/export/stock.csv` · `/api/export/archives.csv` |
|---|---|

CSV séparateur `;`, UTF-8 avec BOM.
