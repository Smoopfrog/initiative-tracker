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
  /** The version the server last gave us. Only the server changes it. */
  encounterVersion: number;
}

export type AppAction =
  | { target: "roster"; action: RosterAction }
  | { target: "encounter"; action: EncounterAction };

export function appReducer(state: AppData, { target, action }: AppAction): AppData {
  if (target === "roster") {
    const roster = rosterReducer(state.roster, action);
    return roster === state.roster ? state : { ...state, roster };
  }

  const encounter = encounterReducer(state.encounter, action);
  return encounter === state.encounter ? state : { ...state, encounter };
}

/** An encounter as the API sends it. */
export interface ApiEncounter {
  id: string;
  version: number;
  state: EncounterState;
}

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

