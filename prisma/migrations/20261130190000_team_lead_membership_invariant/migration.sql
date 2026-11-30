-- An active team can have at most one open-ended chief membership.
-- Existing teams without a chief are preserved and can be repaired through the referentials UI.
CREATE UNIQUE INDEX appartenance_equipe_one_open_team_lead
  ON public.appartenance_equipe (id_equipe)
  WHERE fonction = 'CHEF_EQUIPE' AND date_fin IS NULL;
