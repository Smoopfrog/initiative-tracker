-- One group playing together: a DM, the players who joined, and any number of
-- encounters. Players used to join a single encounter, so every new fight would
-- have needed a new code.
CREATE TABLE campaigns (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (trim(name) <> ''),
  -- Null until the DM shares the campaign. Kept as it is, not hashed like a
  -- password, because the DM has to be able to see it again.
  join_code text UNIQUE,
  -- The only encounter players can see. The DM's others stay secret.
  live_encounter_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX campaigns_owner_id ON campaigns (owner_id);

-- Players who joined. The DM is the campaign's owner, so isn't listed here.
CREATE TABLE campaign_members (
  campaign_id uuid NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  -- Which of the DM's characters they play. Null until they pick one, and again
  -- if the DM deletes it.
  character_id uuid REFERENCES characters (id) ON DELETE SET NULL,
  PRIMARY KEY (campaign_id, user_id),
  -- Two players can't play the same character.
  CONSTRAINT one_player_per_character_in_campaign UNIQUE (campaign_id, character_id)
);

CREATE INDEX campaign_members_user_id ON campaign_members (user_id);
CREATE INDEX campaign_members_character_id ON campaign_members (character_id);

-- Every existing encounter gets a campaign of its own. Each had its own code and
-- players, so merging them could let someone into a fight they never joined.
-- The default runs once per row, which gives each one a different id.
ALTER TABLE encounters ADD COLUMN campaign_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE encounters ALTER COLUMN campaign_id DROP DEFAULT;

INSERT INTO campaigns (id, owner_id, name, join_code, live_encounter_id, created_at)
SELECT e.campaign_id, e.owner_id, u.username || '''s campaign', e.join_code, e.id, e.created_at
FROM encounters e
JOIN users u ON u.id = e.owner_id;

INSERT INTO campaign_members (campaign_id, user_id, joined_at, character_id)
SELECT e.campaign_id, m.user_id, m.joined_at, m.character_id
FROM encounter_members m
JOIN encounters e ON e.id = m.encounter_id;

ALTER TABLE encounters
  ADD FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE,
  -- Only so the constraint below has something to point at.
  ADD CONSTRAINT encounter_in_campaign UNIQUE (campaign_id, id);

-- The live encounter must be one of this campaign's own.
ALTER TABLE campaigns
  ADD CONSTRAINT live_encounter_in_campaign
  FOREIGN KEY (id, live_encounter_id) REFERENCES encounters (campaign_id, id)
  ON DELETE SET NULL (live_encounter_id);

-- The campaign has these now. Keeping a second copy could let them disagree.
DROP TABLE encounter_members;
ALTER TABLE encounters DROP COLUMN join_code, DROP COLUMN owner_id;
