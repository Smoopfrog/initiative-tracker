import { createContext, use, useReducer, type Dispatch, type ReactNode } from "react";
import {
  encounterReducer,
  type EncounterAction,
  type EncounterState,
} from "@initiative/shared";
import { createDemoEncounter } from "./demoEncounter";

interface EncounterContextValue {
  state: EncounterState;
  dispatch: Dispatch<EncounterAction>;
}

const EncounterContext = createContext<EncounterContextValue | null>(null);

/** Holds the current encounter. All changes go through the shared reducer. */
export function EncounterProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(encounterReducer, undefined, createDemoEncounter);

  return <EncounterContext value={{ state, dispatch }}>{children}</EncounterContext>;
}

export function useEncounter(): EncounterContextValue {
  const value = use(EncounterContext);

  if (!value) {
    throw new Error("useEncounter must be used inside <EncounterProvider>");
  }

  return value;
}
