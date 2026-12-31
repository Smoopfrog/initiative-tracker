import { describe, expect, it } from "vitest";
import type { CombatantChanges } from "./combatant";
import { encounterReducer, initialEncounterState, upNext, type EncounterAction } from "./encounter";
import { canPlayerDo, playerReducer, toPlayerView } from "./playerView";

const build = (...actions: EncounterAction[]) =>
  actions.reduce(encounterReducer, initialEncounterState);

const state = build(
  {
    type: "addCombatant",
    combatant: { id: "pip", characterId: "c-pip", name: "Pip", kind: "pc", initiative: 20, maxHp: 27 },
  },
  {
    type: "addCombatant",
    combatant: { id: "lyra", characterId: "c-lyra", name: "Lyra", kind: "pc", initiative: 12 },
  },
  { type: "addCombatant", combatant: { id: "extra", name: "Extra", kind: "pc", initiative: 11 } },
  {
    type: "addCombatant",
    combatant: { id: "ogre", name: "Ogre", initiative: 9, initiativeBonus: -1, ac: 11, maxHp: 59, tempHp: 3 },
  },
  { type: "applyDamage", id: "ogre", amount: 40 },
  { type: "addCondition", id: "ogre", condition: { name: "Prone" } },
  { type: "addCondition", id: "ogre", condition: { custom: true, name: "Charmed by hag", note: "secret" } },
  { type: "startCombat" }
);

describe("toPlayerView", () => {
  it("shows player characters in full, and only the outline of a monster", () => {
    const view = toPlayerView(state);

    expect(view).toMatchObject({ round: 1, activeCombatantId: "pip" });
    expect(view.combatants.slice(0, 3)).toEqual(state.combatants.slice(0, 3));
    expect(view.combatants[3]).toEqual({
      hidden: true,
      id: "ogre",
      name: "Ogre",
      kind: "npc",
      initiative: 9,
      hpStatus: "bloodied",
      conditions: [{ name: "Prone" }, { custom: true, name: "Charmed by hag" }],
    });
  });

  it("doesn't change the DM's state", () => {
    const before = structuredClone(state);
    toPlayerView(state);
    expect(state).toEqual(before);
  });

  it("hides a player's own character while the DM has it as an NPC", () => {
    const turned = encounterReducer(state, {
      type: "updateCombatant",
      id: "pip",
      changes: { kind: "npc" },
    });

    expect(toPlayerView(turned).combatants[0]).not.toHaveProperty("hp");
    expect(canPlayerDo(turned, { type: "heal", id: "pip", amount: 5 }, "c-pip")).toBe(false);
  });
});

describe("canPlayerDo", () => {
  const damage = (id: string): EncounterAction => ({ type: "applyDamage", id, amount: 5 });

  it("allows HP and conditions on their own character only", () => {
    expect(canPlayerDo(state, damage("pip"), "c-pip")).toBe(true);
    expect(canPlayerDo(state, { type: "removeCondition", id: "pip", name: "Prone" }, "c-pip")).toBe(true);

    for (const id of ["lyra", "ogre", "extra", "nobody"]) {
      expect(canPlayerDo(state, damage(id), "c-pip"), id).toBe(false);
    }
  });

  it("allows nothing until they pick a character, even on a combatant with no character", () => {
    expect(canPlayerDo(state, damage("pip"), null)).toBe(false);
    expect(canPlayerDo(state, damage("extra"), null)).toBe(false);
  });

  it("allows setting initiative for their own character, and nobody else's", () => {
    const set = (initiatives: Record<string, number>): EncounterAction => ({
      type: "setInitiatives",
      initiatives,
    });

    expect(canPlayerDo(state, set({ pip: 15 }), "c-pip")).toBe(true);
    expect(canPlayerDo(state, set({ pip: 15, ogre: 1 }), "c-pip")).toBe(false);
    expect(canPlayerDo(state, set({ lyra: 1 }), "c-pip")).toBe(false);
    expect(canPlayerDo(state, set({ pip: 15 }), null)).toBe(false);
    expect(canPlayerDo(state, set({}), "c-pip")).toBe(false);
  });

  it("leaves turns and stats to the DM", () => {
    expect(canPlayerDo(state, { type: "nextTurn" }, "c-pip")).toBe(false);
  });

  it("allows their own character's details, but not who it is or its type", () => {
    const update = (id: string, changes: CombatantChanges): EncounterAction => ({
      type: "updateCombatant",
      id,
      changes,
    });
    const details = { name: "Pippa", ac: 16, maxHp: 30, initiativeBonus: 4 };

    expect(canPlayerDo(state, update("pip", details), "c-pip")).toBe(true);
    expect(canPlayerDo(state, update("lyra", details), "c-pip")).toBe(false);
    expect(canPlayerDo(state, update("ogre", details), "c-pip")).toBe(false);
    expect(canPlayerDo(state, update("pip", { ...details, kind: "npc" }), "c-pip")).toBe(false);
    expect(canPlayerDo(state, update("pip", { characterId: "c-lyra" }), "c-pip")).toBe(false);
    expect(canPlayerDo(state, update("pip", { hp: 5 }), "c-pip")).toBe(false);
  });
});

