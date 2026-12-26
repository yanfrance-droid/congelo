-- Congélo — des rubriques précises, plus de fourre-tout (D-044)
-- Congélateur : « Divers » est remplacé par « Pains et pâtes » et « Beurre et fromage » (même durée que « Divers », réglage du
--   foyer compris). Le numéro 6 devient « À classer » : seulement les produits que l'appli n'a pas reconnus, rien n'est perdu.
-- Courses : `rayon` = rubrique du magasin, renseignée pour TOUS les articles (12 rubriques + « a_classer »).
--   `categorie_id` = catégorie du congélateur si l'article se congèle, sinon NULL. Les rubriques valides sont dans web/rayons.js,
--   vérifiées par l'API : la table est refaite sans la liste figée de la migration 006.
-- Les produits et articles existants sont reclassés d'après leur nom juste après ce fichier, dans la même transaction
--   (server/src/classement.js) ; rayon NULL = à reclasser.

INSERT INTO categories (id, nom, icone, duree_mois)
  SELECT 7, 'Pains et pâtes', '🥖', duree_mois FROM categories WHERE id = 6
  UNION ALL SELECT 8, 'Beurre et fromage', '🧀', duree_mois FROM categories WHERE id = 6;
UPDATE categories SET nom = 'À classer', icone = '❓' WHERE id = 6;

CREATE TABLE courses_009 (
  id           INTEGER PRIMARY KEY,
  produit      TEXT NOT NULL,
  rayon        TEXT,
  categorie_id INTEGER,
  quantite     INTEGER NOT NULL DEFAULT 1 CHECK (quantite BETWEEN 1 AND 99),
  etat         TEXT NOT NULL DEFAULT 'a_acheter' CHECK (etat IN ('a_acheter', 'caddie', 'achete', 'retire')),
  origine      TEXT NOT NULL DEFAULT 'manuel' CHECK (origine IN ('manuel', 'dernier', 'suggestion')),
  ajoute_le    TEXT NOT NULL,
  coche_le     TEXT,
  termine_le   TEXT,
  range_au_congelateur INTEGER NOT NULL DEFAULT 0 CHECK (range_au_congelateur IN (0, 1)),
  garder       INTEGER NOT NULL DEFAULT 0 CHECK (garder IN (0, 1))
);
INSERT INTO courses_009 (id, produit, rayon, categorie_id, quantite, etat, origine, ajoute_le, coche_le, termine_le, range_au_congelateur, garder)
  SELECT id, produit, CASE WHEN rayon = 'autres' THEN NULL ELSE rayon END, categorie_id, quantite, etat, origine, ajoute_le, coche_le, termine_le, range_au_congelateur, garder FROM courses;
DROP TABLE courses;
ALTER TABLE courses_009 RENAME TO courses;
CREATE INDEX idx_courses_etat ON courses(etat);
