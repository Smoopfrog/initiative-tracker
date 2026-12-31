import type { Combatant, CombatantKind, NewCombatant } from "./combatant";
import { parseCombatantForm } from "./combatantForm";
import { rollInitiative, type RandomSource } from "./dice";
import { toInt } from "./numbers";

/** A creature in the DM's library, ready to add to any encounter. */
export interface Character {
  id: string;
  /**
   * Player characters are the party. An NPC is a template: one saved Goblin can
   * be added many times. Fixed once saved, since players may be playing a PC.
   */
  kind: CombatantKind;
  name: string;
  ac: number;
  maxHp: number;
  initiativeBonus: number;
  /** The username of the player it belongs to, who's the only one who can change it. */
  player?: string;
}

/** Everything that can be edited after saving. */
export type CharacterDetails = Omit<Character, "id" | "kind" | "player">;

const CHARACTER_DETAILS: readonly string[] = [
  "name",
  "ac",
  "maxHp",
  "initiativeBonus",
] satisfies (keyof CharacterDetails)[];

/** Whether these changes, to a combatant or a character, are all to what a character has saved. */
export const isCharacterDetails = (changes: object): changes is Partial<CharacterDetails> =>
  Object.keys(changes).every((key) => CHARACTER_DETAILS.includes(key));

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
    kind: character.kind,
    name: character.name.trim(),
    ac: Math.max(0, toInt(character.ac, DEFAULT_AC)),
    maxHp: Math.max(1, toInt(character.maxHp, DEFAULT_MAX_HP)),
    initiativeBonus: toInt(character.initiativeBonus),
    ...(character.player ? { player: character.player } : {}),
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

      if (!current || current.player) {
        return state;
      }

      const validChanges = Object.fromEntries(
        Object.entries(action.changes).filter(
          ([key, value]) =>
            isCharacterDetails({ [key]: value }) && (typeof value !== "number" || Number.isFinite(value))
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
      return state.characters.some((c) => c.id === action.id && !c.player)
        ? { characters: state.characters.filter((c) => c.id !== action.id) }
        : state;

    default:
      action satisfies never;
      return state;
  }
}

/**
 * A combatant for this player character at full HP, linked back by characterId.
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

/** Player characters who aren't in the encounter yet, so adding the party never adds anyone twice. */
export function partyNotInEncounter(
  characters: readonly Character[],
  combatants: readonly Combatant[]
): Character[] {
  const present = new Set(combatants.map((c) => c.characterId));
  return characters.filter((character) => character.kind === "pc" && !present.has(character.id));
}

/**
 * The party member to link a combatant to when the DM saves them. Someone already
 * in the party under that name, and not in this encounter, is the same person, so
 * they're reused. Otherwise it's a new character with `newId` and the combatant's stats.
 */
export function partyMemberFor(
  combatant: Combatant,
  characters: readonly Character[],
  combatants: readonly Combatant[],
  newId: string
): { character: Character; isNew: boolean } {
  const existing = partyNotInEncounter(characters, combatants).find(
    (c) => c.name.toLowerCase() === combatant.name.trim().toLowerCase()
  );

  if (existing) {
    return { character: existing, isNew: false };
  }

  const { name, ac, maxHp, initiativeBonus } = combatant;
  return {
    character: normalizeCharacter({ id: newId, kind: "pc", name, ac, maxHp, initiativeBonus }),
    isNew: true,
  };
}

/**
 * One combatant per id for a saved NPC or a monster, each at full HP with its own initiative
 * roll. They aren't linked back: once added, each goblin is on its own.
 */
export function combatantsFromNpc(
  npc: CharacterDetails,
  ids: readonly string[],
  combatants: readonly Pick<Combatant, "name">[],
  random: RandomSource = Math.random
): NewCombatant[] {
  const names = numberedNames(npc.name, ids.length, combatants.map((c) => c.name));

  return ids.map((id, index) => ({
    id,
    name: names[index],
    kind: "npc",
    initiative: rollInitiative(npc.initiativeBonus, random).total,
    initiativeBonus: npc.initiativeBonus,
    ac: npc.ac,
    maxHp: npc.maxHp,
    hp: npc.maxHp,
  }));
}

/**
 * Names that can be told apart: "Goblin 1", "Goblin 2"… A single one with no
 * namesake is just "Goblin". Numbers carry on after the highest already used,
 * and an unnumbered "Goblin" counts as the first.
 */
function numberedNames(name: string, count: number, taken: readonly string[]): string[] {
  const base = name.toLowerCase();
  const highest = taken.reduce((max, other) => {
    const text = other.toLowerCase();

    if (text === base) {
      return Math.max(max, 1);
    }

    const suffix = text.startsWith(`${base} `) ? text.slice(base.length + 1) : "";
    return /^\d{1,6}$/.test(suffix) ? Math.max(max, Number(suffix)) : max;
  }, 0);

  return count === 1 && highest === 0
    ? [name]
    : Array.from({ length: count }, (_, index) => `${name} ${highest + index + 1}`);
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

export function characterToForm(character: CharacterDetails): CharacterFormValues {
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
