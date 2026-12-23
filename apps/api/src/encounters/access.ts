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
  const row = rows[0];

  if (!row) {
    return null;
  }

  return row.isDm ? { role: "dm" } : { role: "player", characterId: row.characterId };
}
