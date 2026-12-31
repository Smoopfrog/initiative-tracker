import { describe, expect, it } from "vitest";
import {
  encounterReducer,
  initialEncounterState,
  upNext,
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

describe("skipping downed NPCs", () => {
  /** Turn order: rogue (18), goblin (12, 0 HP), wizard (5). */
  const withDownedGoblin = () =>
    run([{ type: "applyDamage", id: "goblin", amount: 20 }], party());

  it("skips an NPC at 0 HP", () => {
    const state = run([{ type: "startCombat" }, { type: "nextTurn" }], withDownedGoblin());

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("still gives a PC at 0 HP their turn", () => {
    const state = run(
      [
        { type: "applyDamage", id: "wizard", amount: 20 },
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "nextTurn" },
      ],
      party()
    );

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("skips a downed NPC going back too", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "nextTurn" }, { type: "previousTurn" }],
      withDownedGoblin()
    );

    expect(turn(state)).toEqual([1, "rogue"]);
  });

  it("starts a new round when only downed NPCs are left in this one", () => {
    const state = run(
      [
        { type: "applyDamage", id: "wizard", amount: 20 },
        { type: "updateCombatant", id: "wizard", changes: { kind: "npc" } },
        { type: "startCombat" },
        { type: "nextTurn" },
      ],
      withDownedGoblin()
    );

    expect(turn(state)).toEqual([2, "rogue"]);
  });

  it("skips a downed NPC at the top when combat starts", () => {
    const state = run(
      [
        { type: "applyDamage", id: "rogue", amount: 20 },
        { type: "updateCombatant", id: "rogue", changes: { kind: "npc" } },
        { type: "startCombat" },
      ],
      party()
    );

    expect(turn(state)).toEqual([1, "goblin"]);
  });

  it("skips a downed NPC when the active combatant is removed", () => {
    const state = run(
      [{ type: "startCombat" }, { type: "removeCombatant", id: "rogue" }],
      withDownedGoblin()
    );

    expect(turn(state)).toEqual([1, "wizard"]);
  });

  it("gives the turn back once a downed NPC is healed", () => {
    const state = run(
      [
        { type: "heal", id: "goblin", amount: 1 },
        { type: "startCombat" },
        { type: "nextTurn" },
      ],
      withDownedGoblin()
    );

    expect(turn(state)).toEqual([1, "goblin"]);
  });

  it("still moves through turns if every combatant is a downed NPC", () => {
    const state = run([
      { type: "addCombatant", combatant: { id: "a", name: "A", initiative: 10, hp: 0, maxHp: 5 } },
      { type: "addCombatant", combatant: { id: "b", name: "B", initiative: 5, hp: 0, maxHp: 5 } },
      { type: "startCombat" },
      { type: "nextTurn" },
    ]);

    expect(turn(state)).toEqual([1, "b"]);
  });
});

describe("setInitiatives", () => {
  it("applies several initiatives and re-sorts once", () => {
    const state = run(
      [{ type: "setInitiatives", initiatives: { goblin: 20, wizard: 19 } }],
      party()
    );

    expect(order(state)).toEqual(["goblin", "wizard", "rogue"]);
  });

  it("keeps the same turn when the order changes mid-combat", () => {
    const state = run(
      [
        { type: "startCombat" },
        { type: "nextTurn" },
        { type: "setInitiatives", initiatives: { goblin: 1 } },
      ],
      party()
    );

    expect(order(state)).toEqual(["rogue", "wizard", "goblin"]);
    expect(turn(state)).toEqual([1, "goblin"]);
  });

  it("ignores unknown ids and values that aren't numbers", () => {
    const before = party();

    expect(
      encounterReducer(before, {
        type: "setInitiatives",
        initiatives: { dragon: 30, rogue: Number.NaN },
      })
    ).toBe(before);
  });

  it("returns the same state when nothing changes", () => {
    const before = party();

    expect(
      encounterReducer(before, { type: "setInitiatives", initiatives: { goblin: 12 } })
    ).toBe(before);
  });
});

describe("clearEncounter", () => {
  it("removes everyone and ends combat", () => {
    const state = run([{ type: "startCombat" }, { type: "nextTurn" }, { type: "clearEncounter" }], party());

    expect(state).toEqual(initialEncounterState);
  });

  it("returns the same state when already empty", () => {
    expect(encounterReducer(initialEncounterState, { type: "clearEncounter" })).toBe(
      initialEncounterState
    );
  });
});

describe("downedNpcsTakeTurns", () => {
  const start: EncounterState = {
    ...[
      { type: "addCombatant", combatant: { id: "a", name: "A", kind: "pc", initiative: 20 } },
      { type: "addCombatant", combatant: { id: "b", name: "B", kind: "npc", initiative: 10 } },
      { type: "applyDamage", id: "b", amount: 999 },
      { type: "startCombat" },
    ].reduce((state, action) => encounterReducer(state, action as EncounterAction), initialEncounterState),
    downedNpcsTakeTurns: true,
  };

  it("gives NPCs at 0 HP their turn, forwards and back", () => {
    const next = encounterReducer(start, { type: "nextTurn" });
    const around = encounterReducer(next, { type: "nextTurn" });

    expect(upNext(start)?.id).toBe("b");
    expect(next.activeCombatantId).toBe("b");
    expect(encounterReducer(around, { type: "previousTurn" }).activeCombatantId).toBe("b");
  });

  it("is kept when the encounter is cleared", () => {
    expect(encounterReducer(start, { type: "clearEncounter" })).toEqual({
      ...initialEncounterState,
      downedNpcsTakeTurns: true,
    });
  });
});
