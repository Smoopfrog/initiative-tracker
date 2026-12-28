import { randomUUID } from "node:crypto";
import {
  encounterReducer,
  initialEncounterState,
  type EncounterAction,
} from "@initiative/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { createTestPool, emptyTables } from "../test/testDatabase";
import { signUpTestUser, type TestUser } from "../test/testUser";
import type { Encounter } from "./encounterRepository";

const pool = createTestPool();
const app = buildApp({ pool });
let user: TestUser;
const id = randomUUID();
const characterId = randomUUID();

interface Turn {
  round: number;
  activeCombatantId: string | null;
}

const send = (action: unknown, expectedTurn?: Turn, actionId: string = randomUUID()) =>
  user.inject({
    method: "POST",
    url: `/encounters/${id}/actions`,
    body: { actionId, action, expectedTurn },
  });
const load = async (): Promise<Encounter> => (await user.inject(`/encounters/${id}`)).json();

const pip: EncounterAction = {
  type: "addCombatant",
  combatant: { id: "pip", characterId, name: "Pip", kind: "pc", initiative: 20, ac: 15, maxHp: 27 },
};
const goblin: EncounterAction = {
  type: "addCombatant",
  combatant: { id: "goblin", name: "Goblin", initiative: 9, ac: 15, maxHp: 7 },
};

beforeEach(async () => {
  await emptyTables(pool);
  user = await signUpTestUser(app, "dungeon-master");
  await user.inject({
    method: "POST",
    url: "/characters",
    body: { id: characterId, name: "Pip", ac: 15, maxHp: 27 },
  });
  await user.inject({ method: "POST", url: "/encounters", body: { id, name: "Ambush" } });
});

afterAll(async () => {
  await app.close();
  await pool.end();
});

describe("encounters", () => {
  it("starts empty, and refuses the same id twice", async () => {
    expect(await load()).toEqual({
      id,
      campaignId: expect.any(String),
      name: "Ambush",
      version: 1,
      role: "dm",
      isLive: true,
      state: initialEncounterState,
    });

    const again = await user.inject({ method: "POST", url: "/encounters", body: { id, name: "B" } });
    expect(again.statusCode).toBe(409);
  });

  it("lists encounters with how many combatants each has", async () => {
    await user.inject({ method: "POST", url: "/encounters", body: { name: "Older plans" } });
    await send(pip);
    await send(goblin);

    const { encounters } = (await user.inject("/encounters")).json();
    expect(encounters).toMatchObject([
      { name: "Ambush", combatantCount: 2 },
      { name: "Older plans", combatantCount: 0 },
    ]);
  });

  it("deletes an encounter", async () => {
    await send(goblin);
    const other = (
      await user.inject({ method: "POST", url: "/encounters", body: { name: "Next" } })
    ).json();
    await user.inject({ method: "POST", url: `/encounters/${other.id}/go-live` });
    const response = await user.inject({ method: "DELETE", url: `/encounters/${id}` });

    expect(response.statusCode).toBe(204);
    expect((await user.inject(`/encounters/${id}`)).statusCode).toBe(404);
    expect((await send(goblin)).statusCode).toBe(404);
  });
});

