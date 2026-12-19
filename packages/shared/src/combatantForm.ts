import type { Combatant, CombatantKind } from "./combatant";

/** What the add/edit form holds. Numbers stay as text until the form is saved. */
export interface CombatantFormValues {
  name: string;
  kind: CombatantKind;
  initiative: string;
  initiativeBonus: string;
  ac: string;
  maxHp: string;
}

export type CombatantFormErrors = Partial<Record<keyof CombatantFormValues, string>>;

export interface ParsedCombatantForm {
  name: string;
  kind: CombatantKind;
  initiative: number;
  initiativeBonus: number;
  ac: number;
  maxHp: number;
}

export type CombatantFormResult =
  | { ok: true; values: ParsedCombatantForm }
  | { ok: false; errors: CombatantFormErrors };

export function emptyCombatantForm(kind: CombatantKind = "npc"): CombatantFormValues {
  return { name: "", kind, initiative: "", initiativeBonus: "", ac: "", maxHp: "" };
}

export function combatantToForm(combatant: Combatant): CombatantFormValues {
  return {
    name: combatant.name,
    kind: combatant.kind,
    initiative: String(combatant.initiative),
    initiativeBonus: String(combatant.initiativeBonus),
    ac: String(combatant.ac),
    maxHp: String(combatant.maxHp),
  };
}

const WHOLE_NUMBER = /^[+-]?\d+$/;

/** "12", "+3" and "-1" parse; "", "1.5" and "abc" return null. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();

  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : null;
}

interface NumberRule {
  /** Used when the field is left empty. Without one, the field is required. */
  fallback?: number;
  min?: number;
}

const numberRules: Record<"initiative" | "initiativeBonus" | "ac" | "maxHp", NumberRule> = {
  initiative: { fallback: 0 },
  initiativeBonus: { fallback: 0 },
  ac: { min: 0 },
  maxHp: { min: 1 },
};

/**
 * Checks the form and turns it into numbers. Initiative and its bonus may be
 * left empty (they count as 0); name, AC and max HP are required.
 */
export function parseCombatantForm(form: CombatantFormValues): CombatantFormResult {
  const errors: CombatantFormErrors = {};
  const numbers: Partial<Record<keyof typeof numberRules, number>> = {};

  const name = form.name.trim();

  if (!name) {
    errors.name = "Enter a name";
  }

  for (const [field, rule] of Object.entries(numberRules) as [
    keyof typeof numberRules,
    NumberRule,
  ][]) {
    const text = form[field].trim();

    if (text === "" && rule.fallback !== undefined) {
      numbers[field] = rule.fallback;
      continue;
    }

    const value = parseWholeNumber(text);

    if (value === null) {
      errors[field] = text === "" ? "Required" : "Enter a whole number";
    } else if (rule.min !== undefined && value < rule.min) {
      errors[field] = `Must be at least ${rule.min}`;
    } else {
      numbers[field] = value;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    values: {
      name,
      kind: form.kind,
      initiative: numbers.initiative!,
      initiativeBonus: numbers.initiativeBonus!,
      ac: numbers.ac!,
      maxHp: numbers.maxHp!,
    },
  };
}
