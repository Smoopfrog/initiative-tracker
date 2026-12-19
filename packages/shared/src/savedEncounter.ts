import {
  addCondition,
  createCombatant,
  type ActiveCondition,
  type Combatant,
  type NewCombatant,
} from "./combatant";
import { DND_CONDITION_NAMES, type DndConditionName } from "./conditions";
import { initialEncounterState, type EncounterState } from "./encounter";
import { sortByTurnOrder } from "./turnOrder";

/** Bump this when the saved shape changes, and teach parseSavedEncounter to read the old one. */
export const SAVE_FORMAT_VERSION = 1;

export interface SavedEncounter {
  version: typeof SAVE_FORMAT_VERSION;
  encounter: EncounterState;
}

export type LoadResult =
  | {
      ok: true;
      state: EncounterState;
      /** Combatants that were too broken to keep (no id or name, or a repeated id). */
      skippedCombatants: number;
    }
  | { ok: false; error: string };

export function serializeEncounter(state: EncounterState): string {
  const saved: SavedEncounter = { version: SAVE_FORMAT_VERSION, encounter: state };
  return JSON.stringify(saved);
}

/** Reads a saved encounter from text, for example from AsyncStorage. */
export function deserializeEncounter(text: string): LoadResult {
  let data: unknown;

  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "Saved data isn't valid JSON" };
  }

  return parseSavedEncounter(data);
}

/**
 * Checks and repairs saved data. Saved data can't be trusted: it may come from
 * an older version of the app, a hand-edited file, or later the network.
 *
 * The top level must be right, or nothing loads. Below that it's forgiving:
 * bad numbers get defaults, unknown conditions are dropped, and combatants
 * without an id or name are skipped, so one broken entry can't lose the rest.
 */
export function parseSavedEncounter(data: unknown): LoadResult {
  if (!isRecord(data)) {
    return { ok: false, error: "Saved data isn't an object" };
  }

  if (data.version !== SAVE_FORMAT_VERSION) {
    return { ok: false, error: `Unknown save format version: ${String(data.version)}` };
  }

  const encounter = data.encounter;

  if (!isRecord(encounter) || !Array.isArray(encounter.combatants)) {
    return { ok: false, error: "Saved data has no combatant list" };
  }

  const combatants: Combatant[] = [];
  const seenIds = new Set<string>();

  for (const raw of encounter.combatants) {
    const combatant = parseCombatant(raw);

    if (!combatant || seenIds.has(combatant.id)) {
      continue;
    }

    seenIds.add(combatant.id);
    combatants.push(combatant);
  }

  const skippedCombatants = encounter.combatants.length - combatants.length;
  const round = isWholeNumber(encounter.round) && encounter.round > 0 ? encounter.round : 0;
  const activeId =
    typeof encounter.activeCombatantId === "string" ? encounter.activeCombatantId : null;

  // Mid-combat, the active combatant has to exist. If not, combat is ended
  // rather than guessing whose turn it was.
  const inCombat = round > 0 && activeId !== null && seenIds.has(activeId);

  return {
    ok: true,
    skippedCombatants,
    state: {
      ...initialEncounterState,
      combatants: sortByTurnOrder(combatants),
      round: inCombat ? round : 0,
      activeCombatantId: inCombat ? activeId : null,
    },
  };
}

function parseCombatant(raw: unknown): Combatant | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.name)) {
    return null;
  }

  const input: NewCombatant = {
    id: raw.id,
    name: raw.name,
    kind: raw.kind === "pc" ? "pc" : "npc",
  };

  if (isNonEmptyString(raw.characterId)) input.characterId = raw.characterId;

  // createCombatant fills in anything missing and keeps the numbers valid.
  for (const key of ["initiative", "initiativeBonus", "ac", "hp", "maxHp", "tempHp"] as const) {
    const value = raw[key];

    if (typeof value === "number" && Number.isFinite(value)) {
      input[key] = value;
    }
  }

  const conditions = Array.isArray(raw.conditions) ? raw.conditions : [];

  // addCondition tidies each one and drops duplicates.
  return conditions
    .map(parseCondition)
    .filter((condition) => condition !== null)
    .reduce(addCondition, createCombatant(input));
}

function parseCondition(raw: unknown): ActiveCondition | null {
  if (!isRecord(raw) || typeof raw.name !== "string") {
    return null;
  }

  if (raw.custom === true) {
    return {
      custom: true,
      name: raw.name,
      ...(typeof raw.note === "string" ? { note: raw.note } : {}),
    };
  }

  if (!isStandardName(raw.name)) {
    return null;
  }

  return typeof raw.level === "number"
    ? { name: raw.name, level: raw.level }
    : { name: raw.name };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

const isWholeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value);

const isStandardName = (name: string): name is DndConditionName =>
  (DND_CONDITION_NAMES as readonly string[]).includes(name);