describe("actions", () => {
  it("saves exactly what the app's own reducer would produce, after every action", async () => {
    const actions: EncounterAction[] = [
      goblin,
      pip,
      { type: "addCombatant", combatant: { id: "ogre", name: "Ogre", initiative: 5, maxHp: 59 } },
      { type: "addCondition", id: "pip", condition: { name: "Exhaustion", level: 2 } },
      { type: "addCondition", id: "pip", condition: { custom: true, name: "Bless", note: "Lyra" } },
      { type: "addCondition", id: "pip", condition: { name: "Prone" } },
      { type: "addCondition", id: "pip", condition: { custom: true, name: "bless", note: "+1d4" } },
      { type: "removeCondition", id: "pip", name: "Exhaustion" },
      { type: "startCombat" },
      { type: "nextTurn" },
      { type: "grantTempHp", id: "pip", amount: 5 },
      { type: "applyDamage", id: "pip", amount: 12 },
      { type: "heal", id: "pip", amount: 3 },
      { type: "applyDamage", id: "goblin", amount: 50 },
      { type: "updateCombatant", id: "ogre", changes: { name: "Big Ogre", ac: 11 } },
      { type: "setInitiatives", initiatives: { ogre: 25, pip: 1 } },
      { type: "previousTurn" },
      // The active combatant leaves, so the turn passes on.
      { type: "removeCombatant", id: "goblin" },
      { type: "clearNpcs" },
      { type: "endCombat" },
      { type: "clearEncounter" },
    ];
    let expected = initialEncounterState;

    for (const action of actions) {
      expected = encounterReducer(expected, action);
      const response = await send(action);

      expect(response.statusCode, `${action.type}: ${response.body}`).toBe(200);
      expect(response.json().state).toEqual(expected);
      expect((await load()).state).toEqual(expected);
    }
  });

  it("doesn't change the version when an action doesn't apply", async () => {
    expect((await send(goblin)).json().version).toBe(2);
    expect((await send({ type: "nextTurn" })).json().version).toBe(2);
  });

  it("keeps every change when many arrive at once", async () => {
    await send({ type: "addCombatant", combatant: { id: "ogre", name: "Ogre", maxHp: 59 } });
    await Promise.all(
      Array.from({ length: 20 }, () => send({ type: "applyDamage", id: "ogre", amount: 2 }))
    );

    expect((await load()).state.combatants[0].hp).toBe(19);
  });

  it("moves one turn when two phones tap Next at the same moment", async () => {
    await send(pip);
    await send(goblin);
    await send({ type: "startCombat" });
    const pipsTurn = { round: 1, activeCombatantId: "pip" };
    const responses = await Promise.all([
      send({ type: "nextTurn" }, pipsTurn),
      send({ type: "nextTurn" }, pipsTurn),
    ]);

    expect(responses.map((r) => r.statusCode).toSorted()).toEqual([200, 409]);
    expect((await load()).state.activeCombatantId).toBe("goblin");
  });

  it("makes a change once when it's sent again, even after someone else's change", async () => {
    await send({ type: "addCombatant", combatant: { id: "ogre", name: "Ogre", maxHp: 59 } });
    const actionId = randomUUID();
    const damage = { type: "applyDamage", id: "ogre", amount: 10 };
    await send(damage, undefined, actionId);
    await send({ type: "heal", id: "ogre", amount: 1 });
    const again = await send(damage, undefined, actionId);

    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(await load());
    expect(again.json().state.combatants[0].hp).toBe(50);
  });

  it("makes a change once when both tries arrive together", async () => {
    await send({ type: "addCombatant", combatant: { id: "ogre", name: "Ogre", maxHp: 59 } });
    const actionId = randomUUID();
    const damage = { type: "applyDamage", id: "ogre", amount: 10 };
    const responses = await Promise.all([1, 2, 3].map(() => send(damage, undefined, actionId)));

    expect(responses.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect((await load()).state.combatants[0].hp).toBe(49);
  });

  it("accepts a retried turn, though the turn has moved on", async () => {
    await send(pip);
    await send(goblin);
    await send({ type: "startCombat" });
    const actionId = randomUUID();
    const pipsTurn = { round: 1, activeCombatantId: "pip" };
    await send({ type: "nextTurn" }, pipsTurn, actionId);
    const again = await send({ type: "nextTurn" }, pipsTurn, actionId);

    expect(again.statusCode).toBe(200);
    expect(again.json().state).toMatchObject({ activeCombatantId: "goblin", round: 1 });
  });

  it("doesn't count a refused change as made", async () => {
    await send(goblin);
    const actionId = randomUUID();
    const start = { type: "startCombat" };

    expect(
      (await send(start, { round: 1, activeCombatantId: "goblin" }, actionId)).statusCode
    ).toBe(409);
    expect((await send(start, { round: 0, activeCombatantId: null }, actionId)).json().state.round).toBe(1);
  });

  it("forgets changes older than a week", async () => {
    await send(goblin);
    await pool.query("UPDATE applied_actions SET applied_at = now() - interval '8 days'");
    await send(pip);

    const { rows } = await pool.query("SELECT count(*)::int AS count FROM applied_actions");
    expect(rows[0].count).toBe(1);
  });

  it("needs an id for every change", async () => {
    const response = await user.inject({
      method: "POST",
      url: `/encounters/${id}/actions`,
      body: { action: goblin },
    });
    expect(response.statusCode).toBe(400);
  });

  it("moves the turn even if someone dealt damage meanwhile", async () => {
    await send(pip);
    await send(goblin);
    await send({ type: "startCombat" });
    await send({ type: "applyDamage", id: "pip", amount: 5 });
    const response = await send({ type: "nextTurn" }, { round: 1, activeCombatantId: "pip" });

    expect(response.statusCode).toBe(200);
  });

  it.each([
    ["an unknown action", { type: "castFireball" }],
    ["negative damage", { type: "applyDamage", id: "goblin", amount: -5 }],
    ["an unknown condition", { type: "addCondition", id: "goblin", condition: { name: "Sleepy" } }],
    ["a missing name", { type: "addCombatant", combatant: { id: "x" } }],
  ])("rejects %s", async (_, action) => {
    expect((await send(action)).statusCode).toBe(400);
  });

  it("refuses a combatant linked to a character that doesn't exist, and saves nothing", async () => {
    const response = await send({
      type: "addCombatant",
      combatant: { id: "ghost", name: "Ghost", characterId: randomUUID() },
    });

    expect(response.statusCode).toBe(409);
    expect((await load()).version).toBe(1);
  });
});
