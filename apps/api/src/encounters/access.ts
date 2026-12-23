import type { Queryable } from "../db";

export type Access =
  | { role: "dm" }
  /** `characterId` is null until the player picks who they're playing. */
  | { role: "player"; characterId: string | null };

/** What this user is in an encounter: its DM, one of its players, or null for neither. */
export async function findAccess(
  db: Queryable,
  userId: string,
  encounterId: string
): Promise<Access | null> {
  const { rows } = await db.query<{ isDm: boolean; characterId: string | null }>(
    `SELECT e.owner_id = $2 AS "isDm", m.character_id AS "characterId"
     FROM encounters e
     LEFT JOIN encounter_members m ON m.encounter_id = e.id AND m.user_id = $2
     WHERE e.id = $1 AND (e.owner_id = $2 OR m.user_id IS NOT NULL)`,
    [encounterId, userId]
  );
  return rows[0] ? toAccess(rows[0]) : null;
}

/** The same for everyone in an encounter at once, by user id. */
export async function findEveryAccess(
  db: Queryable,
  encounterId: string
): Promise<Map<string, Access>> {
  const { rows } = await db.query<{ userId: string; isDm: boolean; characterId: string | null }>(
    `SELECT owner_id AS "userId", true AS "isDm", NULL::uuid AS "characterId"
     FROM encounters WHERE id = $1
     UNION ALL
     SELECT user_id, false, character_id FROM encounter_members WHERE encounter_id = $1`,
    [encounterId]
  );
  return new Map(rows.map((row) => [row.userId, toAccess(row)]));
}

const toAccess = (row: { isDm: boolean; characterId: string | null }): Access =>
  row.isDm ? { role: "dm" } : { role: "player", characterId: row.characterId };
