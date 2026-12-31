import {
  isCustomCondition,
  sortByTurnOrder,
  type ActiveCondition,
  type CampaignSettings,
  type Combatant,
  type DndConditionName,
  type EncounterState,
} from "@initiative/shared";
import type { User } from "../auth/authRepository";
import { findOrCreateCampaign, SETTINGS } from "../campaigns/campaignRepository";
import type { Queryable } from "../db";
import { findAccess, type Access } from "./access";

export interface Encounter {
  id: string;
  campaignId: string;
  name: string;
  /** Goes up by one with every change. */
  version: number;
  state: EncounterState;
  /** Its campaign's. */
  settings: CampaignSettings;
}

/** An encounter, and what the user who asked for it may do. */
export interface OpenedEncounter {
  encounter: Encounter;
  access: Access;
}

export interface EncounterSummary {
  id: string;
  campaignId: string;
  name: string;
  round: number;
  combatantCount: number;
  /** Whether players can see it. */
  isLive: boolean;
  updatedAt: Date;
}

/** Most recently changed first. */
export async function listEncounters(
  db: Queryable,
  ownerId: string
): Promise<EncounterSummary[]> {
  const { rows } = await db.query<EncounterSummary>(
    `SELECT e.id, e.campaign_id AS "campaignId", e.name, e.round, e.updated_at AS "updatedAt",
            count(c.id)::int AS "combatantCount",
            p.live_encounter_id IS NOT DISTINCT FROM e.id AS "isLive"
     FROM encounters e
     JOIN campaigns p ON p.id = e.campaign_id
     LEFT JOIN combatants c ON c.encounter_id = e.id
     WHERE p.owner_id = $1
     GROUP BY e.id, p.id
     ORDER BY e.updated_at DESC, e.id`,
    [ownerId]
  );
  return rows;
}

export interface JoinedEncounter {
  id: string;
  campaignId: string;
  name: string;
  /** The DM's username. */
  dm: string;
}

/** The live encounter of each campaign this user plays in. Most recently changed first. */
export async function listJoinedEncounters(
  db: Queryable,
  userId: string
): Promise<JoinedEncounter[]> {
  const { rows } = await db.query<JoinedEncounter>(
    `SELECT e.id, p.id AS "campaignId", e.name, u.username AS dm
     FROM campaign_members m
     JOIN campaigns p ON p.id = m.campaign_id
     JOIN encounters e ON e.id = p.live_encounter_id
     JOIN users u ON u.id = p.owner_id
     WHERE m.user_id = $1
     ORDER BY e.updated_at DESC, e.id`,
    [userId]
  );
  return rows;
}

/**
 * Adds an empty encounter to a campaign, or to the user's first one if none is
 * given. Doesn't check that the campaign is theirs. A campaign's only encounter
 * goes live at once; any other stays hidden from players. Returns null if the
 * encounter's id is already taken. Must run in a transaction.
 */
export async function insertEncounter(
  db: Queryable,
  user: User,
  id: string,
  name: string,
  campaignId?: string
): Promise<{ campaignId: string; isLive: boolean } | null> {
  const campaign = campaignId ?? (await findOrCreateCampaign(db, user));
  const { rowCount } = await db.query(
    "INSERT INTO encounters (id, name, campaign_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
    [id, name, campaign]
  );

  if (rowCount === 0) {
    return null;
  }

  const live = await db.query(
    `UPDATE campaigns SET live_encounter_id = $2
     WHERE id = $1 AND NOT EXISTS (
       SELECT 1 FROM encounters WHERE campaign_id = $1 AND id <> $2
     )`,
    [campaign, id]
  );
  return { campaignId: campaign, isLive: live.rowCount === 1 };
}

