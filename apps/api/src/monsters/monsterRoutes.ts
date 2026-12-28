import type { App } from "../app";
import type { Pool } from "../db";
import { listMonsters } from "./monsterRepository";

export function monsterRoutes(app: App, pool: Pool) {
  // The whole list is about 50 KB, so the app fetches it once and searches it itself.
  app.get("/monsters", async () => ({ monsters: await listMonsters(pool) }));
}
