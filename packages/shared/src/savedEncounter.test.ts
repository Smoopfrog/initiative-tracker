import { describe, expect, it } from "vitest";
import { encounterReducer, initialEncounterState, type EncounterAction } from "./encounter";
import {
  deserializeEncounter,
  parseSavedEncounter,
  serializeEncounter,
  type LoadResult,
} from "./savedEncounter";

const run = (actions: EncounterAction[]) => actions.reduce(encounterReducer, initialEncounterState);

/** A mid-combat encounter using every kind of data that gets saved. */
const encounter = () =>
  run([
    {
      type: "addCombatant",
      combatant: { id: "pip", name: "Pip", kind: "pc", initiative: 20, initiativeBonus: 4, ac: 15, maxHp: 27 },
    },
    {
      type: "addCombatant",
      combatant: { id: "ogre", name: "Ogre", initiative: 8, initiativeBonus: -1, ac: 11, maxHp: 59 },
    },
    { type: "applyDamage", id: "ogre", amount: 12 },
    { type: "grantTempHp", id: "pip", amount: 5 },
    { type: "addCondition", id: "pip", condition: { name: "Exhaustion", level: 2 } },
    { type: "addCondition", id: "ogre", condition: { custom: true, name: "Hunter's Mark", note: "from Pip" } },
    { type: "startCombat" },
    { type: "nextTurn" },
  ]);

const saved = (encounterData: unknown) => ({ version: 1, encounter: encounterData });

/** Unwraps a successful load, failing the test otherwise. */
const loaded = (result: LoadResult) => {
  if (!result.ok) throw new Error(`Expected a successful load: ${result.error}`);
  return result;
};

describe("saving and loading", () => {
  it("gets back exactly what was saved", () => {
    const state = encounter();
    const result = loaded(deserializeEncounter(serializeEncounter(state)));

    expect(result.state).toEqual(state);
    expect(result.skippedCombatants).toBe(0);
  });

  it("round-trips an empty encounter", () => {
    expect(loaded(deserializeEncounter(serializeEncounter(initialEncounterState))).state).toEqual(
      initialEncounterState
    );
  });
});

describe("rejecting data it can't read", () => {
  it.each([
    ["text that isn't JSON", "{not json"],
    ["a non-object", "42"],
    ["an unknown version", JSON.stringify({ version: 99, encounter: { combatants: [] } })],
    ["a missing combatant list", JSON.stringify({ version: 1, encounter: {} })],
  ])("rejects %s", (_, text) => {
    expect(deserializeEncounter(text).ok).toBe(false);
  });
});

describe("repairing damaged data", () => {
  it("skips combatants with no id or name, and repeated ids", () => {
    const result = loaded(
      parseSavedEncounter(
        saved({
          combatants: [
            { id: "a", name: "A" },
            { name: "No id" },
            { id: "b", name: "  " },
            "not an object",
            { id: "a", name: "Repeat" },
          ],
        })
      )
    );

    expect(result.state.combatants.map((c) => c.name)).toEqual(["A"]);
    expect(result.skippedCombatants).toBe(4);
  });

  it("fills in missing or invalid numbers and keeps HP in range", () => {
    const [combatant] = loaded(
      parseSavedEncounter(
        saved({ combatants: [{ id: "a", name: "A", ac: "high", hp: 500, maxHp: 20, kind: "dragon" }] })
      )
    ).state.combatants;

    expect(combatant).toMatchObject({ kind: "npc", ac: 10, hp: 20, maxHp: 20, initiative: 0 });
  });

  it("drops unknown conditions and tidies the rest", () => {
    const [combatant] = loaded(
      parseSavedEncounter(
        saved({
          combatants: [
            {
              id: "a",
              name: "A",
              conditions: [
                { name: "Sleepy" },
                { name: "Prone", level: 4 },
                { name: "Prone" },
                { name: "Exhaustion", level: 99 },
                { custom: true, name: "  Blessed ", note: 7 },
                null,
              ],
            },
          ],
        })
      )
    ).state.combatants;

    expect(combatant.conditions).toEqual([
      { name: "Prone" },
      { name: "Exhaustion", level: 6 },
      { custom: true, name: "Blessed" },
    ]);
  });

  it("puts combatants back in turn order", () => {
    const result = loaded(
      parseSavedEncounter(
        saved({
          combatants: [
            { id: "slow", name: "Slow", initiative: 2 },
            { id: "fast", name: "Fast", initiative: 19 },
          ],
        })
      )
    );

    expect(result.state.combatants.map((c) => c.id)).toEqual(["fast", "slow"]);
  });

  it("ends combat if the active combatant is missing", () => {
    const result = loaded(
      parseSavedEncounter(
        saved({ combatants: [{ id: "a", name: "A" }], round: 3, activeCombatantId: "gone" })
      )
    );

    expect(result.state).toMatchObject({ round: 0, activeCombatantId: null });
  });

  it("ignores an active combatant when combat hasn't started", () => {
    const result = loaded(
      parseSavedEncounter(saved({ combatants: [{ id: "a", name: "A" }], round: 0, activeCombatantId: "a" }))
    );

    expect(result.state.activeCombatantId).toBeNull();
  });
});
