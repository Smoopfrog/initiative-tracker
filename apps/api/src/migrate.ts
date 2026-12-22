import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { withTransaction, type Pool } from "./db";

const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations", import.meta.url));
/** Any fixed number works; it only has to be the same for every copy of the API. */
const LOCK_ID = 7_201_601;

/**
 * Runs the SQL files in migrations/ that haven't run yet, in name order, and
 * returns their names. It's all one transaction, so a failing file leaves the
 * database as it was. The lock makes a second copy wait instead of running the
 * same files, and is released when the transaction ends.
 */
export async function migrate(pool: Pool, dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = (await readdir(dir)).filter((name) => name.endsWith(".sql")).toSorted();

  return withTransaction(pool, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query<{ name: string }>("SELECT name FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.name));
    const pending = files.filter((name) => !applied.has(name));

    for (const name of pending) {
      await client.query(await readFile(path.join(dir, name), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
    }

    return pending;
  });
}
