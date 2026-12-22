import { createDatabaseIfMissing } from "../createDatabase";
import { migrate } from "../migrate";
import { createTestPool, TEST_DATABASE_URL } from "./testDatabase";

/** Runs once before all tests: rebuilds the test database's tables from the migrations. */
export default async function setup() {
  await createDatabaseIfMissing(TEST_DATABASE_URL);
  const pool = createTestPool();

  try {
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    await migrate(pool);
  } finally {
    await pool.end();
  }
}
