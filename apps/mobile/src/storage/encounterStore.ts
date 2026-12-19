import type { EncounterState } from "@initiative/shared";

/**
 * Where the encounter is kept between app launches. Screens never touch
 * storage directly, so the AsyncStorage version can later be swapped for one
 * that talks to the API without changing anything else.
 */
export interface EncounterStore {
  /** The saved encounter, or null if there isn't one (or it couldn't be read). */
  load(): Promise<EncounterState | null>;
  save(state: EncounterState): Promise<void>;
}
