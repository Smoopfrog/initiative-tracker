-- The rulebook's monsters, the same for every DM. Filled from data/monsters.json,
-- which stays the source: loading it again replaces whatever is here.
CREATE TABLE monsters (
  key text PRIMARY KEY,
  name text NOT NULL CHECK (name <> ''),
  size text NOT NULL,
  type text NOT NULL,
  -- 1/8, 1/4 and 1/2 are all exact as a real.
  challenge_rating real NOT NULL CHECK (challenge_rating >= 0),
  ac integer NOT NULL CHECK (ac >= 0),
  max_hp integer NOT NULL CHECK (max_hp >= 1),
  initiative_bonus integer NOT NULL
);
