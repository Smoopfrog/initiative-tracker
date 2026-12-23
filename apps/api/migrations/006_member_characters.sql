-- Which of the DM's characters each player plays. Null until they pick one, and
-- again if the DM deletes it.
ALTER TABLE encounter_members
  ADD COLUMN character_id uuid REFERENCES characters (id) ON DELETE SET NULL,
  -- Two players can't play the same character.
  ADD CONSTRAINT one_player_per_character UNIQUE (encounter_id, character_id);

-- Deleting a character has to find who plays it.
CREATE INDEX encounter_members_character_id ON encounter_members (character_id);
