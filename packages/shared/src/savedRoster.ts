import {
  initialRosterState,
  rosterReducer,
  type Character,
  type RosterState,
} from "./character";
import { isFiniteNumber, isNonEmptyString, isRecord, parseJson } from "./validation";

/** Bump this when the saved shape changes, and teach parseSavedRoster to read the old one. */
export const ROSTER_FORMAT_VERSION = 1;

export interface SavedRoster {
  version: typeof ROSTER_FORMAT_VERSION;
  roster: RosterState;
}

export type RosterLoadResult =
  | {
      ok: true;
      state: RosterState;
      /** Characters too broken to keep (no id or name, or a repeated id). */
      skippedCharacters: number;
    }
  | { ok: false; error: string };

export function serializeRoster(state: RosterState): string {
  const saved: SavedRoster = { version: ROSTER_FORMAT_VERSION, roster: state };
  return JSON.stringify(saved);
}

export function deserializeRoster(text: string): RosterLoadResult {
  const json = parseJson(text);
  return json.ok ? parseSavedRoster(json.data) : json;
}

/**
 * Checks and repairs a saved roster, like parseSavedEncounter: the top level
 * must be right, and below that broken characters are skipped.
 */
export function parseSavedRoster(data: unknown): RosterLoadResult {
  if (!isRecord(data)) {
    return { ok: false, error: "Saved data isn't an object" };
  }

  if (data.version !== ROSTER_FORMAT_VERSION) {
    return { ok: false, error: `Unknown roster format version: ${String(data.version)}` };
  }

  const roster = data.roster;

  if (!isRecord(roster) || !Array.isArray(roster.characters)) {
    return { ok: false, error: "Saved data has no character list" };
  }

  // The reducer already sorts, keeps numbers valid and ignores repeated ids.
  const state = roster.characters
    .map(parseCharacter)
    .filter((character) => character !== null)
    .reduce(
      (current, character) => rosterReducer(current, { type: "addCharacter", character }),
      initialRosterState
    );

  return {
    ok: true,
    state,
    skippedCharacters: roster.characters.length - state.characters.length,
  };
}

function parseCharacter(raw: unknown): Character | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.name)) {
    return null;
  }

  return {
    id: raw.id,
    // Only player characters could be saved at first, without a kind.
    kind: raw.kind === "npc" ? "npc" : "pc",
    name: raw.name,
    // NaN falls back to the defaults in normalizeCharacter.
    ac: isFiniteNumber(raw.ac) ? raw.ac : NaN,
    maxHp: isFiniteNumber(raw.maxHp) ? raw.maxHp : NaN,
    initiativeBonus: isFiniteNumber(raw.initiativeBonus) ? raw.initiativeBonus : 0,
  };
}
