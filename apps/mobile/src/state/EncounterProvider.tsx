import { encounterReducer, initialEncounterState } from "@initiative/shared";
import { encounterStore } from "@/storage/stores";
import { createSavedState } from "./createSavedState";

/** The current encounter. All changes go through the shared reducer, and every change is saved. */
const encounter = createSavedState({
  name: "Encounter",
  reducer: encounterReducer,
  initialState: initialEncounterState,
  store: encounterStore,
});

export const EncounterProvider = encounter.Provider;
export const useEncounter = encounter.useSavedState;
