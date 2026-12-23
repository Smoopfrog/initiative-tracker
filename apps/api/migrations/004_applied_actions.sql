-- Which changes have been made, so one that's sent again after a lost answer
-- isn't made twice.
CREATE TABLE applied_actions (
  encounter_id uuid NOT NULL REFERENCES encounters (id) ON DELETE CASCADE,
  -- Made by the client, and the same on every retry.
  id uuid NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (encounter_id, id)
);
