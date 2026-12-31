import { IS_PLAYERS_OWN } from "../characters/characterRepository";
import type { Queryable } from "../db";
import { playedCharacterId } from "../encounters/access";

export interface Member {
  id: string;
  username: string;
  /** Who they play, once they've picked. */
  characterId: string | null;
  characterName: string | null;
  joinedAt: Date;
}

export interface Sharing {
  /** Null until the DM shares the campaign. */
  joinCode: string | null;
  members: Member[];
}

/** Null if this user isn't the campaign's DM. */
export async function findSharing(
  db: Queryable,
  ownerId: string,
  campaignId: string
): Promise<Sharing | null> {
  const campaigns = await db.query<{ joinCode: string | null }>(
    `SELECT join_code AS "joinCode" FROM campaigns WHERE id = $1 AND owner_id = $2`,
    [campaignId, ownerId]
  );

  if (campaigns.rows.length === 0) {
    return null;
  }

  const members = await db.query<Member>(
    `SELECT played.*, c.name AS "characterName"
     FROM (
       SELECT u.id, u.username, m.joined_at AS "joinedAt",
              ${playedCharacterId("p.live_encounter_id")} AS "characterId"
       FROM campaign_members m
       JOIN campaigns p ON p.id = m.campaign_id
       JOIN users u ON u.id = m.user_id
       WHERE m.campaign_id = $1
     ) played
     LEFT JOIN characters c ON c.id = played."characterId"
     ORDER BY played."joinedAt", played.username`,
    [campaignId]
  );

  return { joinCode: campaigns.rows[0].joinCode, members: members.rows };
}

/** Replaces the join code, so the old one stops working. False if this user isn't the DM. */
export async function setJoinCode(
  db: Queryable,
  ownerId: string,
  campaignId: string,
  joinCode: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    "UPDATE campaigns SET join_code = $3 WHERE id = $1 AND owner_id = $2",
    [campaignId, ownerId, joinCode]
  );
  return rowCount === 1;
}

export interface SharedCampaign {
  id: string;
  name: string;
  /** The encounter to open, if the DM has one going. */
  liveEncounterId: string | null;
  ownerId: string;
  /** The DM's username. */
  dm: string;
}

/**
 * Finds the campaign a code belongs to. Run it in the same transaction as
 * addMember: the lock stops the code being reset in between, which would let
 * someone the DM just removed straight back in.
 */
export async function findByJoinCode(
  db: Queryable,
  joinCode: string
): Promise<SharedCampaign | null> {
  const { rows } = await db.query<SharedCampaign>(
    `SELECT p.id, p.name, p.live_encounter_id AS "liveEncounterId",
            p.owner_id AS "ownerId", u.username AS dm
     FROM campaigns p
     JOIN users u ON u.id = p.owner_id
     WHERE p.join_code = $1
     FOR SHARE OF p`,
    [joinCode]
  );
  return rows[0] ?? null;
}

/** Joining twice is fine, and changes nothing. */
export async function addMember(db: Queryable, campaignId: string, userId: string) {
  await db.query(
    "INSERT INTO campaign_members (campaign_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [campaignId, userId]
  );
}

/** Returns false if they weren't a member. */
export async function removeMember(
  db: Queryable,
  campaignId: string,
  userId: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    "DELETE FROM campaign_members WHERE campaign_id = $1 AND user_id = $2",
    [campaignId, userId]
  );
  return rowCount === 1;
}

/** SQL for whether character `c` isn't an NPC in the live encounter of campaign `p`. */
const ISNT_NPC = `
  NOT EXISTS (
    SELECT 1 FROM combatants npc
    WHERE npc.encounter_id = p.live_encounter_id AND npc.character_id = c.id AND npc.kind = 'npc'
  )`;

export interface PlayableCharacter {
  id: string;
  name: string;
  /** Who plays it already, if anyone. */
  player: string | null;
}

/** The DM's party, which any player can pick from. Sorted by name. */
export async function listPlayableCharacters(
  db: Queryable,
  campaignId: string
): Promise<PlayableCharacter[]> {
  const { rows } = await db.query<PlayableCharacter>(
    `SELECT c.id, c.name, u.username AS player
     FROM campaigns p
     JOIN characters c ON c.campaign_id = p.id AND ${ISNT_NPC}
     LEFT JOIN campaign_members m ON m.campaign_id = p.id AND m.character_id = c.id
     LEFT JOIN users u ON u.id = m.user_id
     WHERE p.id = $1
     ORDER BY lower(c.name), c.id`,
    [campaignId]
  );
  return rows;
}

/**
 * Sets who a player plays: someone from the DM's party, their own character, or
 * null for nobody. Returns false if they can't play that character. Throws a unique violation if someone else plays it.
 */
export async function setPlayedCharacter(
  db: Queryable,
  campaignId: string,
  userId: string,
  characterId: string | null
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE campaign_members m SET character_id = $3
     WHERE m.campaign_id = $1 AND m.user_id = $2
       AND ($3::uuid IS NULL OR EXISTS (
         SELECT 1 FROM campaigns p JOIN characters c ON ${ISNT_NPC}
           AND (c.campaign_id = p.id OR (c.owner_id = $2 AND ${IS_PLAYERS_OWN}))
         WHERE p.id = $1 AND c.id = $3
       ))`,
    [campaignId, userId, characterId]
  );
  return rowCount === 1;
}

export type CampaignRole = "dm" | "player";

/** What this user is in a campaign, or null if they aren't in it. */
export async function findCampaignRole(
  db: Queryable,
  userId: string,
  campaignId: string
): Promise<CampaignRole | null> {
  const { rows } = await db.query<{ role: CampaignRole }>(
    `SELECT CASE WHEN p.owner_id = $2 THEN 'dm' ELSE 'player' END AS role
     FROM campaigns p
     LEFT JOIN campaign_members m ON m.campaign_id = p.id AND m.user_id = $2
     WHERE p.id = $1 AND (p.owner_id = $2 OR m.user_id IS NOT NULL)`,
    [campaignId, userId]
  );
  return rows[0]?.role ?? null;
}
