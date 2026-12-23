import {
  encounterReducer,
  initialRosterState,
  rosterReducer,
  type Character,
  type EncounterAction,
  type EncounterState,
  type RosterAction,
  type RosterState,
} from "@initiative/shared";

/**
 * Everything the app shows. The party and the encounter share one state so
 * they share one queue of changes: a new character always reaches the server
 * before a combatant that's linked to them.
 */
export interface AppData {
  roster: RosterState;
  encounter: EncounterState;
  encounterId: string;
  /** The version the server last gave us, to tell which of two states is newer. */
  encounterVersion: number;
}

export type Turn = Pick<EncounterState, "round" | "activeCombatantId">;

export type AppAction =
  | { target: "roster"; action: RosterAction }
  /** `turn` is whose turn it was on screen when the button was tapped. */
  | { target: "encounter"; action: EncounterAction; turn: Turn };

export function appReducer(state: AppData, { target, action }: AppAction): AppData {
  if (target === "roster") {
    const roster = rosterReducer(state.roster, action);
    return roster === state.roster ? state : { ...state, roster };
  }

  const encounter = encounterReducer(state.encounter, action);
  return encounter === state.encounter ? state : { ...state, encounter };
}

/** Wraps an action with what the user was looking at. */
export const encounterChange = (
  { encounter: { round, activeCombatantId } }: AppData,
  action: EncounterAction
): AppAction => ({ target: "encounter", action, turn: { round, activeCombatantId } });

/** An encounter as the API sends it. */
export interface ApiEncounter {
  id: string;
  version: number;
  state: EncounterState;
}

/** Puts a live update into the app's data, unless that already has something newer. */
export const withEncounter =
  (encounter: ApiEncounter) =>
  (data: AppData): AppData =>
    encounter.id === data.encounterId && encounter.version > data.encounterVersion
      ? { ...data, encounter: encounter.state, encounterVersion: encounter.version }
      : data;

export function toAppData(characters: Character[], encounter: ApiEncounter): AppData {
  return {
    roster: characters.reduce(
      (roster, character) => rosterReducer(roster, { type: "addCharacter", character }),
      initialRosterState
    ),
    encounter: encounter.state,
    encounterId: encounter.id,
    encounterVersion: encounter.version,
  };
}

