import { config } from "./config";
import { createDatabaseIfMissing } from "./createDatabase";
import { createPool } from "./db";
import { migrate } from "./migrate";
import { loadMonsters } from "./monsters/loadMonsters";
import { readMonsterFile } from "./monsters/monsterFile";

/** `npm run db:setup`: creates the database if needed, runs new migrations and loads the monsters. Safe to repeat. */
if (await createDatabaseIfMissing(config.databaseUrl)) {
  console.log("Created the database");
}

const pool = createPool(config.databaseUrl);

try {
  const applied = await migrate(pool);
  console.log(applied.length > 0 ? `Applied ${applied.join(", ")}` : "Already up to date");

  const { monsters } = await readMonsterFile();
  await loadMonsters(pool, monsters);
  console.log(`Loaded ${monsters.length} monsters`);
} finally {
  await pool.end();
}
