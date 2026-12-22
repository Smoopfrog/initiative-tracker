import { buildApp } from "./app";
import { config } from "./config";

const app = buildApp({ logger: true });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    // Finishes requests already in progress before stopping.
    await app.close();
    process.exit(0);
  });
}

await app.listen({ host: config.host, port: config.port });
