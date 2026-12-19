import { describe, expect, it } from "vitest";
import { createCombatant } from "./combatant";
import { applyDamage, getHpStatus, grantTempHp, heal } from "./hp";

const fighter = (hp = 20, tempHp = 0) =>
  createCombatant({ id: "f", name: "Fighter", hp, maxHp: 20, tempHp });

describe("applyDamage", () => {
  it("subtracts damage from HP", () => {
    expect(applyDamage(fighter(), 7).hp).toBe(13);
  });

  it("never drops HP below 0", () => {
    expect(applyDamage(fighter(5), 30).hp).toBe(0);
  });

  it("takes damage out of temp HP first", () => {
    expect(applyDamage(fighter(20, 5), 3)).toMatchObject({ hp: 20, tempHp: 2 });
  });

  it("carries damage past temp HP into HP", () => {
    expect(applyDamage(fighter(20, 5), 8)).toMatchObject({ hp: 17, tempHp: 0 });
  });

  it("ignores zero, negative, and invalid damage", () => {
    const combatant = fighter();

    expect(applyDamage(combatant, 0)).toBe(combatant);
    expect(applyDamage(combatant, -5)).toBe(combatant);
    expect(applyDamage(combatant, Number.NaN)).toBe(combatant);
  });
});

describe("heal", () => {
  it("adds HP", () => {
    expect(heal(fighter(10), 4).hp).toBe(14);
  });

  it("never heals past max HP", () => {
    expect(heal(fighter(18), 10).hp).toBe(20);
  });

  it("brings a downed combatant back up", () => {
    expect(heal(fighter(0), 1).hp).toBe(1);
  });

  it("does not add temp HP", () => {
    expect(heal(fighter(20), 5).tempHp).toBe(0);
  });

  it("returns the same object when nothing changes", () => {
    const full = fighter(20);

    expect(heal(full, 5)).toBe(full);
    expect(heal(fighter(10), -3).hp).toBe(10);
  });
});

describe("grantTempHp", () => {
  it("sets temp HP", () => {
    expect(grantTempHp(fighter(), 8).tempHp).toBe(8);
  });

  it("keeps the higher amount instead of stacking", () => {
    expect(grantTempHp(fighter(20, 5), 3).tempHp).toBe(5);
    expect(grantTempHp(fighter(20, 5), 9).tempHp).toBe(9);
  });
});

describe("getHpStatus", () => {
  it.each([
    [20, "healthy"],
    [11, "healthy"],
    [10, "bloodied"],
    [1, "bloodied"],
    [0, "down"],
  ] as const)("is %s HP of 20 → %s", (hp, status) => {
    expect(getHpStatus(fighter(hp))).toBe(status);
  });
});
