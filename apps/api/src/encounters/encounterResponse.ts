import { toPlayerView, type EncounterState, type PlayerEncounterState } from "@initiative/shared";
import type { Access } from "./access";
import type { Encounter } from "./encounterRepository";

export type EncounterResponse = Omit<Encounter, "state"> &
  (
    | { role: "dm"; state: EncounterState }
    | { role: "player"; characterId: string | null; state: PlayerEncounterState }
  );

/** The only way an encounter leaves the API, so a player never gets a monster's numbers. */
export function toResponse(encounter: Encounter, access: Access): EncounterResponse {
  return access.role === "dm"
    ? { ...encounter, ...access }
    : { ...encounter, ...access, state: toPlayerView(encounter.state, access.characterId) };
}
