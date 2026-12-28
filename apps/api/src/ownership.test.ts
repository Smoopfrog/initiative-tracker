import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app";
import { createTestPool, emptyTables } from "./test/testDatabase";
import { signUpTestUser, type TestUser } from "./test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
const characterId = randomUUID();
const encounterId = randomUUID();
let owner: TestUser;
let stranger: TestUser;

beforeEach(async () => {
  await emptyTables(pool);
  owner = await signUpTestUser(app, "owner");
  stranger = await signUpTestUser(app, "stranger");
  await owner.inject({
    method: "POST",
    url: "/characters",
    body: { id: characterId, name: "Pip", ac: 15, maxHp: 27 },
  });
  await owner.inject({
    method: "POST",
    url: "/encounters",
    body: { id: encounterId, name: "Ambush" },
  });
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("another account", () => {
  it("doesn't see your party or encounters in its lists", async () => {
    expect((await stranger.inject("/characters")).json().characters).toEqual([]);
    expect((await stranger.inject("/encounters")).json().encounters).toEqual([]);
  });

  // 404, not 403: a 403 would confirm that the id exists.
  it.each([
    ["GET", `/encounters/${encounterId}`, undefined],
    ["DELETE", `/encounters/${encounterId}`, undefined],
    ["PATCH", `/encounters/${encounterId}`, { name: "Mine now" }],
    ["POST", `/encounters/${encounterId}/go-live`, undefined],
    ["POST", `/encounters/${encounterId}/actions`, { actionId: randomUUID(), action: { type: "clearEncounter" } }],
    ["PATCH", `/characters/${characterId}`, { ac: 1 }],
    ["DELETE", `/characters/${characterId}`, undefined],
  ] as const)("gets a 404 for %s %s", async (method, url, body) => {
    expect((await stranger.inject({ method, url, body })).statusCode).toBe(404);
  });

  it("can't link a combatant to your character", async () => {
    const id = randomUUID();
    await stranger.inject({ method: "POST", url: "/encounters", body: { id, name: "Theirs" } });
    const response = await stranger.inject({
      method: "POST",
      url: `/encounters/${id}/actions`,
      body: {
        actionId: randomUUID(),
        action: { type: "addCombatant", combatant: { id: "x", name: "X", characterId } },
      },
    });

    expect(response.statusCode).toBe(409);
  });
});
