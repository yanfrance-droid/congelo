-- Congélo — un paquet entamé compte une seule fois (D-042)
-- partie : 1 = une partie d'un paquet (200 g pris dans un sachet de 500 g). Elle reste dans l'historique, avec son poids,
--   mais ne compte pas dans le Bilan : le paquet y compte pour 1, quand sa dernière partie sort.
-- NULL pour toutes les autres sorties. Les parties sorties avant cette mise à jour ne sont pas distinguables : elles restent comptées.

ALTER TABLE archives ADD COLUMN partie INTEGER CHECK (partie IS NULL OR partie = 1);
