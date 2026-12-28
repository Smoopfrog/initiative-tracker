import type { Queryable } from "../db";

export type Access =
  | { role: "dm" }
  /** `characterId` is null until the player picks who they're playing. */
  | { role: "player"; characterId: string | null };

/**
 * SQL for who an encounter_members row `m` plays: nobody while the DM has that
 * character as an NPC in the fight. The pick itself is kept, so switching the
 * character back to a PC returns it to the same player.
 */
export const PLAYED_CHARACTER_ID = `
  CASE WHEN EXISTS (
    SELECT 1 FROM combatants npc
    WHERE npc.encounter_id = m.encounter_id AND npc.character_id = m.character_id AND npc.kind = 'npc'
  ) THEN NULL ELSE m.character_id END`;

/** What this user is in an encounter: its DM, one of its players, or null for neither. */
export async function findAccess(
  db: Queryable,
  userId: string,
  encounterId: string
): Promise<Access | null> {
  const { rows } = await db.query<{ isDm: boolean; characterId: string | null }>(
    `SELECT e.owner_id = $2 AS "isDm", ${PLAYED_CHARACTER_ID} AS "characterId"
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
     SELECT m.user_id, false, ${PLAYED_CHARACTER_ID} FROM encounter_members m WHERE m.encounter_id = $1`,
    [encounterId]
  );
  return new Map(rows.map((row) => [row.userId, toAccess(row)]));
}

const toAccess = (row: { isDm: boolean; characterId: string | null }): Access =>
  row.isDm ? { role: "dm" } : { role: "player", characterId: row.characterId };
