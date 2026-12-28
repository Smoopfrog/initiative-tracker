import type { Queryable } from "../db";

export type Access =
  /** `isLive` is whether players can see the encounter. */
  | { role: "dm"; isLive: boolean }
  /** `characterId` is null until the player picks who they're playing. */
  | { role: "player"; characterId: string | null };

/**
 * SQL for who a campaign_members row `m` plays in an encounter: nobody while the
 * DM has that character as an NPC in the fight. The pick itself is kept, so
 * switching the character back to a PC returns it to the same player.
 */
export const playedCharacterId = (encounterId: "e.id" | "p.live_encounter_id") => `
  CASE WHEN EXISTS (
    SELECT 1 FROM combatants npc
    WHERE npc.encounter_id = ${encounterId} AND npc.character_id = m.character_id AND npc.kind = 'npc'
  ) THEN NULL ELSE m.character_id END`;

interface AccessRow {
  isDm: boolean;
  isLive: boolean;
  characterId: string | null;
}

/**
 * What this user is in an encounter: its DM, one of its players, or null for
 * neither. Players only have access while it's the campaign's live encounter.
 */
export async function findAccess(
  db: Queryable,
  userId: string,
  encounterId: string
): Promise<Access | null> {
  const { rows } = await db.query<AccessRow>(
    `SELECT p.owner_id = $2 AS "isDm", p.live_encounter_id IS NOT DISTINCT FROM e.id AS "isLive",
            ${playedCharacterId("e.id")} AS "characterId"
     FROM encounters e
     JOIN campaigns p ON p.id = e.campaign_id
     LEFT JOIN campaign_members m ON m.campaign_id = p.id AND m.user_id = $2
     WHERE e.id = $1
       AND (p.owner_id = $2 OR (m.user_id IS NOT NULL AND p.live_encounter_id = e.id))`,
    [encounterId, userId]
  );
  return rows[0] ? toAccess(rows[0]) : null;
}

/** The same for everyone in an encounter at once, by user id. */
export async function findEveryAccess(
  db: Queryable,
  encounterId: string
): Promise<Map<string, Access>> {
  const { rows } = await db.query<AccessRow & { userId: string }>(
    `SELECT p.owner_id AS "userId", true AS "isDm",
            p.live_encounter_id IS NOT DISTINCT FROM e.id AS "isLive", NULL::uuid AS "characterId"
     FROM encounters e
     JOIN campaigns p ON p.id = e.campaign_id
     WHERE e.id = $1
     UNION ALL
     SELECT m.user_id, false, true, ${playedCharacterId("e.id")}
     FROM encounters e
     JOIN campaigns p ON p.id = e.campaign_id AND p.live_encounter_id = e.id
     JOIN campaign_members m ON m.campaign_id = p.id
     WHERE e.id = $1`,
    [encounterId]
  );
  return new Map(rows.map((row) => [row.userId, toAccess(row)]));
}

const toAccess = ({ isDm, isLive, characterId }: AccessRow): Access =>
  isDm ? { role: "dm", isLive } : { role: "player", characterId };
