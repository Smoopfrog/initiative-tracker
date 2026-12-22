-- Every character and encounter belongs to one account. Nothing used these
-- tables before accounts existed, so there are no rows to find an owner for.
ALTER TABLE characters
  ADD COLUMN owner_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE encounters
  ADD COLUMN owner_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE;

CREATE INDEX characters_owner_id ON characters (owner_id);
CREATE INDEX encounters_owner_id ON encounters (owner_id);
