-- Congélo — liste de courses (D-032)
-- Une ligne par article. Rien n'est effacé : un article acheté passe en « achete », un article
-- retiré en « retire » ; ces lignes servent aux suggestions et aux futures statistiques.
-- categorie_id NULL = article hors congélateur (lait, pain…) : il ne sera pas proposé au rangement.

CREATE TABLE courses (
  id           INTEGER PRIMARY KEY,
  produit      TEXT NOT NULL,
  categorie_id INTEGER,
  quantite     INTEGER NOT NULL DEFAULT 1 CHECK (quantite BETWEEN 1 AND 99),
  etat         TEXT NOT NULL DEFAULT 'a_acheter' CHECK (etat IN ('a_acheter', 'caddie', 'achete', 'retire')),
  origine      TEXT NOT NULL DEFAULT 'manuel' CHECK (origine IN ('manuel', 'dernier', 'suggestion')),
  ajoute_le    TEXT NOT NULL,
  coche_le     TEXT,
  termine_le   TEXT,
  range_au_congelateur INTEGER NOT NULL DEFAULT 0 CHECK (range_au_congelateur IN (0, 1))
);

CREATE INDEX idx_courses_etat ON courses(etat);
