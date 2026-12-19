import { describe, expect, it } from "vitest";
import { createCombatant } from "./combatant";
import {
  describeInitiativeRoll,
  rollDie,
  rollInitiative,
  rollNpcInitiatives,
  type RandomSource,
} from "./dice";

/** A random source that returns these values in order, then repeats. */
const sequence =
  (...values: number[]): RandomSource =>
  () => {
    const value = values[0];
    values.push(values.shift()!);
    return value;
  };

/** The random value that makes a d20 land on `face`. */
const d20 = (face: number) => (face - 1) / 20;

describe("rollDie", () => {
  it("covers the full range from 1 to the number of sides", () => {
    expect(rollDie(20, () => 0)).toBe(1);
    expect(rollDie(20, () => 0.999999)).toBe(20);
    expect(rollDie(6, () => 0.5)).toBe(4);
  });

  it("never goes above the number of sides, even if random returns 1", () => {
    expect(rollDie(20, () => 1)).toBe(20);
  });

  it("gives every face an equal share", () => {
    const faces = Array.from({ length: 20 }, (_, i) => rollDie(20, () => i / 20));

    expect(faces).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
});

describe("rollInitiative", () => {
  it("adds the bonus to a d20", () => {
    expect(rollInitiative(3, () => d20(14))).toEqual({ roll: 14, bonus: 3, total: 17 });
  });

  it("handles negative bonuses", () => {
    expect(rollInitiative(-2, () => d20(1))).toEqual({ roll: 1, bonus: -2, total: -1 });
  });

  it("treats a bonus that isn't a number as 0", () => {
    expect(rollInitiative(Number.NaN, () => d20(10)).total).toBe(10);
  });
});

describe("rollNpcInitiatives", () => {
  it("rolls for each NPC with their own bonus and skips player characters", () => {
    const combatants = [
      createCombatant({ id: "pip", name: "Pip", kind: "pc", initiativeBonus: 4 }),
      createCombatant({ id: "goblin", name: "Goblin", initiativeBonus: 2 }),
      createCombatant({ id: "ogre", name: "Ogre", initiativeBonus: -1 }),
    ];

    expect(rollNpcInitiatives(combatants, sequence(d20(10), d20(15)))).toEqual({
      goblin: 12,
      ogre: 14,
    });
  });
});

describe("describeInitiativeRoll", () => {
  it("shows the math", () => {
    expect(describeInitiativeRoll({ roll: 14, bonus: 2, total: 16 })).toBe("14 + 2 = 16");
    expect(describeInitiativeRoll({ roll: 3, bonus: -1, total: 2 })).toBe("3 − 1 = 2");
  });

  it("shows just the total with no bonus", () => {
    expect(describeInitiativeRoll({ roll: 17, bonus: 0, total: 17 })).toBe("17");
  });
});
