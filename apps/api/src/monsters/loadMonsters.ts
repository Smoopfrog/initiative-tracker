import type { Monster } from "@initiative/shared";
import { withTransaction, type Pool } from "../db";

/**
 * Makes the monsters table match the list: adds, updates and removes as needed.
 * Safe to repeat. Fights and saved NPCs hold copies, so they never change.
 */
export async function loadMonsters(pool: Pool, monsters: readonly Monster[]): Promise<void> {
  await withTransaction(pool, async (client) => {
    // The whole list goes over as one JSON value, instead of a query per monster.
    await client.query(
      `INSERT INTO monsters (key, name, size, type, challenge_rating, ac, max_hp, initiative_bonus)
       SELECT key, name, size, type, "challengeRating", ac, "maxHp", "initiativeBonus"
       FROM jsonb_to_recordset($1::jsonb) AS monster (
         key text, name text, size text, type text, "challengeRating" real,
         ac integer, "maxHp" integer, "initiativeBonus" integer
       )
       ON CONFLICT (key) DO UPDATE SET
         name = EXCLUDED.name,
         size = EXCLUDED.size,
         type = EXCLUDED.type,
         challenge_rating = EXCLUDED.challenge_rating,
         ac = EXCLUDED.ac,
         max_hp = EXCLUDED.max_hp,
         initiative_bonus = EXCLUDED.initiative_bonus`,
      [JSON.stringify(monsters)]
    );
    await client.query("DELETE FROM monsters WHERE key <> ALL($1::text[])", [
      monsters.map((monster) => monster.key),
    ]);
  });
}
