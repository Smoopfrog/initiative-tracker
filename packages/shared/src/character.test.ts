import { describe, expect, it } from "vitest";
import {
  combatantFromCharacter,
  combatantsFromNpc,
  initialRosterState,
  parseCharacterForm,
  partyMemberFor,
  partyNotInEncounter,
  rosterReducer,
  type Character,
  type RosterAction,
} from "./character";
import { createCombatant } from "./combatant";

const run = (actions: RosterAction[]) => actions.reduce(rosterReducer, initialRosterState);

const pip: Character = { id: "pip", kind: "pc", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };
const thorin: Character = { id: "thorin", kind: "pc", name: "Thorin", ac: 18, maxHp: 44, initiativeBonus: 0 };
const goblin: Character = { id: "goblin", kind: "npc", name: "Goblin", ac: 15, maxHp: 7, initiativeBonus: 2 };

describe("rosterReducer", () => {
  it("adds characters, sorted by name ignoring capitals", () => {
    const state = run([
      { type: "addCharacter", character: thorin },
      { type: "addCharacter", character: { ...pip, name: "pip" } },
    ]);

    expect(state.characters.map((c) => c.name)).toEqual(["pip", "Thorin"]);
  });

  it("ignores a repeated id or an empty name", () => {
    const state = run([{ type: "addCharacter", character: pip }]);

    expect(rosterReducer(state, { type: "addCharacter", character: pip })).toBe(state);
    expect(
      rosterReducer(state, { type: "addCharacter", character: { ...thorin, name: "  " } })
    ).toBe(state);
  });

  it("keeps numbers valid", () => {
    const [character] = run([
      { type: "addCharacter", character: { ...pip, ac: -3, maxHp: 0, initiativeBonus: 2.7 } },
    ]).characters;

    expect(character).toMatchObject({ ac: 0, maxHp: 1, initiativeBonus: 2 });
  });

  it("updates a character, ignoring bad numbers and an empty name", () => {
    const state = run([{ type: "addCharacter", character: pip }]);

    expect(
      rosterReducer(state, { type: "updateCharacter", id: "pip", changes: { ac: 16, maxHp: NaN } })
        .characters[0]
    ).toMatchObject({ ac: 16, maxHp: 27 });
    expect(rosterReducer(state, { type: "updateCharacter", id: "pip", changes: { name: "" } })).toBe(
      state
    );
  });

  it("never changes a saved character's kind", () => {
    const state = run([{ type: "addCharacter", character: pip }]);
    const changes = { kind: "npc", ac: 16 } as object;

    expect(rosterReducer(state, { type: "updateCharacter", id: "pip", changes }).characters[0]).toEqual({
      ...pip,
      ac: 16,
    });
  });

  it("removes a character", () => {
    const state = run([
      { type: "addCharacter", character: pip },
      { type: "removeCharacter", id: "pip" },
    ]);

    expect(state.characters).toEqual([]);
  });

  it("returns the same state for unknown ids", () => {
    const state = run([{ type: "addCharacter", character: pip }]);

    expect(rosterReducer(state, { type: "removeCharacter", id: "nobody" })).toBe(state);
    expect(rosterReducer(state, { type: "updateCharacter", id: "nobody", changes: { ac: 1 } })).toBe(
      state
    );
  });
});

describe("adding the party to an encounter", () => {
  it("makes a full-HP player character linked to the roster", () => {
    expect(combatantFromCharacter(pip, "c1")).toEqual({
      id: "c1",
      characterId: "pip",
      name: "Pip",
      kind: "pc",
      initiative: 0,
      initiativeBonus: 4,
      ac: 15,
      maxHp: 27,
      hp: 27,
    });
  });

  it("skips NPCs and characters already in the encounter", () => {
    const combatants = [
      createCombatant(combatantFromCharacter(pip, "c1")),
      createCombatant({ id: "goblin", name: "Goblin" }),
    ];

    expect(partyNotInEncounter([pip, thorin, goblin], combatants)).toEqual([thorin]);
  });
});

