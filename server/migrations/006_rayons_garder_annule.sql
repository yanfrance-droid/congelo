-- Congélo — rubriques des courses, « Garder » malgré le stock, annulation limitée dans le temps (D-035, D-036, D-037)
-- courses.rayon : rubrique d'un article hors congélateur (« autres », « animaux », « boissons ») ;
--   NULL pour un article du congélateur (il a une categorie_id). Les articles hors congélateur déjà saisis vont dans « autres ».
-- courses.garder : 1 = « acheter quand même », l'avertissement « déjà au congélateur » ne s'affiche plus pour cet article.
-- journal.annule_le : heure de l'annulation ; « Rétablir » n'est proposé que peu de temps après.

ALTER TABLE courses ADD COLUMN rayon TEXT CHECK (rayon IS NULL OR rayon IN ('autres', 'animaux', 'boissons'));
ALTER TABLE courses ADD COLUMN garder INTEGER NOT NULL DEFAULT 0 CHECK (garder IN (0, 1));
UPDATE courses SET rayon = 'autres' WHERE categorie_id IS NULL;

ALTER TABLE journal ADD COLUMN annule_le TEXT;
