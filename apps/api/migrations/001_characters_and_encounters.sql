-- The party roster: saved player characters.
CREATE TABLE characters (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (trim(name) <> ''),
  ac integer NOT NULL CHECK (ac >= 0),
  max_hp integer NOT NULL CHECK (max_hp >= 1),
  initiative_bonus integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE encounters (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (trim(name) <> ''),
  -- 0 until combat starts, then 1, 2, 3…
  round integer NOT NULL DEFAULT 0 CHECK (round >= 0),
  active_combatant_id text,
  -- Goes up by one with every change, so a client can tell if it's out of date.
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- It's somebody's turn exactly when combat is running.
  CONSTRAINT active_only_in_combat CHECK ((round > 0) = (active_combatant_id IS NOT NULL))
);

-- A creature in one encounter. Its stats are a copy, so editing a character
-- later doesn't rewrite a fight that's already going.
CREATE TABLE combatants (
  encounter_id uuid NOT NULL REFERENCES encounters (id) ON DELETE CASCADE,
  -- Made by the client, and only unique within its encounter.
  id text NOT NULL,
  character_id uuid REFERENCES characters (id) ON DELETE SET NULL,
  name text NOT NULL CHECK (trim(name) <> ''),
  kind text NOT NULL CHECK (kind IN ('pc', 'npc')),
  initiative integer NOT NULL,
  initiative_bonus integer NOT NULL,
  ac integer NOT NULL CHECK (ac >= 0),
  hp integer NOT NULL,
  max_hp integer NOT NULL CHECK (max_hp >= 1),
  temp_hp integer NOT NULL CHECK (temp_hp >= 0),
  PRIMARY KEY (encounter_id, id),
  CONSTRAINT hp_in_range CHECK (hp BETWEEN 0 AND max_hp)
);

-- Postgres doesn't index foreign keys by itself. Without this, deleting a
-- character would scan every combatant to clear character_id.
CREATE INDEX combatants_character_id ON combatants (character_id);

-- The active combatant must be in this encounter. Checked at commit, because
-- encounters and combatants point at each other and one has to be written first.
ALTER TABLE encounters
  ADD CONSTRAINT active_combatant_exists
  FOREIGN KEY (id, active_combatant_id) REFERENCES combatants (encounter_id, id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE combatant_conditions (
  encounter_id uuid NOT NULL,
  combatant_id text NOT NULL,
  -- Keeps conditions in the order they were added.
  position integer NOT NULL,
  name text NOT NULL CHECK (trim(name) <> ''),
  custom boolean NOT NULL,
  level integer,
  note text,
  PRIMARY KEY (encounter_id, combatant_id, position),
  FOREIGN KEY (encounter_id, combatant_id)
    REFERENCES combatants (encounter_id, id) ON DELETE CASCADE,
  CONSTRAINT level_only_for_exhaustion CHECK (
    CASE WHEN name = 'Exhaustion' AND NOT custom
      THEN level IS NOT NULL AND level BETWEEN 1 AND 6
      ELSE level IS NULL
    END
  ),
  CONSTRAINT note_only_for_custom CHECK (custom OR note IS NULL)
);

-- "bless" and "Bless" are the same condition, as in the shared rules.
CREATE UNIQUE INDEX combatant_conditions_name
  ON combatant_conditions (encounter_id, combatant_id, lower(name));
