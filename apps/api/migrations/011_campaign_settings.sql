-- What the DM chose for a campaign. The defaults are how the app worked before
-- there were settings, so nothing changes for existing campaigns.
ALTER TABLE campaigns
  ADD COLUMN monster_health_bars boolean NOT NULL DEFAULT false,
  ADD COLUMN monster_conditions boolean NOT NULL DEFAULT true,
  ADD COLUMN party_hp boolean NOT NULL DEFAULT true,
  ADD COLUMN players_edit_stats boolean NOT NULL DEFAULT true,
  ADD COLUMN skip_downed_monsters boolean NOT NULL DEFAULT true;
