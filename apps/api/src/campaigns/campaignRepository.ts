import { randomUUID } from "node:crypto";
import type { CampaignSettings } from "@initiative/shared";
import type { User } from "../auth/authRepository";
import type { Queryable } from "../db";

/** SQL for a campaigns row `p` as CampaignSettings. */
export const SETTINGS = `json_build_object(
  'monsterHealthBars', p.monster_health_bars,
  'monsterConditions', p.monster_conditions,
  'partyHp', p.party_hp,
  'playersEditStats', p.players_edit_stats,
  'skipDownedMonsters', p.skip_downed_monsters
)`;

export interface OwnCampaign extends CampaignSummary {
  settings: CampaignSettings;
}

export interface CampaignSummary {
  id: string;
  name: string;
  /** The encounter players can see, if there is one. */
  liveEncounterId: string | null;
}

export interface JoinedCampaign extends CampaignSummary {
  /** The DM's username. */
  dm: string;
}

/** The campaigns this user runs. Oldest first. */
export async function listCampaigns(db: Queryable, ownerId: string): Promise<OwnCampaign[]> {
  const { rows } = await db.query<OwnCampaign>(
    `SELECT id, name, live_encounter_id AS "liveEncounterId", ${SETTINGS} AS settings
     FROM campaigns p WHERE owner_id = $1
     ORDER BY created_at, id`,
    [ownerId]
  );
  return rows;
}

/** The campaigns this user plays in. Oldest first. */
export async function listJoinedCampaigns(
  db: Queryable,
  userId: string
): Promise<JoinedCampaign[]> {
  const { rows } = await db.query<JoinedCampaign>(
    `SELECT p.id, p.name, p.live_encounter_id AS "liveEncounterId", u.username AS dm
     FROM campaign_members m
     JOIN campaigns p ON p.id = m.campaign_id
     JOIN users u ON u.id = p.owner_id
     WHERE m.user_id = $1
     ORDER BY m.joined_at, p.id`,
    [userId]
  );
  return rows;
}

/** The DM's user id. */
export async function findCampaignOwner(db: Queryable, id: string): Promise<string | null> {
  const { rows } = await db.query<{ ownerId: string }>(
    `SELECT owner_id AS "ownerId" FROM campaigns WHERE id = $1`,
    [id]
  );
  return rows[0]?.ownerId ?? null;
}

/** Returns false if that id is already taken. */
export async function insertCampaign(
  db: Queryable,
  ownerId: string,
  id: string,
  name: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    "INSERT INTO campaigns (id, name, owner_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
    [id, name, ownerId]
  );
  return rowCount === 1;
}

/** Changes only what's given. Returns false if this owner has no such campaign. */
export async function updateCampaign(
  db: Queryable,
  ownerId: string,
  id: string,
  { name, settings = {} }: { name?: string; settings?: Partial<CampaignSettings> }
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE campaigns SET
       name = COALESCE($3, name),
       monster_health_bars = COALESCE($4, monster_health_bars),
       monster_conditions = COALESCE($5, monster_conditions),
       party_hp = COALESCE($6, party_hp),
       players_edit_stats = COALESCE($7, players_edit_stats),
       skip_downed_monsters = COALESCE($8, skip_downed_monsters)
     WHERE id = $1 AND owner_id = $2`,
    [
      id,
      ownerId,
      name,
      settings.monsterHealthBars,
      settings.monsterConditions,
      settings.partyHp,
      settings.playersEditStats,
      settings.skipDownedMonsters,
    ]
  );
  return rowCount === 1;
}

/**
 * Deletes a campaign with its party and encounters. Doesn't check whose it is.
 * Returns the ids of those encounters. Must run in a transaction.
 */
export async function deleteCampaign(db: Queryable, id: string): Promise<string[]> {
  // Deleting the campaign locks it first and its encounters second. Everything
  // else does the opposite, so lock the encounters now to avoid a deadlock.
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM encounters WHERE campaign_id = $1 ORDER BY id FOR UPDATE",
    [id]
  );
  await db.query("DELETE FROM campaigns WHERE id = $1", [id]);
  return rows.map((row) => row.id);
}

export async function ownsCampaign(db: Queryable, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query("SELECT 1 FROM campaigns WHERE id = $1 AND owner_id = $2", [
    id,
    ownerId,
  ]);
  return rowCount === 1;
}

/**
 * The id of the user's first campaign, made now if they have none, so nobody has
 * to set one up before their first fight. Must run in a transaction: the lock
 * stops two requests at once from making one each.
 */
export async function findOrCreateCampaign(db: Queryable, user: User): Promise<string> {
  await db.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [user.id]);
  const [first] = await listCampaigns(db, user.id);

  if (first) {
    return first.id;
  }

  const id = randomUUID();
  await insertCampaign(db, user.id, id, `${user.username}'s campaign`);
  return id;
}
