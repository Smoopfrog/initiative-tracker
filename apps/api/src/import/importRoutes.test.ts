import { randomUUID } from "node:crypto";
import { encounterReducer, initialEncounterState, type EncounterAction } from "@initiative/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";

const pool = createTestPool();
const app = buildApp({ pool });
const pip = { id: randomUUID(), kind: "pc", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };
let user: TestUser;

const actions: EncounterAction[] = [
  { type: "addCombatant", combatant: { ...pip, id: "pip", kind: "pc", characterId: pip.id } },
  { type: "addCombatant", combatant: { id: "goblin", name: "Goblin", initiative: 9, maxHp: 7 } },
  { type: "addCondition", id: "pip", condition: { custom: true, name: "Bless", note: "Lyra" } },
  { type: "addCondition", id: "goblin", condition: { name: "Exhaustion", level: 2 } },
  { type: "startCombat" },
  { type: "applyDamage", id: "goblin", amount: 3 },
];
const state = actions.reduce(encounterReducer, initialEncounterState);

const send = (body: object) => user.inject({ method: "POST", url: "/import", body });
const loadOnly = async () => {
  const { encounters } = (await user.inject("/encounters")).json();
  return (await user.inject(`/encounters/${encounters[0].id}`)).json();
};

beforeEach(async () => {
  await emptyTables(pool);
  user = await signUpTestUser(app, "dungeon-master");
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("import", () => {
  it("keeps the party and the fight exactly as they were", async () => {
    const response = await send({ characters: [pip], encounter: { name: "Fight", state } });

    expect(response.statusCode, response.body).toBe(204);
    expect((await user.inject("/characters")).json().characters).toEqual([pip]);
    expect((await loadOnly()).state).toEqual(state);
  });

  it("drops links to characters that are no longer in the party", async () => {
    await send({ characters: [], encounter: { name: "Fight", state } });
    const { combatants } = (await loadOnly()).state;

    expect(combatants).toHaveLength(2);
    expect(combatants.some((c: object) => "characterId" in c)).toBe(false);
  });

  it("saves nothing at all when it's sent twice", async () => {
    const body = { characters: [pip], encounter: { name: "Fight", state } };
    await send(body);

    expect((await send(body)).statusCode).toBe(409);
    expect((await user.inject("/encounters")).json().encounters).toHaveLength(1);
  });
});
