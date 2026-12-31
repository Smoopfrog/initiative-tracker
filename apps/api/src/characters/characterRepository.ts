import type { Character, CharacterDetails } from "@initiative/shared";
import type { Queryable } from "../db";

const COLUMNS = `id, kind, name, ac, max_hp AS "maxHp", initiative_bonus AS "initiativeBonus"`;

/**
 * Everyone this owner saved, or only the NPCs and one campaign's party. Sorted
 * like the app's roster: by name ignoring capitals, comparing character codes.
 */
export async function listCharacters(
  db: Queryable,
  ownerId: string,
  campaignId?: string
): Promise<Character[]> {
  const { rows } = await db.query<Character>(
    `SELECT ${COLUMNS} FROM characters
     WHERE owner_id = $1 AND ($2::uuid IS NULL OR campaign_id IS NULL OR campaign_id = $2)
     ORDER BY lower(name) COLLATE "C", id`,
    [ownerId, campaignId]
  );
  return rows;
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

/** Whether a character can be in a campaign's fights: its party, and any of the owner's NPCs. */
export async function isAvailableInCampaign(
  db: Queryable,
  ownerId: string,
  id: string,
  campaignId: string
): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM characters
     WHERE id = $1 AND owner_id = $2 AND (campaign_id IS NULL OR campaign_id = $3)`,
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
