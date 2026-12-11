-- Congélo — schéma initial (v0.1.0)

CREATE TABLE categories (
  id          INTEGER PRIMARY KEY,
  nom         TEXT NOT NULL UNIQUE,
  icone       TEXT NOT NULL,
  duree_mois  INTEGER NOT NULL
);

CREATE TABLE congelateur (
  id                INTEGER PRIMARY KEY,
  produit           TEXT NOT NULL,
  categorie_id      INTEGER NOT NULL REFERENCES categories(id),
  quantite          INTEGER NOT NULL CHECK (quantite > 0),
  congele_le        TEXT NOT NULL,
  prolongation_mois INTEGER NOT NULL DEFAULT 0,
  verifie_le        TEXT,
  ajoute_le         TEXT NOT NULL
);

CREATE TABLE archives (
  id            INTEGER PRIMARY KEY,
  produit       TEXT NOT NULL,
  categorie_id  INTEGER NOT NULL REFERENCES categories(id),
  quantite      INTEGER NOT NULL,
  congele_le    TEXT NOT NULL,
  sorti_le      TEXT NOT NULL,
  motif         TEXT NOT NULL DEFAULT 'consommé',
  statut        TEXT NOT NULL DEFAULT 'sorti'
);

CREATE TABLE journal (
  id        INTEGER PRIMARY KEY,
  le        TEXT NOT NULL,
  appareil  TEXT NOT NULL,
  action    TEXT NOT NULL,
  libelle   TEXT,
  avant     TEXT,
  apres     TEXT,
  annule    INTEGER NOT NULL DEFAULT 0   -- 0 actif, 1 annulé (rétablissable), 2 abandonné
);

CREATE TABLE reglages (
  cle     TEXT PRIMARY KEY,
  valeur  TEXT NOT NULL
);

CREATE TABLE inventaires (
  id        INTEGER PRIMARY KEY,
  debut     TEXT NOT NULL,
  fin       TEXT,
  verifies  INTEGER NOT NULL DEFAULT 0,
  corriges  INTEGER NOT NULL DEFAULT 0,
  absents   INTEGER NOT NULL DEFAULT 0,
  ajoutes   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE journal_sauvegardes (
  id            INTEGER PRIMARY KEY,
  le            TEXT NOT NULL,
  declenchement TEXT NOT NULL,
  destination   TEXT NOT NULL,
  fichier       TEXT,
  taille_octets INTEGER,
  resultat      TEXT NOT NULL,
  message       TEXT
);

CREATE INDEX idx_congelateur_categorie ON congelateur(categorie_id);
CREATE INDEX idx_archives_sorti_le ON archives(sorti_le);
CREATE INDEX idx_journal_appareil ON journal(appareil, annule);

INSERT INTO categories (id, nom, icone, duree_mois) VALUES
  (1, 'Légumes', '🥦', 10),
  (2, 'Plats préparés', '🍲', 3),
  (3, 'Viandes', '🥩', 6),
  (4, 'Poisson', '🐟', 4);

INSERT INTO reglages (cle, valeur) VALUES
  ('seuil_alerte_jours', '30'),
  ('inventaire_rappel_mois', '3'),
  ('sauvegarde_auto', '1'),
  ('sauvegarde_frequence', 'jour'),
  ('sauvegarde_jour', '1'),
  ('sauvegarde_heure', '03:00'),
  ('local_actif', '1'),
  ('local_conservation', '14'),
  ('nextcloud_actif', '0'),
  ('nextcloud_url', 'http://192.168.0.59:8080'),
  ('nextcloud_utilisateur', ''),
  ('nextcloud_mdp_chiffre', ''),
  ('nextcloud_dossier', 'Congelo/Sauvegardes'),
  ('nextcloud_conservation', '30');

CREATE VIEW vue_congelateur AS
SELECT c.icone || ' ' || c.nom AS categorie, g.produit, g.quantite, g.congele_le,
       date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months') AS a_consommer_avant,
       CAST(julianday(date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months')) - julianday('now','localtime') AS INTEGER) AS jours_restants,
       CASE WHEN g.prolongation_mois > 0 THEN 'prolongé de ' || g.prolongation_mois || ' mois' ELSE '' END AS prolongation
FROM congelateur g JOIN categories c ON c.id = g.categorie_id
ORDER BY c.nom, a_consommer_avant;

CREATE VIEW vue_archives AS
SELECT a.sorti_le, c.icone || ' ' || c.nom AS categorie, a.produit, a.quantite, a.motif,
       a.congele_le,
       CAST(julianday(a.sorti_le) - julianday(a.congele_le) AS INTEGER) AS jours_au_congelateur
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
ORDER BY a.sorti_le DESC;

CREATE VIEW kpi_sorties_par_mois AS
SELECT strftime('%Y-%m', a.sorti_le) AS mois, c.nom AS categorie,
       SUM(CASE WHEN a.motif = 'consommé' THEN a.quantite ELSE 0 END) AS consommes,
       SUM(CASE WHEN a.motif = 'jeté' THEN a.quantite ELSE 0 END) AS jetes
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
GROUP BY mois, categorie
ORDER BY mois DESC, categorie;
