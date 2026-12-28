import type { Queryable } from "../db";
import { PLAYED_CHARACTER_ID } from "../encounters/access";

export interface Member {
  id: string;
  username: string;
  /** Who they play, once they've picked. */
  characterId: string | null;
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
    `SELECT u.id, u.username, ${PLAYED_CHARACTER_ID} AS "characterId", m.joined_at AS "joinedAt"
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

/**
 * SQL for whether character `c` can be played in encounter `e`: a player
 * character in the DM's library that isn't an NPC in the fight.
 */
const IS_PLAYABLE = `
  c.owner_id = e.owner_id AND c.kind = 'pc' AND NOT EXISTS (
    SELECT 1 FROM combatants npc
    WHERE npc.encounter_id = e.id AND npc.character_id = c.id AND npc.kind = 'npc'
  )`;

export interface PlayableCharacter {
  id: string;
  name: string;
  /** Who plays it already, if anyone. */
  player: string | null;
}

/** The characters players can pick from. Sorted by name. */
export async function listPlayableCharacters(
  db: Queryable,
  encounterId: string
): Promise<PlayableCharacter[]> {
  const { rows } = await db.query<PlayableCharacter>(
    `SELECT c.id, c.name, u.username AS player
     FROM encounters e
     JOIN characters c ON ${IS_PLAYABLE}
     LEFT JOIN encounter_members m ON m.encounter_id = e.id AND m.character_id = c.id
     LEFT JOIN users u ON u.id = m.user_id
     WHERE e.id = $1
     ORDER BY lower(c.name), c.id`,
    [encounterId]
  );
  return rows;
}

/**
 * Sets who a player plays, or null for nobody. Returns false if the character
 * can't be played. Throws a unique violation if someone else plays it.
 */
export async function setPlayedCharacter(
  db: Queryable,
  encounterId: string,
  userId: string,
  characterId: string | null
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE encounter_members m SET character_id = $3
     WHERE m.encounter_id = $1 AND m.user_id = $2
       AND ($3::uuid IS NULL OR EXISTS (
         SELECT 1 FROM encounters e JOIN characters c ON ${IS_PLAYABLE}
         WHERE e.id = $1 AND c.id = $3
       ))`,
    [encounterId, userId, characterId]
  );
  return rowCount === 1;
}
