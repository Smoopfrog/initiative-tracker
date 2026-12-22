import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate } from "./migrate";
import { createTestPool } from "./test/testDatabase";

const pool = createTestPool();
let dir: string;

const write = (name: string, sql: string) => writeFile(path.join(dir, name), sql);
const tableExists = async (name: string) =>
  (await pool.query("SELECT to_regclass($1) IS NOT NULL AS exists", [name])).rows[0].exists;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "migrations-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true });
  await pool.query("DROP TABLE IF EXISTS migrate_a");
  await pool.query("DELETE FROM schema_migrations WHERE name LIKE 'test_%'");
});

afterAll(() => pool.end());

describe("migrate", () => {
  it("runs new files in order, once", async () => {
    await write("test_2.sql", "ALTER TABLE migrate_a ADD COLUMN extra int");
    await write("test_1.sql", "CREATE TABLE migrate_a (id int)");

    expect(await migrate(pool, dir)).toEqual(["test_1.sql", "test_2.sql"]);
    expect(await migrate(pool, dir)).toEqual([]);
  });

  it("changes nothing if any file fails", async () => {
    await write("test_1.sql", "CREATE TABLE migrate_a (id int)");
    await write("test_2.sql", "NOT SQL");

    await expect(migrate(pool, dir)).rejects.toThrow(/syntax error/);
    expect(await tableExists("migrate_a")).toBe(false);
  });

  it("runs each file once when two copies start together", async () => {
    await write("test_1.sql", "CREATE TABLE migrate_a (id int)");

    const results = await Promise.all([migrate(pool, dir), migrate(pool, dir)]);

    expect(results.flat()).toEqual(["test_1.sql"]);
  });
});
