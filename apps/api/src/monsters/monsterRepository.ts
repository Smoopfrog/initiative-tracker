import type { Monster } from "@initiative/shared";
import type { Queryable } from "../db";

export async function listMonsters(db: Queryable): Promise<Monster[]> {
  const { rows } = await db.query<Monster>(
    `SELECT key, name, size, type, challenge_rating AS "challengeRating", ac,
            max_hp AS "maxHp", initiative_bonus AS "initiativeBonus"
     FROM monsters
     ORDER BY lower(name) COLLATE "C", key`
  );
  return rows;
}
