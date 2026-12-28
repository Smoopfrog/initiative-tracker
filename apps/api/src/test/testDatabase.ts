import { createPool, type Pool } from "../db";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://localhost:5432/initiative_tracker_test";

// Tests empty the tables, so refuse to run against anything that isn't clearly a test database.
if (!new URL(TEST_DATABASE_URL).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must name a database ending in _test");
}

export const createTestPool = () => createPool(TEST_DATABASE_URL);

export const emptyTables = (pool: Pool) =>
  pool.query(
    "TRUNCATE users, sessions, characters, encounters, combatants, combatant_conditions, applied_actions, campaigns, campaign_members, monsters"
  );
