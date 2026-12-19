import { describe, expect, it } from "vitest";
import {
  addCondition,
  createCombatant,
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
      addCondition(goblin(), { name: "Exhaustion", level: 9 }).conditions[0].level
    ).toBe(6);
    expect(
      addCondition(goblin(), { name: "Exhaustion", level: 0 }).conditions[0].level
    ).toBe(1);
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
