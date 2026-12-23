import { DND_CONDITION_NAMES, type DndConditionName } from "./conditions";
import { clamp, toInt } from "./numbers";

export type CombatantKind = "pc" | "npc";

/** One of the 15 conditions from the rules. */
export interface StandardCondition {
  name: DndConditionName;
  /** Only used by Exhaustion, from 1 to MAX_EXHAUSTION_LEVEL. */
  level?: number;
  custom?: never;
}

/** Anything else the table tracks, like Blessed, Hasted or Hunter's Mark. */
export interface CustomCondition {
  custom: true;
  name: string;
  /** Optional detail, like "from Lyra" or "+1d4 to attacks". */
  note?: string;
}

export type ActiveCondition = StandardCondition | CustomCondition;

/** A creature taking part in an encounter. */
export interface Combatant {
  id: string;
  /** The saved character this combatant was created from, if any. */
  characterId?: string;
  name: string;
  kind: CombatantKind;
  initiative: number;
  /** Initiative modifier. Used to break ties in turn order. */
  initiativeBonus: number;
  ac: number;
  hp: number;
  maxHp: number;
  tempHp: number;
  conditions: ActiveCondition[];
}

/** What's needed to create a combatant: an id and a name; everything else has a default. */
export type NewCombatant = Pick<Combatant, "id" | "name"> &
  Partial<Omit<Combatant, "id" | "name">>;

/** Fields that can be edited directly. Conditions have their own actions. */
export type CombatantChanges = Partial<Omit<Combatant, "id" | "conditions">>;

export const MAX_EXHAUSTION_LEVEL = 6;

const DEFAULT_AC = 10;
const DEFAULT_MAX_HP = 10;

/** Builds a combatant from partial input, filling in defaults and fixing invalid numbers. */
export function createCombatant(input: NewCombatant): Combatant {
  const maxHp = input.maxHp ?? input.hp ?? DEFAULT_MAX_HP;

  return normalizeCombatant({
    kind: "npc",
    initiative: 0,
    initiativeBonus: 0,
    ac: DEFAULT_AC,
    tempHp: 0,
    conditions: [],
    ...input,
    maxHp,
    hp: input.hp ?? maxHp,
  });
}

/**
 * Keeps a combatant's numbers valid: whole numbers, max HP of at least 1,
 * HP between 0 and max HP, and no negative AC or temp HP.
 */
export function normalizeCombatant(combatant: Combatant): Combatant {
  const maxHp = Math.max(1, toInt(combatant.maxHp, DEFAULT_MAX_HP));

  return {
    ...combatant,
    initiative: toInt(combatant.initiative),
    initiativeBonus: toInt(combatant.initiativeBonus),
    ac: Math.max(0, toInt(combatant.ac, DEFAULT_AC)),
    maxHp,
    hp: clamp(toInt(combatant.hp, maxHp), 0, maxHp),
    tempHp: Math.max(0, toInt(combatant.tempHp)),
  };
}

/**
 * Applies direct edits. Numbers that aren't finite (for example NaN from an
 * empty text field) are ignored, so the previous value is kept.
 */
export function updateCombatant(
  combatant: Combatant,
  changes: CombatantChanges
): Combatant {
  const validChanges = Object.fromEntries(
    Object.entries(changes).filter(
      ([key, value]) =>
        key !== "id" &&
        key !== "conditions" &&
        (typeof value !== "number" || Number.isFinite(value))
    )
  ) as CombatantChanges;

  return normalizeCombatant({ ...combatant, ...validChanges });
}

export const MAX_CUSTOM_NAME_LENGTH = 30;
export const MAX_CUSTOM_NOTE_LENGTH = 60;

export function isCustomCondition(condition: ActiveCondition): condition is CustomCondition {
  return condition.custom === true;
}

/** Condition names are matched without caring about capitals: "bless" and "Bless" are the same. */
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const standardNameFor = (name: string) =>
  DND_CONDITION_NAMES.find((standard) => sameName(standard, name));

/** Trims, collapses spaces and caps the length. */
const cleanText = (text: string, maxLength: number) =>
  text.trim().replace(/\s+/g, " ").slice(0, maxLength).trim();

/**
 * Tidies a condition before it's stored. A custom condition named after a
 * standard one ("prone") becomes that standard condition. Returns null for a
 * custom condition with no name.
 */
export function normalizeCondition(condition: ActiveCondition): ActiveCondition | null {
  if (!isCustomCondition(condition)) {
    return condition.name === "Exhaustion"
      ? {
          name: condition.name,
          level: clamp(toInt(condition.level ?? 1, 1), 1, MAX_EXHAUSTION_LEVEL),
        }
      : { name: condition.name };
  }

  const name = cleanText(condition.name, MAX_CUSTOM_NAME_LENGTH);

  if (!name) {
    return null;
  }

  const standard = standardNameFor(name);

  if (standard) {
    return normalizeCondition({ name: standard });
  }

  const note = cleanText(condition.note ?? "", MAX_CUSTOM_NOTE_LENGTH);

  return note ? { custom: true, name, note } : { custom: true, name };
}

const isSameCondition = (a: ActiveCondition, b: ActiveCondition) =>
  isCustomCondition(a) && isCustomCondition(b)
    ? sameName(a.name, b.name) && a.note === b.note
    : !isCustomCondition(a) && !isCustomCondition(b) && a.name === b.name && a.level === b.level;

/**
 * Adds a condition. If the combatant already has one with that name, it's
 * replaced, which is how Exhaustion's level and a custom condition's note
 * change. Adding an identical condition does nothing.
 */
export function addCondition(combatant: Combatant, condition: ActiveCondition): Combatant {
  const next = normalizeCondition(condition);

  if (!next) {
    return combatant;
  }

  const existing = combatant.conditions.find((c) => sameName(c.name, next.name));

  if (existing && isSameCondition(existing, next)) {
    return combatant;
  }

  return {
    ...combatant,
    conditions: existing
      ? combatant.conditions.map((c) => (c === existing ? next : c))
      : [...combatant.conditions, next],
  };
}

export function removeCondition(combatant: Combatant, name: string): Combatant {
  if (!combatant.conditions.some((c) => sameName(c.name, name))) {
    return combatant;
  }

  return {
    ...combatant,
    conditions: combatant.conditions.filter((c) => !sameName(c.name, name)),
  };
}

/**
 * Custom conditions used anywhere in the encounter, for quick reuse (Bless on
 * three players). Leaves out ones `target` already has. Sorted by name.
 */
export function customConditionSuggestions(
  combatants: readonly Pick<Combatant, "conditions">[],
  target?: Pick<Combatant, "conditions">
): CustomCondition[] {
  const byName = new Map<string, CustomCondition>();

  for (const combatant of combatants) {
    for (const condition of combatant.conditions) {
      const key = condition.name.toLowerCase();

      if (isCustomCondition(condition) && !byName.has(key)) {
        byName.set(key, condition);
      }
    }
  }

  return [...byName.values()]
    .filter((suggestion) => !target?.conditions.some((c) => sameName(c.name, suggestion.name)))
    .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}
