-- Congélo — plusieurs congélateurs (D-026)
-- Chaque produit et chaque sortie archivée sait dans quel congélateur il est (ou était) rangé.
-- Les produits existants vont dans « Cuisine » (à déplacer depuis la fiche produit si besoin).
-- Un congélateur retiré est masqué (masque = 1), jamais effacé : l'historique garde son nom.
-- Pas de REFERENCES sur les colonnes ajoutées (interdit par SQLite avec une valeur par défaut
-- quand les clés étrangères sont actives) : le serveur vérifie que le congélateur existe.

CREATE TABLE congelateurs (
  id     INTEGER PRIMARY KEY,
  nom    TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ordre  INTEGER NOT NULL DEFAULT 0,
  masque INTEGER NOT NULL DEFAULT 0 CHECK (masque IN (0, 1))
);

INSERT INTO congelateurs (id, nom, ordre) VALUES
  (1, 'Cuisine', 1),
  (2, 'Garage', 2),
  (3, 'Cellier', 3);

ALTER TABLE congelateur ADD COLUMN congelateur_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE archives ADD COLUMN congelateur_id INTEGER;
UPDATE archives SET congelateur_id = 1;

CREATE INDEX idx_congelateur_lieu ON congelateur(congelateur_id);

DROP VIEW vue_congelateur;
CREATE VIEW vue_congelateur AS
SELECT f.nom AS congelateur, c.icone || ' ' || c.nom AS categorie, g.produit, g.poids_g, g.quantite, g.congele_le,
       date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months') AS a_consommer_avant,
       CAST(julianday(date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months')) - julianday('now','localtime') AS INTEGER) AS jours_restants,
       CASE WHEN g.prolongation_mois > 0 THEN 'prolongé de ' || g.prolongation_mois || ' mois' ELSE '' END AS prolongation
FROM congelateur g JOIN categories c ON c.id = g.categorie_id
LEFT JOIN congelateurs f ON f.id = g.congelateur_id
ORDER BY f.ordre, c.nom, a_consommer_avant;

DROP VIEW vue_archives;
CREATE VIEW vue_archives AS
SELECT a.sorti_le, f.nom AS congelateur, c.icone || ' ' || c.nom AS categorie, a.produit, a.poids_g, a.quantite, a.motif,
       a.congele_le,
       CAST(julianday(a.sorti_le) - julianday(a.congele_le) AS INTEGER) AS jours_au_congelateur
FROM archives a JOIN categories c ON c.id = a.categorie_id
LEFT JOIN congelateurs f ON f.id = a.congelateur_id
WHERE a.statut = 'sorti'
ORDER BY a.sorti_le DESC;
