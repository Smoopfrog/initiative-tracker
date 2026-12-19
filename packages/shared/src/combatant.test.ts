import { describe, expect, it } from "vitest";
import {
  addCondition,
  createCombatant,
  customConditionSuggestions,
  removeCondition,
  updateCombatant,
} from "./combatant";

const goblin = () =>
  createCombatant({ id: "goblin", name: "Goblin", hp: 7, ac: 15 });

describe("createCombatant", () => {
  it("fills in defaults", () => {
    expect(createCombatant({ id: "a", name: "Aria" })).toEqual({
      id: "a",
      name: "Aria",
      kind: "npc",
      initiative: 0,
      initiativeBonus: 0,
      ac: 10,
      hp: 10,
      maxHp: 10,
      tempHp: 0,
      conditions: [],
    });
  });

  it("uses hp as max HP when max HP is missing", () => {
    expect(goblin()).toMatchObject({ hp: 7, maxHp: 7 });
  });

  it("starts at full HP when only max HP is given", () => {
    expect(createCombatant({ id: "a", name: "A", maxHp: 30 })).toMatchObject({
      hp: 30,
      maxHp: 30,
    });
  });

  it("fixes invalid numbers", () => {
    const combatant = createCombatant({
      id: "a",
      name: "A",
      hp: 50,
      maxHp: 20,
      ac: -3,
      tempHp: -5,
      initiative: 12.7,
    });

    expect(combatant).toMatchObject({
      hp: 20,
      maxHp: 20,
      ac: 0,
      tempHp: 0,
      initiative: 12,
    });
  });

  it("keeps max HP at least 1", () => {
    expect(createCombatant({ id: "a", name: "A", maxHp: 0 }).maxHp).toBe(1);
  });
});

describe("updateCombatant", () => {
  it("applies changes", () => {
    expect(updateCombatant(goblin(), { name: "Goblin Boss", ac: 17 })).toMatchObject(
      { name: "Goblin Boss", ac: 17 }
    );
  });

  it("ignores NaN so the old value is kept", () => {
    expect(updateCombatant(goblin(), { ac: Number.NaN }).ac).toBe(15);
  });

  it("lowers HP when max HP drops below it", () => {
    expect(updateCombatant(goblin(), { maxHp: 4 })).toMatchObject({
      hp: 4,
      maxHp: 4,
    });
  });

  it("does not let id or conditions be changed", () => {
    const changes = { id: "other", conditions: [{ name: "Prone" }] };
    const updated = updateCombatant(goblin(), changes as never);

    expect(updated.id).toBe("goblin");
    expect(updated.conditions).toEqual([]);
  });
});

describe("conditions", () => {
  it("adds a condition", () => {
    expect(addCondition(goblin(), { name: "Prone" }).conditions).toEqual([
      { name: "Prone" },
    ]);
  });

  it("ignores a condition the combatant already has", () => {
    const prone = addCondition(goblin(), { name: "Prone" });

    expect(addCondition(prone, { name: "Prone" })).toBe(prone);
  });

  it("drops levels on conditions that don't have them", () => {
    expect(
      addCondition(goblin(), { name: "Prone", level: 3 }).conditions
    ).toEqual([{ name: "Prone" }]);
  });

  it("starts Exhaustion at level 1", () => {
    expect(addCondition(goblin(), { name: "Exhaustion" }).conditions).toEqual([
      { name: "Exhaustion", level: 1 },
    ]);
  });

  it("changes the Exhaustion level instead of adding it twice", () => {
    const tired = addCondition(goblin(), { name: "Exhaustion", level: 1 });

    expect(addCondition(tired, { name: "Exhaustion", level: 3 }).conditions).toEqual(
      [{ name: "Exhaustion", level: 3 }]
    );
  });

  it("keeps Exhaustion between 1 and 6", () => {
    expect(
      addCondition(goblin(), { name: "Exhaustion", level: 9 }).conditions[0]
    ).toEqual({ name: "Exhaustion", level: 6 });
    expect(
      addCondition(goblin(), { name: "Exhaustion", level: 0 }).conditions[0]
    ).toEqual({ name: "Exhaustion", level: 1 });
  });

  it("removes a condition", () => {
    const prone = addCondition(goblin(), { name: "Prone" });

    expect(removeCondition(prone, "Prone").conditions).toEqual([]);
  });

  it("returns the same object when removing a missing condition", () => {
    const combatant = goblin();

    expect(removeCondition(combatant, "Prone")).toBe(combatant);
  });
});

describe("custom conditions", () => {
  it("adds a custom condition with a note", () => {
    expect(
      addCondition(goblin(), { custom: true, name: "Hunter's Mark", note: "from Pip" }).conditions
    ).toEqual([{ custom: true, name: "Hunter's Mark", note: "from Pip" }]);
  });

  it("tidies spaces and drops an empty note", () => {
    expect(
      addCondition(goblin(), { custom: true, name: "  Blessed   by  Lyra ", note: "   " })
        .conditions
    ).toEqual([{ custom: true, name: "Blessed by Lyra" }]);
  });

  it("caps the name and note length", () => {
    const [condition] = addCondition(goblin(), {
      custom: true,
      name: "x".repeat(50),
      note: "y".repeat(100),
    }).conditions;

    expect(condition).toEqual({ custom: true, name: "x".repeat(30), note: "y".repeat(60) });
  });

  it("ignores a custom condition with no name", () => {
    const combatant = goblin();

    expect(addCondition(combatant, { custom: true, name: "   " })).toBe(combatant);
  });

  it("turns a custom condition named after a standard one into the standard one", () => {
    expect(addCondition(goblin(), { custom: true, name: "prone" }).conditions).toEqual([
      { name: "Prone" },
    ]);
  });

  it("treats names that differ only in capitals as the same condition", () => {
    const blessed = addCondition(goblin(), { custom: true, name: "Blessed" });

    expect(addCondition(blessed, { custom: true, name: "blessed" })).toBe(blessed);
  });

  it("updates the note instead of adding it twice", () => {
    const blessed = addCondition(goblin(), { custom: true, name: "Blessed", note: "1 min" });

    expect(
      addCondition(blessed, { custom: true, name: "Blessed", note: "from Lyra" }).conditions
    ).toEqual([{ custom: true, name: "Blessed", note: "from Lyra" }]);
  });

  it("removes a custom condition, ignoring capitals", () => {
    const blessed = addCondition(goblin(), { custom: true, name: "Blessed" });

    expect(removeCondition(blessed, "BLESSED").conditions).toEqual([]);
  });
});

describe("customConditionSuggestions", () => {
  const withConditions = (id: string, names: string[]) =>
    names.reduce(
      (combatant, name) => addCondition(combatant, { custom: true, name }),
      createCombatant({ id, name: id })
    );

  it("lists each custom condition in the encounter once, sorted by name", () => {
    const combatants = [
      withConditions("a", ["Hasted", "blessed"]),
      withConditions("b", ["Blessed"]),
      addCondition(goblin(), { name: "Prone" }),
    ];

    expect(customConditionSuggestions(combatants).map((c) => c.name)).toEqual([
      "blessed",
      "Hasted",
    ]);
  });

  it("leaves out ones the target already has", () => {
    const a = withConditions("a", ["Blessed", "Hasted"]);
    const b = withConditions("b", ["Blessed"]);

    expect(customConditionSuggestions([a, b], b).map((c) => c.name)).toEqual(["Hasted"]);
  });
});
