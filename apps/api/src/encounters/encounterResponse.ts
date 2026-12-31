import { toPlayerView, type EncounterState, type PlayerEncounterState } from "@initiative/shared";
import type { Access } from "./access";
import type { Encounter } from "./encounterRepository";

export type EncounterResponse = Omit<Encounter, "state" | "settings"> &
  (
    | { role: "dm"; isLive: boolean; state: EncounterState }
    | {
        role: "player";
        characterId: string | null;
        canEditStats: boolean;
        state: PlayerEncounterState;
      }
  );

/** The only way an encounter leaves the API, so a player never gets a monster's numbers. */
export function toResponse(
  { settings, ...encounter }: Encounter,
  access: Access
): EncounterResponse {
  return access.role === "dm"
    ? { ...encounter, ...access }
    : {
        ...encounter,
        ...access,
        canEditStats: settings.playersEditStats,
        state: toPlayerView(encounter.state, settings, access.characterId),
      };
}
