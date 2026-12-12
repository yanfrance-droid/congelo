-- Congélo — poids facultatif par paquet (D-023)
-- NULL = poids non renseigné (tous les produits existants). Un paquet = une portion.

ALTER TABLE congelateur ADD COLUMN poids_g INTEGER CHECK (poids_g IS NULL OR poids_g BETWEEN 1 AND 20000);
ALTER TABLE archives ADD COLUMN poids_g INTEGER;

DROP VIEW vue_congelateur;
CREATE VIEW vue_congelateur AS
SELECT c.icone || ' ' || c.nom AS categorie, g.produit, g.poids_g, g.quantite, g.congele_le,
       date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months') AS a_consommer_avant,
       CAST(julianday(date(g.congele_le, '+' || (c.duree_mois + g.prolongation_mois) || ' months')) - julianday('now','localtime') AS INTEGER) AS jours_restants,
       CASE WHEN g.prolongation_mois > 0 THEN 'prolongé de ' || g.prolongation_mois || ' mois' ELSE '' END AS prolongation
FROM congelateur g JOIN categories c ON c.id = g.categorie_id
ORDER BY c.nom, a_consommer_avant;

DROP VIEW vue_archives;
CREATE VIEW vue_archives AS
SELECT a.sorti_le, c.icone || ' ' || c.nom AS categorie, a.produit, a.poids_g, a.quantite, a.motif,
       a.congele_le,
       CAST(julianday(a.sorti_le) - julianday(a.congele_le) AS INTEGER) AS jours_au_congelateur
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
ORDER BY a.sorti_le DESC;

DROP VIEW kpi_sorties_par_mois;
CREATE VIEW kpi_sorties_par_mois AS
SELECT strftime('%Y-%m', a.sorti_le) AS mois, c.nom AS categorie,
       SUM(CASE WHEN a.motif = 'consommé' THEN a.quantite ELSE 0 END) AS consommes,
       SUM(CASE WHEN a.motif = 'jeté' THEN a.quantite ELSE 0 END) AS jetes,
       SUM(CASE WHEN a.motif = 'consommé' THEN a.quantite * a.poids_g ELSE 0 END) AS consommes_g,
       SUM(CASE WHEN a.motif = 'jeté' THEN a.quantite * a.poids_g ELSE 0 END) AS jetes_g
FROM archives a JOIN categories c ON c.id = a.categorie_id
WHERE a.statut = 'sorti'
GROUP BY mois, categorie
ORDER BY mois DESC, categorie;
