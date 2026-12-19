import { initialRosterState, rosterReducer } from "@initiative/shared";
import { rosterStore } from "@/storage/stores";
import { createSavedState } from "./createSavedState";

/** The saved party. Kept separately from the encounter, so it survives clearing a fight. */
const roster = createSavedState({
  name: "Roster",
  reducer: rosterReducer,
  initialState: initialRosterState,
  store: rosterStore,
});

export const RosterProvider = roster.Provider;
export const useRoster = roster.useSavedState;
