import type { Monster } from "@initiative/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser } from "../test/testUser";
import { loadMonsters } from "./loadMonsters";
import { monsterFileSchema, readMonsterFile } from "./monsterFile";
import { listMonsters } from "./monsterRepository";
import { fetchMonsters } from "./open5e";

const pool = createTestPool();
const app = buildApp({ pool });

const ogre: Monster = {
  key: "srd-2024_ogre",
  name: "Ogre",
  size: "Large",
  type: "Giant",
  challengeRating: 2,
  ac: 11,
  maxHp: 68,
  initiativeBonus: -1,
};
const rat: Monster = {
  key: "srd-2024_rat",
  name: "Rat",
  size: "Small",
  type: "Beast",
  challengeRating: 0.125,
  ac: 10,
  maxHp: 1,
  initiativeBonus: 0,
};

const savedMonsters = () => listMonsters(pool);

beforeEach(() => emptyTables(pool));
afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("loadMonsters", () => {
  it("loads the file in the repo, with nothing lost or changed", async () => {
    const { monsters } = await readMonsterFile();
    await loadMonsters(pool, monsters);

    expect(monsters.length).toBeGreaterThan(300);
    expect(await savedMonsters()).toEqual(
      expect.arrayContaining(monsters.filter((m) => ["Ogre", "Owlbear"].includes(m.name)))
    );
    expect(await savedMonsters()).toHaveLength(monsters.length);
  });

  it("updates, adds and removes when loaded again", async () => {
    await loadMonsters(pool, [ogre]);
    await loadMonsters(pool, [{ ...ogre, maxHp: 70 }, rat]);
    expect(await savedMonsters()).toEqual([{ ...ogre, maxHp: 70 }, rat]);

    await loadMonsters(pool, [rat]);
    expect(await savedMonsters()).toEqual([rat]);
  });

  it("keeps the old monsters if the new list is bad", async () => {
    await loadMonsters(pool, [ogre]);
    await expect(loadMonsters(pool, [rat, { ...ogre, maxHp: 0 }])).rejects.toThrow(/max_hp/);
    expect(await savedMonsters()).toEqual([ogre]);
  });
});

describe("GET /monsters", () => {
  it("lists every monster by name, for anyone signed in", async () => {
    await loadMonsters(pool, [rat, ogre]);
    const user = await signUpTestUser(app, "dungeon-master");

    expect((await user.inject("/monsters")).json()).toEqual({ monsters: [ogre, rat] });
    expect((await app.inject("/monsters")).statusCode).toBe(401);
  });
});

describe("monster file", () => {
  it("can't be empty, since loading it would remove every monster", () => {
    expect(monsterFileSchema.safeParse({ attribution: "x", monsters: [] }).success).toBe(false);
  });
});

describe("fetchMonsters", () => {
  const toOpen5e = (m: Monster) => ({
    key: m.key,
    name: m.name,
    size: { name: m.size },
    type: { name: m.type },
    challenge_rating: m.challengeRating,
    armor_class: m.ac,
    hit_points: m.maxHp,
    initiative_bonus: m.initiativeBonus,
  });

  /** Answers with these pages in turn, each linking to the next. */
  const fakeOpen5e = (count: number, ...pages: Monster[][]) => {
    let index = 0;

    return (async () => {
      const results = pages[index].map(toOpen5e);
      index += 1;
      const next = index < pages.length ? `https://api.open5e.com/page-${index + 1}` : null;
      return Response.json({ count, next, results });
    }) as typeof fetch;
  };

  it("follows every page", async () => {
    expect(await fetchMonsters(fakeOpen5e(2, [rat], [ogre]))).toEqual([ogre, rat]);
  });

  it("fails if any are missing", async () => {
    await expect(fetchMonsters(fakeOpen5e(3, [rat], [ogre]))).rejects.toThrow(/3 monsters but sent 2/);
  });

  it("fails if a page can't be loaded", async () => {
    const down = (async () => new Response("", { status: 503 })) as typeof fetch;
    await expect(fetchMonsters(down)).rejects.toThrow(/503/);
  });
});
