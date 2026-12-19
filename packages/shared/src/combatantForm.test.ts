import { describe, expect, it } from "vitest";
import { createCombatant } from "./combatant";
import {
  combatantToForm,
  emptyCombatantForm,
  parseCombatantForm,
  parseWholeNumber,
  type CombatantFormValues,
} from "./combatantForm";

const form = (changes: Partial<CombatantFormValues> = {}): CombatantFormValues => ({
  name: "Goblin",
  kind: "npc",
  initiative: "12",
  initiativeBonus: "2",
  ac: "15",
  maxHp: "7",
  ...changes,
});

describe("parseWholeNumber", () => {
  it.each([
    ["12", 12],
    [" 7 ", 7],
    ["+3", 3],
    ["-1", -1],
    ["0", 0],
  ])("parses %j", (text, value) => {
    expect(parseWholeNumber(text)).toBe(value);
  });

  it.each(["", " ", "1.5", "abc", "1e3", "--1", "12a"])("rejects %j", (text) => {
    expect(parseWholeNumber(text)).toBeNull();
  });
});

describe("parseCombatantForm", () => {
  it("turns valid input into numbers", () => {
    expect(parseCombatantForm(form())).toEqual({
      ok: true,
      values: {
        name: "Goblin",
        kind: "npc",
        initiative: 12,
        initiativeBonus: 2,
        ac: 15,
        maxHp: 7,
      },
    });
  });

  it("trims the name", () => {
    const result = parseCombatantForm(form({ name: "  Goblin Boss " }));

    expect(result.ok && result.values.name).toBe("Goblin Boss");
  });

  it("treats empty initiative and bonus as 0", () => {
    const result = parseCombatantForm(form({ initiative: "", initiativeBonus: " " }));

    expect(result.ok && result.values).toMatchObject({ initiative: 0, initiativeBonus: 0 });
  });

  it("allows a negative initiative bonus", () => {
    const result = parseCombatantForm(form({ initiativeBonus: "-1" }));

    expect(result.ok && result.values.initiativeBonus).toBe(-1);
  });

  it("requires a name, AC and max HP", () => {
    expect(parseCombatantForm(form({ name: " ", ac: "", maxHp: "" }))).toEqual({
      ok: false,
      errors: { name: "Enter a name", ac: "Required", maxHp: "Required" },
    });
  });

  it("rejects numbers that aren't whole", () => {
    expect(parseCombatantForm(form({ initiative: "1.5", ac: "abc" }))).toEqual({
      ok: false,
      errors: { initiative: "Enter a whole number", ac: "Enter a whole number" },
    });
  });

  it("enforces minimums", () => {
    expect(parseCombatantForm(form({ ac: "-1", maxHp: "0" }))).toEqual({
      ok: false,
      errors: { ac: "Must be at least 0", maxHp: "Must be at least 1" },
    });
  });
});

describe("form helpers", () => {
  it("starts empty", () => {
    expect(emptyCombatantForm("pc")).toEqual({
      name: "",
      kind: "pc",
      initiative: "",
      initiativeBonus: "",
      ac: "",
      maxHp: "",
    });
  });

  it("round-trips a combatant", () => {
    const combatant = createCombatant({
      id: "a",
      name: "Lyra",
      kind: "pc",
      initiative: 12,
      initiativeBonus: -1,
      ac: 12,
      maxHp: 22,
    });

    const result = parseCombatantForm(combatantToForm(combatant));

    expect(result).toEqual({
      ok: true,
      values: { name: "Lyra", kind: "pc", initiative: 12, initiativeBonus: -1, ac: 12, maxHp: 22 },
    });
  });
});
