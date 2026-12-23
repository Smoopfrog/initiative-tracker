import type { Queryable } from "../db";

export interface Member {
  id: string;
  username: string;
  joinedAt: Date;
}

export interface Sharing {
  /** Null until the DM shares the encounter. */
  joinCode: string | null;
  members: Member[];
}

/** Null if this user isn't the encounter's DM. */
export async function findSharing(
  db: Queryable,
  ownerId: string,
  encounterId: string
): Promise<Sharing | null> {
  const encounters = await db.query<{ joinCode: string | null }>(
    `SELECT join_code AS "joinCode" FROM encounters WHERE id = $1 AND owner_id = $2`,
    [encounterId, ownerId]
  );

  if (encounters.rows.length === 0) {
    return null;
  }

  const members = await db.query<Member>(
    `SELECT u.id, u.username, m.joined_at AS "joinedAt"
     FROM encounter_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.encounter_id = $1
     ORDER BY m.joined_at, u.username`,
    [encounterId]
  );

  return { joinCode: encounters.rows[0].joinCode, members: members.rows };
}

/** Replaces the join code, so the old one stops working. False if this user isn't the DM. */
export async function setJoinCode(
  db: Queryable,
  ownerId: string,
  encounterId: string,
  joinCode: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    "UPDATE encounters SET join_code = $3 WHERE id = $1 AND owner_id = $2",
    [encounterId, ownerId, joinCode]
  );
  return rowCount === 1;
}

export interface SharedEncounter {
  id: string;
  name: string;
  ownerId: string;
  /** The DM's username. */
  dm: string;
}

/**
 * Finds the encounter a code belongs to. Run it in the same transaction as
 * addMember: the lock stops the code being reset in between, which would let
 * someone the DM just removed straight back in.
 */
export async function findByJoinCode(
  db: Queryable,
  joinCode: string
): Promise<SharedEncounter | null> {
  const { rows } = await db.query<SharedEncounter>(
    `SELECT e.id, e.name, e.owner_id AS "ownerId", u.username AS dm
     FROM encounters e
     JOIN users u ON u.id = e.owner_id
     WHERE e.join_code = $1
     FOR SHARE OF e`,
    [joinCode]
  );
  return rows[0] ?? null;
}

/** Joining twice is fine, and changes nothing. */
export async function addMember(db: Queryable, encounterId: string, userId: string) {
  await db.query(
    "INSERT INTO encounter_members (encounter_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [encounterId, userId]
  );
}

/** Returns false if they weren't a member. */
export async function removeMember(
  db: Queryable,
  encounterId: string,
  userId: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    "DELETE FROM encounter_members WHERE encounter_id = $1 AND user_id = $2",
    [encounterId, userId]
  );
  return rowCount === 1;
}
