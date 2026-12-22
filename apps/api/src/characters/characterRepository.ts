import type { Character, CharacterDetails } from "@initiative/shared";
import type { Queryable } from "../db";

const COLUMNS = `id, name, ac, max_hp AS "maxHp", initiative_bonus AS "initiativeBonus"`;

/** Sorted like the app's roster: by name ignoring capitals, comparing character codes. */
export async function listCharacters(db: Queryable): Promise<Character[]> {
  const { rows } = await db.query<Character>(
    `SELECT ${COLUMNS} FROM characters ORDER BY lower(name) COLLATE "C", id`
  );
  return rows;
}

/** Returns null if that id is already taken. */
export async function insertCharacter(db: Queryable, character: Character): Promise<Character | null> {
  const { rows } = await db.query<Character>(
    `INSERT INTO characters (id, name, ac, max_hp, initiative_bonus)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO NOTHING
     RETURNING ${COLUMNS}`,
    [character.id, character.name, character.ac, character.maxHp, character.initiativeBonus]
  );
  return rows[0] ?? null;
}

/** Changes only the fields given. Returns null if there's no such character. */
export async function updateCharacter(
  db: Queryable,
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
     WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id, changes.name, changes.ac, changes.maxHp, changes.initiativeBonus]
  );
  return rows[0] ?? null;
}

export async function deleteCharacter(db: Queryable, id: string): Promise<boolean> {
  const { rowCount } = await db.query("DELETE FROM characters WHERE id = $1", [id]);
  return rowCount === 1;
}
