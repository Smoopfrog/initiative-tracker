import type { DndConditionName } from "./conditions";
import { clamp, toInt } from "./numbers";

export type CombatantKind = "pc" | "npc";

export interface ActiveCondition {
  name: DndConditionName;
  /** Only used by Exhaustion, from 1 to MAX_EXHAUSTION_LEVEL. */
  level?: number;
}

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

/**
 * Adds a condition. Adding a condition the combatant already has does nothing,
 * except for Exhaustion, where it sets the new level.
 */
export function addCondition(
  combatant: Combatant,
  condition: ActiveCondition
): Combatant {
  const next: ActiveCondition =
    condition.name === "Exhaustion"
      ? {
          name: condition.name,
          level: clamp(toInt(condition.level ?? 1, 1), 1, MAX_EXHAUSTION_LEVEL),
        }
      : { name: condition.name };

  const existing = combatant.conditions.find((c) => c.name === next.name);

  if (existing && existing.level === next.level) {
    return combatant;
  }

  return {
    ...combatant,
    conditions: existing
      ? combatant.conditions.map((c) => (c.name === next.name ? next : c))
      : [...combatant.conditions, next],
  };
}

export function removeCondition(
  combatant: Combatant,
  name: DndConditionName
): Combatant {
  if (!combatant.conditions.some((c) => c.name === name)) {
    return combatant;
  }

  return {
    ...combatant,
    conditions: combatant.conditions.filter((c) => c.name !== name),
  };
}
