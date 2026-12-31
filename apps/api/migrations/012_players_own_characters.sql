-- A player character without a campaign belongs to a player, who can bring it to
-- any number of campaigns through campaign_members. One with a campaign is still
-- part of that DM's party. NPCs never have one.
ALTER TABLE characters
  DROP CONSTRAINT only_party_in_campaign,
  ADD CONSTRAINT npcs_have_no_campaign CHECK (kind = 'pc' OR campaign_id IS NULL);
