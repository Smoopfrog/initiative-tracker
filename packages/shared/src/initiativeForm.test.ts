import { describe, expect, it } from "vitest";
import { createCombatant } from "./combatant";
import { initiativeEntryOrder, parseInitiatives } from "./initiativeForm";

const combatants = [
  createCombatant({ id: "g10", name: "Goblin 10", initiative: 22 }),
  createCombatant({ id: "pip", name: "Pip", kind: "pc", initiative: 3 }),
  createCombatant({ id: "g2", name: "Goblin 2", initiative: 5 }),
  createCombatant({ id: "lyra", name: "Lyra", kind: "pc", initiative: 1 }),
];

describe("initiativeEntryOrder", () => {
  it("lists player characters first, then by name, counting numbers properly", () => {
    expect(initiativeEntryOrder(combatants).map((c) => c.id)).toEqual(["lyra", "pip", "g2", "g10"]);
  });

  it("stays the same when initiatives change", () => {
    const changed = combatants.map((c) => ({ ...c, initiative: -c.initiative })).reverse();

    expect(initiativeEntryOrder(changed).map((c) => c.id)).toEqual(["lyra", "pip", "g2", "g10"]);
  });
});

describe("parseInitiatives", () => {
  it("leaves out empty boxes, so those combatants keep their number", () => {
    expect(parseInitiatives(combatants, { pip: " 17 ", lyra: "-1", g2: "  " })).toEqual({
      ok: true,
      initiatives: { pip: 17, lyra: -1 },
    });
  });

  it("keeps a typed 0", () => {
    expect(parseInitiatives(combatants, { pip: "0" })).toEqual({ ok: true, initiatives: { pip: 0 } });
  });

  it("reports every box that isn't a whole number", () => {
    expect(parseInitiatives(combatants, { pip: "12", lyra: "1.5", g2: "abc" })).toEqual({
      ok: false,
      errors: { lyra: "Enter a whole number", g2: "Enter a whole number" },
    });
  });

  it("catches a typo the API would turn down", () => {
    expect(parseInitiatives(combatants, { pip: "1415", lyra: "-1001", g2: "1000" })).toEqual({
      ok: false,
      errors: { pip: "That number is too big", lyra: "That number is too big" },
    });
  });

  it("ignores text for someone who has left the encounter", () => {
    expect(parseInitiatives(combatants, { gone: "abc", pip: "12" })).toEqual({
      ok: true,
      initiatives: { pip: 12 },
    });
  });
});
