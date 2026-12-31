import {
  encounterReducer,
  initialRosterState,
  playerReducer,
  rosterReducer,
  type Character,
  type EncounterAction,
  type EncounterState,
  type PlayerEncounterState,
  type RosterAction,
  type RosterState,
} from "@initiative/shared";

/** The encounter, and what this user is in it. Players don't get monsters' numbers. */
type EncounterForRole =
  /** `isLive` is whether players can see the encounter. */
  | { role: "dm"; isLive: boolean; encounter: EncounterState }
  | {
      role: "player";
      /** Null until they pick who they're playing. */
      characterId: string | null;
      /** The DM can keep names and stats to themselves. */
      canEditStats: boolean;
      encounter: PlayerEncounterState;
    };

/**
 * Everything the app shows. The library and the encounter share one state so
 * they share one queue of changes: a new character always reaches the server
 * before a combatant that's linked to them.
 */
export type AppData = {
  roster: RosterState;
  encounterId: string;
  campaignId: string;
  encounterName: string;
  /** The version the server last gave us, to tell which of two states is newer. */
  encounterVersion: number;
} & EncounterForRole;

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

  if (state.role === "player") {
    const encounter = playerReducer(
      state.encounter,
      action,
      state.characterId,
      state.canEditStats
    );
    return encounter === state.encounter ? state : { ...state, encounter };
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
export type ApiEncounter = { id: string; campaignId: string; name: string; version: number } & (
  | { role: "dm"; isLive: boolean; state: EncounterState }
  | {
      role: "player";
      characterId: string | null;
      canEditStats: boolean;
      state: PlayerEncounterState;
    }
);

const combine = (roster: RosterState, encounter: ApiEncounter): AppData => {
  const common = {
    roster,
    encounterId: encounter.id,
    campaignId: encounter.campaignId,
    encounterName: encounter.name,
    encounterVersion: encounter.version,
  };
  return encounter.role === "dm"
    ? { ...common, role: "dm", isLive: encounter.isLive, encounter: encounter.state }
    : {
        ...common,
        role: "player",
        characterId: encounter.characterId,
        canEditStats: encounter.canEditStats,
        encounter: encounter.state,
      };
};

/**
 * Puts an encounter from the server into the app's data, unless that already has
 * something newer. Picking a character, renaming the encounter, showing it to
 * players and campaign settings don't change the version, so the same version can still
 * bring news.
 */
export const withEncounter =
  (encounter: ApiEncounter) =>
  (data: AppData): AppData =>
    encounter.id === data.encounterId && encounter.version >= data.encounterVersion
      ? combine(data.roster, encounter)
      : data;

export const toAppData = (characters: Character[], encounter: ApiEncounter): AppData =>
  combine(
    characters.reduce(
      (roster, character) => rosterReducer(roster, { type: "addCharacter", character }),
      initialRosterState
    ),
    encounter
  );