/** Returns false if this owner has no such encounter. */
export async function renameEncounter(
  db: Queryable,
  ownerId: string,
  id: string,
  name: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE encounters e SET name = $3 FROM campaigns p
     WHERE e.id = $1 AND p.id = e.campaign_id AND p.owner_id = $2`,
    [id, ownerId, name]
  );
  return rowCount === 1;
}

/**
 * Makes an encounter the one its campaign's players see, instead of whichever
 * was before. Returns the campaign's id, or null if this owner has no such
 * encounter. Must run in a transaction.
 */
export async function setLiveEncounter(
  db: Queryable,
  ownerId: string,
  id: string
): Promise<string | null> {
  // Locked before the campaign, as in loadEncounter, so they can't deadlock.
  await db.query("SELECT 1 FROM encounters WHERE id = $1 FOR KEY SHARE", [id]);
  const { rows } = await db.query<{ id: string }>(
    `UPDATE campaigns p SET live_encounter_id = e.id FROM encounters e
     WHERE e.id = $1 AND p.id = e.campaign_id AND p.owner_id = $2
     RETURNING p.id`,
    [id, ownerId]
  );
  return rows[0]?.id ?? null;
}

/**
 * Deletes an encounter, unless players can see it: they'd be left with nothing
 * to look at. Must run in a transaction.
 */
export async function deleteEncounter(
  db: Queryable,
  ownerId: string,
  id: string
): Promise<"deleted" | "live" | "notFound"> {
  // Going live needs this lock too, so it can't happen between the check and the delete.
  await db.query("SELECT 1 FROM encounters WHERE id = $1 FOR UPDATE", [id]);
  const access = await findAccess(db, ownerId, id);

  if (access?.role !== "dm") {
    return "notFound";
  }

  if (access.isLive) {
    return "live";
  }

  await db.query("DELETE FROM encounters WHERE id = $1", [id]);
  return "deleted";
}

interface ConditionRow {
  name: string;
  custom: boolean;
  level: number | null;
  note: string | null;
}

type CombatantRow = Omit<Combatant, "characterId" | "conditions"> & {
  characterId: string | null;
  conditions: ConditionRow[];
};

/**
 * Loads an encounter for its DM or one of its players; null for anyone else.
 * Must run in a transaction, as readEncounter does.
 */
export async function loadEncounter(
  db: Queryable,
  userId: string,
  id: string,
  lock: "SHARE" | "UPDATE"
): Promise<OpenedEncounter | null> {
  const encounter = await readEncounter(db, id, lock);

  if (!encounter) {
    return null;
  }

  // Removing a player waits for this lock, so once they're removed, none of their
  // changes can still get in. A separate query, because one that waits for a lock
  // reads the other tables as they were before the wait. Always locked after the
  // encounter: the opposite order somewhere else could deadlock.
  await db.query("SELECT 1 FROM campaigns WHERE id = $1 FOR SHARE", [encounter.campaignId]);
  const access = await findAccess(db, userId, id);
  return access && { encounter, access };
}

/**
 * Reads an encounter without checking who's asking, so the caller has to. Must
 * run in a transaction: the lock on the encounter's row lasts until it ends. "UPDATE" makes other changes wait their turn;
 * "SHARE" only makes sure nothing changes halfway through reading.
 */
export async function readEncounter(
  db: Queryable,
  id: string,
  lock: "SHARE" | "UPDATE"
): Promise<Encounter | null> {
  const encounters = await db.query<{
    campaignId: string;
    name: string;
    round: number;
    activeCombatantId: string | null;
    version: number;
    settings: CampaignSettings;
  }>(
    `SELECT e.campaign_id AS "campaignId", e.name, e.round,
            e.active_combatant_id AS "activeCombatantId", e.version, ${SETTINGS} AS settings
     FROM encounters e
     JOIN campaigns p ON p.id = e.campaign_id
     WHERE e.id = $1 FOR ${lock} OF e`,
    [id]
  );
  const row = encounters.rows[0];

  if (!row) {
    return null;
  }

  // One query for every combatant and their conditions, not one per combatant.
  const combatants = await db.query<CombatantRow>(
    `SELECT c.id, c.character_id AS "characterId", c.name, c.kind, c.initiative,
            c.initiative_bonus AS "initiativeBonus", c.ac, c.hp, c.max_hp AS "maxHp",
            c.temp_hp AS "tempHp",
            COALESCE(
              json_agg(
                json_build_object('name', cc.name, 'custom', cc.custom, 'level', cc.level, 'note', cc.note)
                ORDER BY cc.position
              ) FILTER (WHERE cc.name IS NOT NULL),
              '[]'
            ) AS conditions
     FROM combatants c
     LEFT JOIN combatant_conditions cc
       ON cc.encounter_id = c.encounter_id AND cc.combatant_id = c.id
     WHERE c.encounter_id = $1
     GROUP BY c.encounter_id, c.id`,
    [id]
  );

  return {
    id,
    campaignId: row.campaignId,
    name: row.name,
    version: row.version,
    settings: row.settings,
    state: {
      combatants: sortByTurnOrder(combatants.rows.map(toCombatant)),
      round: row.round,
      activeCombatantId: row.activeCombatantId,
      ...(row.settings.skipDownedMonsters ? {} : { downedNpcsTakeTurns: true }),
    },
  };
}

function toCombatant({ characterId, conditions, ...rest }: CombatantRow): Combatant {
  return {
    ...rest,
    ...(characterId === null ? {} : { characterId }),
    conditions: conditions.map(toCondition),
  };
}

function toCondition({ name, custom, level, note }: ConditionRow): ActiveCondition {
  if (custom) {
    return note === null ? { custom, name } : { custom, name, note };
  }

  // Standard names were checked before they were saved.
  const standardName = name as DndConditionName;
  return level === null ? { name: standardName } : { name: standardName, level };
}

/**
 * Remembers that a change was made. Returns false if it already had been.
 * Must run while the encounter is locked with "UPDATE".
 */
export async function recordAction(
  db: Queryable,
  encounterId: string,
  actionId: string
): Promise<boolean> {
  // Clients retry within minutes, so a week is plenty and keeps the table small.
  await db.query(
    "DELETE FROM applied_actions WHERE encounter_id = $1 AND applied_at < now() - interval '7 days'",
    [encounterId]
  );
  const { rowCount } = await db.query(
    "INSERT INTO applied_actions (encounter_id, id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [encounterId, actionId]
  );
  return rowCount === 1;
}

/**
 * Saves the difference between two states and returns the new version. The
 * reducer keeps the same object for combatants it didn't change, so comparing
 * with === finds exactly the ones to write.
 */
export async function saveEncounterChanges(
  db: Queryable,
  id: string,
  before: EncounterState,
  after: EncounterState
): Promise<number> {
  const remainingIds = after.combatants.map((c) => c.id);

  if (before.combatants.some((c) => !remainingIds.includes(c.id))) {
    await db.query("DELETE FROM combatants WHERE encounter_id = $1 AND id <> ALL ($2::text[])", [
      id,
      remainingIds,
    ]);
  }

  const previous = new Map(before.combatants.map((c) => [c.id, c]));

  for (const combatant of after.combatants) {
    const old = previous.get(combatant.id);

    if (combatant === old) {
      continue;
    }

    await saveCombatant(db, id, combatant);

    if (combatant.conditions !== old?.conditions) {
      await saveConditions(db, id, combatant);
    }
  }

  const { rows } = await db.query<{ version: number }>(
    `UPDATE encounters
     SET round = $2, active_combatant_id = $3, version = version + 1, updated_at = now()
     WHERE id = $1
     RETURNING version`,
    [id, after.round, after.activeCombatantId]
  );
  return rows[0].version;
}

async function saveCombatant(db: Queryable, encounterId: string, c: Combatant) {
  await db.query(
    `INSERT INTO combatants
       (encounter_id, id, character_id, name, kind, initiative, initiative_bonus, ac, hp, max_hp, temp_hp)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (encounter_id, id) DO UPDATE SET
       character_id = EXCLUDED.character_id,
       name = EXCLUDED.name,
       kind = EXCLUDED.kind,
       initiative = EXCLUDED.initiative,
       initiative_bonus = EXCLUDED.initiative_bonus,
       ac = EXCLUDED.ac,
       hp = EXCLUDED.hp,
       max_hp = EXCLUDED.max_hp,
       temp_hp = EXCLUDED.temp_hp`,
    [
      encounterId,
      c.id,
      c.characterId ?? null,
      c.name,
      c.kind,
      c.initiative,
      c.initiativeBonus,
      c.ac,
      c.hp,
      c.maxHp,
      c.tempHp,
    ]
  );
}

/** A combatant has a handful of conditions at most, so replacing them all is simplest. */
async function saveConditions(db: Queryable, encounterId: string, combatant: Combatant) {
  await db.query(
    "DELETE FROM combatant_conditions WHERE encounter_id = $1 AND combatant_id = $2",
    [encounterId, combatant.id]
  );

  for (const [position, condition] of combatant.conditions.entries()) {
    const custom = isCustomCondition(condition);

    await db.query(
      `INSERT INTO combatant_conditions
         (encounter_id, combatant_id, position, name, custom, level, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        encounterId,
        combatant.id,
        position,
        condition.name,
        custom,
        custom ? null : (condition.level ?? null),
        custom ? (condition.note ?? null) : null,
      ]
    );
  }
}
