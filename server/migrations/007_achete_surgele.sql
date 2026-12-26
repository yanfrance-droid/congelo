-- Congélo — « Acheté surgelé » : durée propre à un paquet (D-040)
-- surgele_mois : NULL = congelé maison (tous les produits existants) ; sinon, nombre de mois choisi d'après la date du paquet.
-- On garde une durée, jamais une date limite : elle reste calculée (règle d'or n° 6).
-- Dans archives aussi : « Remettre » et « Il est ici » rendent le paquet tel qu'il était.

ALTER TABLE congelateur ADD COLUMN surgele_mois INTEGER CHECK (surgele_mois IS NULL OR surgele_mois BETWEEN 1 AND 24);
ALTER TABLE archives ADD COLUMN surgele_mois INTEGER;

DROP VIEW vue_congelateur;
CREATE VIEW vue_congelateur AS
SELECT f.nom AS congelateur, c.icone || ' ' || c.nom AS categorie, g.produit, g.poids_g, g.quantite, g.congele_le,
       date(g.congele_le, '+' || (COALESCE(g.surgele_mois, c.duree_mois) + g.prolongation_mois) || ' months') AS a_consommer_avant,
       CAST(julianday(date(g.congele_le, '+' || (COALESCE(g.surgele_mois, c.duree_mois) + g.prolongation_mois) || ' months')) - julianday('now','localtime') AS INTEGER) AS jours_restants,
       CASE WHEN g.prolongation_mois > 0 THEN 'prolongé de ' || g.prolongation_mois || ' mois' ELSE '' END AS prolongation,
       CASE WHEN g.surgele_mois IS NOT NULL THEN 'acheté surgelé' ELSE '' END AS origine
FROM congelateur g JOIN categories c ON c.id = g.categorie_id
LEFT JOIN congelateurs f ON f.id = g.congelateur_id
ORDER BY f.ordre, c.nom, a_consommer_avant;
