import type { Character, CharacterDetails } from "@initiative/shared";
import type { Queryable } from "../db";

const COLUMNS = `id, kind, name, ac, max_hp AS "maxHp", initiative_bonus AS "initiativeBonus"`;

/** Sorted like the app's roster: by name ignoring capitals, comparing character codes. */
export async function listCharacters(db: Queryable, ownerId: string): Promise<Character[]> {
  const { rows } = await db.query<Character>(
    `SELECT ${COLUMNS} FROM characters WHERE owner_id = $1
     ORDER BY lower(name) COLLATE "C", id`,
    [ownerId]
  );
  return rows;
}

/** Returns null if that id is already taken. */
export async function insertCharacter(
  db: Queryable,
  ownerId: string,
  character: Character
): Promise<Character | null> {
  const { rows } = await db.query<Character>(
    `INSERT INTO characters (id, kind, name, ac, max_hp, initiative_bonus, owner_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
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
    ]
  );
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

/** Whether this owner has that character. */
export async function ownsCharacter(db: Queryable, ownerId: string, id: string): Promise<boolean> {
  const { rowCount } = await db.query("SELECT 1 FROM characters WHERE id = $1 AND owner_id = $2", [
    id,
    ownerId,
  ]);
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
