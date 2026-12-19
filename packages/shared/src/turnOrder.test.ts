import { describe, expect, it } from "vitest";
import { createCombatant, type NewCombatant } from "./combatant";
import { sortByTurnOrder } from "./turnOrder";

const make = (input: Omit<NewCombatant, "name"> & { name?: string }) =>
  createCombatant({ name: input.id, ...input });

const ids = (combatants: { id: string }[]) => combatants.map((c) => c.id);

describe("sortByTurnOrder", () => {
  it("puts the highest initiative first", () => {
    const sorted = sortByTurnOrder([
      make({ id: "a", initiative: 5 }),
      make({ id: "b", initiative: 18 }),
      make({ id: "c", initiative: 12 }),
    ]);

    expect(ids(sorted)).toEqual(["b", "c", "a"]);
  });

  it("breaks ties with the higher initiative bonus", () => {
    const sorted = sortByTurnOrder([
      make({ id: "a", initiative: 15, initiativeBonus: 1 }),
      make({ id: "b", initiative: 15, initiativeBonus: 4 }),
    ]);

    expect(ids(sorted)).toEqual(["b", "a"]);
  });

  it("puts player characters before NPCs when still tied", () => {
    const sorted = sortByTurnOrder([
      make({ id: "goblin", initiative: 15, kind: "npc" }),
      make({ id: "rogue", initiative: 15, kind: "pc" }),
    ]);

    expect(ids(sorted)).toEqual(["rogue", "goblin"]);
  });

  it("falls back to name, then id, so the order never changes", () => {
    const sorted = sortByTurnOrder([
      make({ id: "2", name: "Goblin" }),
      make({ id: "3", name: "Bandit" }),
      make({ id: "1", name: "Goblin" }),
    ]);

    expect(ids(sorted)).toEqual(["3", "1", "2"]);
  });

  it("does not change the array it was given", () => {
    const input = [make({ id: "a", initiative: 1 }), make({ id: "b", initiative: 2 })];

    sortByTurnOrder(input);

    expect(ids(input)).toEqual(["a", "b"]);
  });
});
