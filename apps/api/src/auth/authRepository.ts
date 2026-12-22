import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Queryable } from "../db";

export interface User {
  id: string;
  username: string;
}

const SESSION_DAYS = 90;

/** Tokens are long and random, so a fast hash is enough. Only passwords need a slow one. */
const hashToken = (token: string) => createHash("sha256").update(token).digest();

/** Returns null if the username is taken. */
export async function insertUser(
  db: Queryable,
  username: string,
  passwordHash: string
): Promise<User | null> {
  const { rows } = await db.query<User>(
    `INSERT INTO users (id, username, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (lower(username)) DO NOTHING
     RETURNING id, username`,
    [randomUUID(), username, passwordHash]
  );
  return rows[0] ?? null;
}

export async function findUserByUsername(db: Queryable, username: string) {
  const { rows } = await db.query<User & { passwordHash: string }>(
    `SELECT id, username, password_hash AS "passwordHash"
     FROM users WHERE lower(username) = lower($1)`,
    [username]
  );
  return rows[0] ?? null;
}

/** Signs a device in. The returned token is never stored, only its hash. */
export async function createSession(db: Queryable, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");

  await db.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()", [userId]);
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS]
  );

  return token;
}

export async function findUserByToken(db: Queryable, token: string): Promise<User | null> {
  const { rows } = await db.query<User>(
    `SELECT u.id, u.username
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)]
  );
  return rows[0] ?? null;
}

export async function deleteSession(db: Queryable, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}
