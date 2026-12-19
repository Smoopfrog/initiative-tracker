import { describe, expect, it } from "vitest";
import {
  encounterReducer,
  initialEncounterState,
  type EncounterAction,
  type EncounterState,
} from "./encounter";

const run = (actions: EncounterAction[], state = initialEncounterState) =>
  actions.reduce(encounterReducer, state);

const add = (
  id: string,
  initiative: number,
  kind: "pc" | "npc" = "pc"
): EncounterAction => ({
  type: "addCombatant",
  combatant: { id, name: id, initiative, kind, hp: 20 },
});

/** Party in turn order: rogue (18), goblin (12), wizard (5). */
const party = () =>
  run([add("wizard", 5), add("rogue", 18), add("goblin", 12, "npc")]);

const order = (state: EncounterState) => state.combatants.map((c) => c.id);
const turn = (state: EncounterState) => [state.round, state.activeCombatantId];

describe("adding and removing combatants", () => {
  it("keeps combatants in turn order", () => {
    expect(order(party())).toEqual(["rogue", "goblin", "wizard"]);
  });

  it("ignores a combatant whose id is already used", () => {
    const state = party();

    expect(encounterReducer(state, add("rogue", 1))).toBe(state);
  });

  it("removes a combatant", () => {
    const state = run([{ type: "removeCombatant", id: "goblin" }], party());

    expect(order(state)).toEqual(["rogue", "wizard"]);
  });

  it("returns the same state for an unknown id", () => {
    const state = party();

    expect(encounterReducer(state, { type: "removeCombatant", id: "nope" })).toBe(
      state
    );
    expect(
      encounterReducer(state, { type: "applyDamage", id: "nope", amount: 5 })
    ).toBe(state);
  });

  it("does not change the previous state", () => {
    const before = party();
    const snapshot = structuredClone(before);

    run(
      [
        { type: "startCombat" },
        { type: "applyDamage", id: "rogue", amount: 5 },
        { type: "updateCombatant", id: "wizard", changes: { initiative: 25 } },
        { type: "removeCombatant", id: "goblin" },
      ],
      before
    );

    expect(before).toEqual(snapshot);
  });
});

describe("editing combatants", () => {
  it("re-sorts when initiative changes", () => {
    const state = run(
      [{ type: "updateCombatant", id: "wizard", changes: { initiative: 20 } }],
      party()
    );

    expect(order(state)).toEqual(["wizard", "rogue", "goblin"]);
  });

  it("keeps the same active combatant after a re-sort", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "updateCombatant", id: "wizard", changes: { initiative: 20 } },
      ],
      party()
    );

    expect(state.activeCombatantId).toBe("rogue");
  });

  it("applies damage, healing, and temp HP", () => {
    const state = run(
      [
        { type: "grantTempHp", id: "rogue", amount: 5 },
        { type: "applyDamage", id: "rogue", amount: 8 },
        { type: "heal", id: "rogue", amount: 2 },
      ],
      party()
    );

    expect(state.combatants[0]).toMatchObject({ hp: 19, tempHp: 0 });
  });

  it("adds and removes conditions", () => {
    const withCondition = run(
      [{ type: "addCondition", id: "goblin", condition: { name: "Prone" } }],
      party()
    );
    const goblin = (s: EncounterState) => s.combatants.find((c) => c.id === "goblin");

    expect(goblin(withCondition)?.conditions).toEqual([{ name: "Prone" }]);

    const cleared = run(
      [{ type: "removeCondition", id: "goblin", name: "Prone" }],
      withCondition
    );

    expect(goblin(cleared)?.conditions).toEqual([]);
  });
});

describe("turns and rounds", () => {
  it("starts combat at round 1 with the top of the order", () => {
    expect(turn(run([{ type: "startCombat" }], party()))).toEqual([1, "rogue"]);
  });

  it("can't start combat with nobody in it", () => {
    expect(encounterReducer(initialEncounterState, { type: "startCombat" })).toBe(
      initialEncounterState
    );
  });

  it("ignores turn changes before combat starts", () => {
    const state = party();

    expect(encounterReducer(state, { type: "nextTurn" })).toBe(state);
    expect(encounterReducer(state, { type: "previousTurn" })).toBe(state);
  });

  it("moves to the next combatant", () => {
    const state = run([{ type: "startCombat" }, { type: "nextTurn" }], party());

    expect(turn(state)).toEqual([1, "goblin"]);
  });

  it("starts a new round after the last combatant", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "nextTurn" },
        { type: "nextTurn" },
      ],
      party()
    );

    expect(turn(state)).toEqual([2, "rogue"]);
  });

  it("goes back a turn", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "nextTurn" }, { type: "previousTurn" }],
      party()
    );

    expect(turn(state)).toEqual([1, "rogue"]);
  });

  it("goes back into the previous round", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "nextTurn" },
        { type: "nextTurn" },
        { type: "previousTurn" },
      ],
      party()
    );

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("can't go back before the first turn", () => {
    const started = run([{ type: "startCombat" }], party());

    expect(encounterReducer(started, { type: "previousTurn" })).toBe(started);
  });

  it("ends combat", () => {
    const state = run([{ type: "startCombat" }, { type: "endCombat" }], party());

    expect(turn(state)).toEqual([0, null]);
    expect(order(state)).toEqual(["rogue", "goblin", "wizard"]);
  });

  it("keeps the turn when a combatant joins mid-combat", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "nextTurn" }, add("ogre", 20, "npc")],
      party()
    );

    expect(order(state)).toEqual(["ogre", "rogue", "goblin", "wizard"]);
    expect(turn(state)).toEqual([1, "goblin"]);
  });
});

describe("removing combatants during combat", () => {
  it("passes the turn to the next combatant when the active one is removed", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "removeCombatant", id: "goblin" },
      ],
      party()
    );

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("starts a new round when the last combatant in order is removed on their turn", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "nextTurn" },
        { type: "removeCombatant", id: "wizard" },
      ],
      party()
    );

    expect(turn(state)).toEqual([2, "rogue"]);
  });

  it("keeps the turn when someone else is removed", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "removeCombatant", id: "wizard" }],
      party()
    );

    expect(turn(state)).toEqual([1, "rogue"]);
  });

  it("ends combat when everyone is removed", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "removeCombatant", id: "rogue" },
        { type: "removeCombatant", id: "goblin" },
        { type: "removeCombatant", id: "wizard" },
      ],
      party()
    );

    expect(turn(state)).toEqual([0, null]);
  });
});

describe("clearNpcs", () => {
  it("removes NPCs and keeps the party", () => {
    const state = run([{ type: "clearNpcs" }], party());

    expect(order(state)).toEqual(["rogue", "wizard"]);
  });

  it("passes the turn on if it was an NPC's turn", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "nextTurn" }, { type: "clearNpcs" }],
      party()
    );

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("returns the same state when there are no NPCs", () => {
    const state = run([{ type: "clearNpcs" }], party());

    expect(encounterReducer(state, { type: "clearNpcs" })).toBe(state);
  });
});
