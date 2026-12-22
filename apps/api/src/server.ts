import { buildApp } from "./app";
import { config } from "./config";
import { createPool } from "./db";

const pool = createPool(config.databaseUrl);
const app = buildApp({ pool, corsOrigins: config.corsOrigins, logger: true });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    // Finishes requests already in progress before stopping.
    await app.close();
    await pool.end();
    process.exit(0);
  });
}

await app.listen({ host: config.host, port: config.port });