describe("playerReducer", () => {
  const view = toPlayerView(state);

  it.each<EncounterAction>([
    { type: "applyDamage", id: "pip", amount: 5 },
    { type: "grantTempHp", id: "pip", amount: 4 },
    { type: "addCondition", id: "pip", condition: { name: "Prone" } },
    { type: "updateCombatant", id: "pip", changes: { name: "Pippa", ac: 16, maxHp: 5 } },
    // First, tied with Lyra, between her and the ogre, and last.
    ...[25, 12, 10, 3].map(
      (initiative): EncounterAction => ({ type: "setInitiatives", initiatives: { pip: initiative } })
    ),
  ])("shows what the DM's phone and the server will: $type", (action) => {
    expect(playerReducer(view, action, "c-pip")).toEqual(
      toPlayerView(encounterReducer(state, action))
    );
  });

  it("returns the same state for anything a player can't do, or that changes nothing", () => {
    const actions: EncounterAction[] = [
      { type: "applyDamage", id: "ogre", amount: 5 },
      { type: "applyDamage", id: "lyra", amount: 5 },
      { type: "nextTurn" },
      { type: "setInitiatives", initiatives: { ogre: 1 } },
      { type: "setInitiatives", initiatives: { pip: 20 } }, // already 20
      { type: "heal", id: "pip", amount: 5 }, // already at full HP
    ];

    for (const action of actions) {
      expect(playerReducer(view, action, "c-pip"), action.type).toBe(view);
    }
  });
});

describe("upNext", () => {
  const nextId = (...actions: EncounterAction[]) =>
    upNext(toPlayerView(actions.reduce(encounterReducer, state)))?.id;
  const next: EncounterAction = { type: "nextTurn" };

  it("is whoever comes after the current turn, wrapping to the next round", () => {
    expect(nextId()).toBe("lyra");
    expect(nextId(next, next, next)).toBe("pip");
  });

  it("agrees with the next turn button, for the DM and for players", () => {
    let current = encounterReducer(state, { type: "applyDamage", id: "ogre", amount: 100 });
    current = encounterReducer(current, { type: "applyDamage", id: "lyra", amount: 100 });

    for (let turn = 0; turn < 8; turn++) {
      const after = encounterReducer(current, next);

      expect(upNext(current)?.id).toBe(after.activeCombatantId);
      expect(upNext(toPlayerView(current))?.id).toBe(after.activeCombatantId);
      current = after;
    }
  });

  it("is nobody before combat, or when no one else is left", () => {
    expect(nextId({ type: "endCombat" })).toBeUndefined();
    expect(
      nextId(
        { type: "removeCombatant", id: "lyra" },
        { type: "removeCombatant", id: "extra" },
        { type: "applyDamage", id: "ogre", amount: 100 }
      )
    ).toBeUndefined();
  });
});
