import type { Character, EncounterAction, EncounterState, RosterAction } from "@initiative/shared";
import { ApiError } from "@/api/errors";
import type { Remote } from "@/sync/createSyncedStore";
import { appReducer, toAppData, type ApiEncounter, type AppAction, type AppData } from "./appData";

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: object;
}

/** Calls the API as the signed-in user. */
export type ApiRequest = <Result>(path: string, options?: RequestOptions) => Promise<Result>;

interface EncounterSummary {
  id: string;
  combatantCount: number;
}

const loadCharacters = async (request: ApiRequest) =>
  (await request<{ characters: Character[] }>("/characters")).characters;
const loadSummaries = async (request: ApiRequest) =>
  (await request<{ encounters: EncounterSummary[] }>("/encounters")).encounters;

const loadEncounter = (request: ApiRequest, id: string) =>
  request<ApiEncounter>(`/encounters/${id}`);

/** Opens the encounter changed most recently, starting one if there are none. */
async function openLatestEncounter(request: ApiRequest): Promise<ApiEncounter> {
  const [latest] = await loadSummaries(request);
  return latest
    ? loadEncounter(request, latest.id)
    : request<ApiEncounter>("/encounters", { method: "POST", body: { name: "Encounter" } });
}

/** Loads the party and an encounter: the one asked for, or the latest. */
export async function loadAppData(request: ApiRequest, encounterId?: string): Promise<AppData> {
  const [characters, encounter] = await Promise.all([
    loadCharacters(request),
    encounterId ? loadEncounter(request, encounterId) : openLatestEncounter(request),
  ]);
  return toAppData(characters, encounter);
}

/** Whether there's nothing in the account yet, so importing can't clash with anything. */
export const isEmpty = (data: AppData) =>
  data.roster.characters.length === 0 && data.encounter.combatants.length === 0;

export const importDeviceData = (
  request: ApiRequest,
  characters: Character[],
  state: EncounterState
) =>
  request<void>("/import", {
    method: "POST",
    body: { characters, encounter: { name: "Encounter", state } },
  });

/** Actions two people shouldn't both make, like "next turn" tapped on two devices at once. */
const TURN_ACTIONS: ReadonlySet<EncounterAction["type"]> = new Set([
  "startCombat",
  "nextTurn",
  "previousTurn",
  "endCombat",
]);

export function createAppRemote(
  request: ApiRequest,
  encounterId: string
): Remote<AppData, AppAction> {
  return {
    // Always the same one, even if another encounter was changed more recently.
    load: () => loadAppData(request, encounterId),

    async send({ id, action: change }, confirmed, isRetry) {
      if (change.target === "roster") {
        await sendRosterAction(request, change.action, isRetry);
        return appReducer(confirmed, change);
      }

      const { action, turn } = change;
      const encounter = await request<ApiEncounter>(
        `/encounters/${confirmed.encounterId}/actions`,
        {
          method: "POST",
          body: {
            // The API makes each id's change once, so retrying is always safe.
            actionId: id,
            action,
            ...(TURN_ACTIONS.has(action.type) ? { expectedTurn: turn } : {}),
          },
        }
      );

      return {
        ...confirmed,
        encounter: encounter.state,
        encounterVersion: encounter.version,
      };
    },
  };
}

async function sendRosterAction(request: ApiRequest, action: RosterAction, isRetry: boolean) {
  switch (action.type) {
    case "addCharacter":
      // Taken on a retry means the first try worked.
      return allow(409, isRetry, () =>
        request("/characters", { method: "POST", body: action.character })
      );
    case "updateCharacter":
      return request(`/characters/${action.id}`, { method: "PATCH", body: action.changes });
    case "removeCharacter":
      // Already gone is what we wanted.
      return allow(404, true, () => request(`/characters/${action.id}`, { method: "DELETE" }));
    default:
      return action satisfies never;
  }
}

async function allow(status: number, when: boolean, work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    if (!(when && error instanceof ApiError && error.status === status)) {
      throw error;
    }
  }
}
