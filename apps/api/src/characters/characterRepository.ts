import type { Character, CharacterDetails } from "@initiative/shared";
import type { Queryable } from "../db";

const COLUMNS = `id, kind, name, ac, max_hp AS "maxHp", initiative_bonus AS "initiativeBonus"`;

/** SQL for whether `c` is a player's own character, and not part of a DM's party. */
export const IS_PLAYERS_OWN = "c.kind = 'pc' AND c.campaign_id IS NULL";

/**
 * A DM's library: their NPCs, their parties and the characters players brought,
 * for all their campaigns or only one. Sorted like the app's roster: by name
 * ignoring capitals, comparing character codes.
 */
export async function listCharacters(
  db: Queryable,
  ownerId: string,
  campaignId?: string
): Promise<Character[]> {
  const { rows } = await db.query<Character & { player: string | null }>(
    `SELECT ${COLUMNS},
            CASE WHEN ${IS_PLAYERS_OWN}
              THEN (SELECT username FROM users WHERE users.id = c.owner_id) END AS player
     FROM characters c
     WHERE (c.owner_id = $1 AND (c.kind = 'npc' OR c.campaign_id = COALESCE($2, c.campaign_id)))
        OR EXISTS (
          SELECT 1 FROM campaign_members m JOIN campaigns p ON p.id = m.campaign_id
          WHERE m.character_id = c.id AND p.owner_id = $1 AND p.id = COALESCE($2, p.id)
        )
     ORDER BY lower(name) COLLATE "C", id`,
    [ownerId, campaignId]
  );
  return rows.map(({ player, ...character }) => (player ? { ...character, player } : character));
}

export interface OwnCharacter extends Character {
  /** The names of the campaigns they're played in. */
  campaigns: string[];
}

/** The characters this user made to play themselves, sorted by name. */
export async function listOwnCharacters(db: Queryable, userId: string): Promise<OwnCharacter[]> {
  const { rows } = await db.query<OwnCharacter>(
    `SELECT ${COLUMNS}, ARRAY(
       SELECT p.name FROM campaign_members m JOIN campaigns p ON p.id = m.campaign_id
       WHERE m.character_id = c.id
       ORDER BY lower(p.name), p.id
     ) AS campaigns
     FROM characters c
     WHERE c.owner_id = $1 AND ${IS_PLAYERS_OWN}
     ORDER BY lower(name) COLLATE "C", id`,
    [userId]
  );
  return rows;
}

/** Makes or replaces a player's own character. Null if the id is taken by any other character. */
export async function saveOwnCharacter(
  db: Queryable,
  userId: string,
  id: string,
  { name, ac, maxHp, initiativeBonus }: CharacterDetails
): Promise<Character | null> {
  const { rows } = await db.query<Character>(
    `INSERT INTO characters AS c (id, kind, name, ac, max_hp, initiative_bonus, owner_id)
     VALUES ($1, 'pc', $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name, ac = excluded.ac, max_hp = excluded.max_hp,
       initiative_bonus = excluded.initiative_bonus, updated_at = now()
     WHERE c.owner_id = $6 AND ${IS_PLAYERS_OWN}
     RETURNING c.id, c.kind, c.name, c.ac, c.max_hp AS "maxHp",
               c.initiative_bonus AS "initiativeBonus"`,
    [id, name, ac, maxHp, initiativeBonus, userId]
  );
  return rows[0] ?? null;
}

/** Whether this is one of the user's own characters to play. */
export async function isOwnCharacter(db: Queryable, userId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM characters c WHERE c.id = $1 AND c.owner_id = $2 AND ${IS_PLAYERS_OWN}`,
    [id, userId]
  );
  return rowCount === 1;
}

/**
 * `campaignId` is whose party a player character joins; NPCs don't have one.
 * Returns null if that id is already taken.
 */
export async function insertCharacter(
  db: Queryable,
  ownerId: string,
  character: Character,
  campaignId: string | null
): Promise<Character | null> {
  const { rows } = await db.query<Character>(
    `INSERT INTO characters (id, kind, name, ac, max_hp, initiative_bonus, owner_id, campaign_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO NOTHING
     RETURNING ${COLUMNS}`,
    [
      character.id,
      character.kind,
      character.name,
      character.ac,
      character.maxHp,
      character.initiativeBonus,
      ownerId,
      campaignId,
    ]
  );
  return rows[0] ?? null;
}

/** Doesn't check whose it is. */
export async function findCharacter(db: Queryable, id: string): Promise<Character | null> {
  const { rows } = await db.query<Character>(`SELECT ${COLUMNS} FROM characters WHERE id = $1`, [
    id,
  ]);
  return rows[0] ?? null;
}

/**
 * Changes the character someone plays, whether it's theirs or the DM's. The
 * caller has to have checked that they play it.
 */
export async function updatePlayedCharacter(
  db: Queryable,
  id: string,
  changes: Partial<CharacterDetails>
) {
  const { rows } = await db.query<{ ownerId: string }>(
    `SELECT owner_id AS "ownerId" FROM characters WHERE id = $1`,
    [id]
  );

  if (rows[0]) {
    await updateCharacter(db, rows[0].ownerId, id, changes);
  }
}

/** Changes only the fields given. Returns null if this owner has no such character. */
export async function updateCharacter(
  db: Queryable,
  ownerId: string,
  id: string,
  changes: Partial<CharacterDetails>
): Promise<Character | null> {
  const { rows } = await db.query<Character>(
    `UPDATE characters SET
       name = COALESCE($2, name),
       ac = COALESCE($3, ac),
       max_hp = COALESCE($4, max_hp),
       initiative_bonus = COALESCE($5, initiative_bonus),
       updated_at = now()
     WHERE id = $1 AND owner_id = $6
     RETURNING ${COLUMNS}`,
    [id, changes.name, changes.ac, changes.maxHp, changes.initiativeBonus, ownerId]
  );
  return rows[0] ?? null;
}

/**
 * Whether a character can be in a campaign's fights: its party, any of the DM's
 * NPCs, and the characters its players brought.
 */
export async function isAvailableInCampaign(
  db: Queryable,
  ownerId: string,
  id: string,
  campaignId: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM characters c
     WHERE c.id = $1 AND (
       (c.owner_id = $2 AND (c.kind = 'npc' OR c.campaign_id = $3))
       OR EXISTS (
         SELECT 1 FROM campaign_members m WHERE m.campaign_id = $3 AND m.character_id = c.id
       )
     )`,
    [id, ownerId, campaignId]
  );
  return rowCount === 1;
}

export async function deleteCharacter(
  db: Queryable,
  ownerId: string,
  id: string
): Promise<boolean> {
  const { rowCount } = await db.query("DELETE FROM characters WHERE id = $1 AND owner_id = $2", [
    id,
    ownerId,
  ]);
  return rowCount === 1;
}
