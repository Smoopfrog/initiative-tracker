import type { Combatant, NewCombatant } from "./combatant";
import { parseCombatantForm } from "./combatantForm";
import { toInt } from "./numbers";

/** A saved player character, used to add the party to each new encounter. */
export interface Character {
  id: string;
  name: string;
  ac: number;
  maxHp: number;
  initiativeBonus: number;
}

export type CharacterDetails = Omit<Character, "id">;

export interface RosterState {
  /** Always sorted by name. */
  characters: Character[];
}

export type RosterAction =
  | { type: "addCharacter"; character: Character }
  | { type: "updateCharacter"; id: string; changes: Partial<CharacterDetails> }
  | { type: "removeCharacter"; id: string };

export const initialRosterState: RosterState = { characters: [] };

const DEFAULT_AC = 10;
const DEFAULT_MAX_HP = 10;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const sortByName = (characters: Character[]) =>
  [...characters].sort(
    (a, b) => compareText(a.name.toLowerCase(), b.name.toLowerCase()) || compareText(a.id, b.id)
  );

/** Keeps a character's numbers valid: whole numbers, AC of at least 0, max HP of at least 1. */
export function normalizeCharacter(character: Character): Character {
  return {
    id: character.id,
    name: character.name.trim(),
    ac: Math.max(0, toInt(character.ac, DEFAULT_AC)),
    maxHp: Math.max(1, toInt(character.maxHp, DEFAULT_MAX_HP)),
    initiativeBonus: toInt(character.initiativeBonus),
  };
}

/** Pure, like the encounter reducer: the caller passes ids in. */
export function rosterReducer(state: RosterState, action: RosterAction): RosterState {
  switch (action.type) {
    case "addCharacter": {
      const character = normalizeCharacter(action.character);

      if (!character.name || state.characters.some((c) => c.id === character.id)) {
        return state;
      }

      return { characters: sortByName([...state.characters, character]) };
    }

    case "updateCharacter": {
      const current = state.characters.find((c) => c.id === action.id);

      if (!current) {
        return state;
      }

      const validChanges = Object.fromEntries(
        Object.entries(action.changes).filter(
          ([key, value]) =>
            key !== "id" && (typeof value !== "number" || Number.isFinite(value))
        )
      );
      const updated = normalizeCharacter({ ...current, ...validChanges });

      if (!updated.name) {
        return state;
      }

      return {
        characters: sortByName(state.characters.map((c) => (c.id === action.id ? updated : c))),
      };
    }

    case "removeCharacter":
      return state.characters.some((c) => c.id === action.id)
        ? { characters: state.characters.filter((c) => c.id !== action.id) }
        : state;

    default:
      action satisfies never;
      return state;
  }
}

/**
 * A combatant for this character at full HP, linked back by characterId.
 * Initiative starts at 0, since players roll their own.
 */
export function combatantFromCharacter(character: Character, id: string): NewCombatant {
  return {
    id,
    characterId: character.id,
    name: character.name,
    kind: "pc",
    initiative: 0,
    initiativeBonus: character.initiativeBonus,
    ac: character.ac,
    maxHp: character.maxHp,
    hp: character.maxHp,
  };
}

/** Characters who aren't in the encounter yet, so adding the party never adds anyone twice. */
export function charactersNotInEncounter(
  characters: readonly Character[],
  combatants: readonly Combatant[]
): Character[] {
  const present = new Set(combatants.map((c) => c.characterId));
  return characters.filter((character) => !present.has(character.id));
}

/** What the character form holds. Numbers stay as text until it's saved. */
export interface CharacterFormValues {
  name: string;
  initiativeBonus: string;
  ac: string;
  maxHp: string;
}

export type CharacterFormErrors = Partial<Record<keyof CharacterFormValues, string>>;

export type CharacterFormResult =
  | { ok: true; values: CharacterDetails }
  | { ok: false; errors: CharacterFormErrors };

export function emptyCharacterForm(): CharacterFormValues {
  return { name: "", initiativeBonus: "", ac: "", maxHp: "" };
}

export function characterToForm(character: Character): CharacterFormValues {
  return {
    name: character.name,
    initiativeBonus: String(character.initiativeBonus),
    ac: String(character.ac),
    maxHp: String(character.maxHp),
  };
}

/** Same rules as the combatant form, so the two can never disagree. */
export function parseCharacterForm(form: CharacterFormValues): CharacterFormResult {
  const result = parseCombatantForm({ ...form, kind: "pc", initiative: "" });

  if (!result.ok) {
    const { name, initiativeBonus, ac, maxHp } = result.errors;
    const errors: CharacterFormErrors = { name, initiativeBonus, ac, maxHp };

    // Drop the keys without errors, so an empty object means "no errors".
    for (const key of Object.keys(errors) as (keyof CharacterFormErrors)[]) {
      if (errors[key] === undefined) delete errors[key];
    }

    return { ok: false, errors };
  }

  const { name, initiativeBonus, ac, maxHp } = result.values;
  return { ok: true, values: { name, initiativeBonus, ac, maxHp } };
}
