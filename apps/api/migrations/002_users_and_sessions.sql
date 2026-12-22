CREATE TABLE users (
  id uuid PRIMARY KEY,
  username text NOT NULL,
  -- Never the password itself: "salt:hash", made with scrypt.
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- "Pip" and "pip" can't be two different accounts.
CREATE UNIQUE INDEX users_username ON users (lower(username));

-- One row per signed-in device. Deleting it signs that device out.
CREATE TABLE sessions (
  -- A hash of the token, so a leaked copy of this table can't be used to sign in.
  token_hash bytea PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id ON sessions (user_id);
