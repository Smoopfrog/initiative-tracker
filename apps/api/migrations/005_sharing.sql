-- Players who joined an encounter. The DM is its owner, so isn't listed here.
CREATE TABLE encounter_members (
  encounter_id uuid NOT NULL REFERENCES encounters (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (encounter_id, user_id)
);

-- The primary key can't find a user's encounters, because it starts with the encounter.
CREATE INDEX encounter_members_user_id ON encounter_members (user_id);

-- Null until the DM shares the encounter. Kept as it is, not hashed like a
-- password, because the DM has to be able to see it again.
ALTER TABLE encounters ADD COLUMN join_code text UNIQUE;
