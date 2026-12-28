import {
  encounterReducer,
  initialEncounterState,
  initialRosterState,
  partyNotInEncounter,
  rosterReducer,
  type Character,
} from "@initiative/shared";
import { describe, expect, it } from "vitest";
import { createDemo } from "./demoEncounter";

const load = (library: Character[] = []) => {
  let nextId = 1;
  const demo = createDemo(library, () => `new-${nextId++}`);
  return {
    characters: demo.roster.reduce(rosterReducer, { ...initialRosterState, characters: library })
      .characters,
    combatants: demo.encounter.reduce(encounterReducer, initialEncounterState).combatants,
  };
};

const names = (list: { name: string; kind: string }[], kind: string) =>
  list.filter((c) => c.kind === kind).map((c) => c.name);

describe("createDemo", () => {
  it("fills the library with the party and NPCs", () => {
    const { characters } = load();

    expect(names(characters, "pc")).toEqual(["Lyra", "Pip", "Thorin"]);
    expect(names(characters, "npc")).toEqual(["Goblin", "Goblin Boss"]);
  });

  it("links the party in the fight to the library, so players can pick them", () => {
    const { characters, combatants } = load();

    expect(names(combatants, "pc")).toEqual(["Pip", "Thorin", "Lyra"]);
    expect(partyNotInEncounter(characters, combatants)).toEqual([]);
  });

  it("doesn't save anyone twice when it's loaded again", () => {
    const { characters } = load();
    const again = load(characters);

    expect(again.characters).toEqual(characters);
    expect(partyNotInEncounter(characters, again.combatants)).toEqual([]);
  });

  it("leaves a character of the same name as the DM saved them", () => {
    const pip: Character = {
      id: "mine",
      kind: "pc",
      name: "pip",
      ac: 20,
      maxHp: 99,
      initiativeBonus: 0,
    };
    const { characters, combatants } = load([pip]);

    expect(characters).toContainEqual(pip);
    expect(names(characters, "pc")).toHaveLength(3);
    expect(combatants.find((c) => c.name === "Pip")?.characterId).toBe("mine");
  });
});
