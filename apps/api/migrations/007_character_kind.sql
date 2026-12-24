-- The DM's library holds NPCs as well as the party. Everyone saved before this
-- was a player character.
ALTER TABLE characters
  ADD COLUMN kind text NOT NULL DEFAULT 'pc' CHECK (kind IN ('pc', 'npc'));