describe("adding a saved NPC to an encounter", () => {
  const names = (count: number, ...taken: string[]) =>
    combatantsFromNpc(
      goblin,
      Array.from({ length: count }, (_, i) => `g${i}`),
      taken.map((name) => ({ name }))
    ).map((c) => c.name);

  it("makes full-HP NPCs that each roll their own initiative", () => {
    const rolls = [0.5, 0];
    const added = combatantsFromNpc(goblin, ["a", "b"], [], () => rolls.shift()!);

    expect(added).toEqual([
      { id: "a", name: "Goblin 1", kind: "npc", initiative: 13, initiativeBonus: 2, ac: 15, maxHp: 7, hp: 7 },
      { id: "b", name: "Goblin 2", kind: "npc", initiative: 3, initiativeBonus: 2, ac: 15, maxHp: 7, hp: 7 },
    ]);
  });

  it("gives them names that can be told apart", () => {
    expect(names(1)).toEqual(["Goblin"]);
    expect(names(1, "Goblin")).toEqual(["Goblin 2"]);
    expect(names(2, "goblin 1", "Goblin 4")).toEqual(["Goblin 5", "Goblin 6"]);
    expect(names(1, "Goblin Boss", "Hobgoblin 3")).toEqual(["Goblin"]);
  });
});

describe("parseCharacterForm", () => {
  it("parses a valid form", () => {
    expect(parseCharacterForm({ name: " Pip ", initiativeBonus: "+4", ac: "15", maxHp: "27" })).toEqual({
      ok: true,
      values: { name: "Pip", initiativeBonus: 4, ac: 15, maxHp: 27 },
    });
  });

  it("returns only the errors that apply", () => {
    expect(parseCharacterForm({ name: "", initiativeBonus: "", ac: "x", maxHp: "0" })).toEqual({
      ok: false,
      errors: { name: "Enter a name", ac: "Enter a whole number", maxHp: "Must be at least 1" },
    });
  });
});

describe("partyMemberFor", () => {
  const mira = createCombatant({
    id: "m",
    name: "Mira",
    kind: "pc",
    ac: 14,
    maxHp: 30,
    hp: 3,
    initiativeBonus: 2,
  });
  const saved = { id: "c1", kind: "pc", name: "mira", ac: 16, maxHp: 40, initiativeBonus: 1 } as const;

  it("makes a new character with the combatant's full stats", () => {
    expect(partyMemberFor(mira, [], [mira], "new")).toEqual({
      isNew: true,
      character: { id: "new", kind: "pc", name: "Mira", ac: 14, maxHp: 30, initiativeBonus: 2 },
    });
  });

  it("reuses a party member with the same name instead of making a second one", () => {
    expect(partyMemberFor(mira, [saved], [mira], "new")).toEqual({ isNew: false, character: saved });
  });

  it("doesn't reuse an NPC, or someone who's already in the encounter", () => {
    const other = createCombatant({ id: "o", name: "Mira", kind: "pc", characterId: "c1" });

    expect(partyMemberFor(mira, [{ ...saved, kind: "npc" }], [mira], "new").isNew).toBe(true);
    expect(partyMemberFor(mira, [saved], [mira, other], "new").isNew).toBe(true);
  });
});

describe("a player's own character in the DM's library", () => {
  const state = rosterReducer(initialRosterState, {
    type: "addCharacter",
    character: { id: "mira", kind: "pc", name: "Mira", ac: 14, maxHp: 30, initiativeBonus: 2, player: "sam" },
  });

  it("remembers whose it is, and can't be changed or removed", () => {
    expect(state.characters[0].player).toBe("sam");
    expect(rosterReducer(state, { type: "updateCharacter", id: "mira", changes: { ac: 1 } })).toBe(state);
    expect(rosterReducer(state, { type: "removeCharacter", id: "mira" })).toBe(state);
  });
});
