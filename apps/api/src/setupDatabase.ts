import { config } from "./config";
import { createDatabaseIfMissing } from "./createDatabase";
import { createPool } from "./db";
import { migrate } from "./migrate";

/** `npm run db:setup`: creates the database if needed and runs new migrations. Safe to repeat. */
if (await createDatabaseIfMissing(config.databaseUrl)) {
  console.log("Created the database");
}

const pool = createPool(config.databaseUrl);

try {
  const applied = await migrate(pool);
  console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Already up to date");
} finally {
  await pool.end();
}
