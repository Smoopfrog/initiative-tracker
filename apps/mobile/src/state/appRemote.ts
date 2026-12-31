import type { CampaignSettings, Character, EncounterAction, EncounterState, RosterAction } from "@initiative/shared";
import { ApiError } from "@/api/errors";
import type { Remote } from "@/sync/createSyncedStore";
import { appReducer, toAppData, withEncounter, type ApiEncounter, type AppAction, type AppData } from "./appData";

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: object;
}

/** Calls the API as the signed-in user. */
export type ApiRequest = <Result>(path: string, options?: RequestOptions) => Promise<Result>;

/** One the user runs as the DM. */
export interface OwnEncounter {
  id: string;
  campaignId: string;
  name: string;
  combatantCount: number;
  /** Whether players can see it. */
  isLive: boolean;
}

/** GET /encounters: the user's own, and the live one of each campaign they joined. */
export interface EncounterList {
  encounters: OwnEncounter[];
  joined: { id: string; campaignId: string; name: string; dm: string }[];
}

/** The user's NPCs, and that campaign's party if it's theirs. */
const loadCharacters = async (request: ApiRequest, campaignId: string) =>
  (await request<{ characters: Character[] }>(`/characters?campaignId=${campaignId}`)).characters;

const loadEncounter = (request: ApiRequest, id: string) =>
  request<ApiEncounter>(`/encounters/${id}`);

/**
 * Opens the user's own encounter changed most recently, starting one if there
 * are none. Someone who only plays has nothing in theirs, so on a new device
 * they get the one they joined instead.
 */
async function openLatestEncounter(request: ApiRequest): Promise<ApiEncounter> {
  const { encounters, joined } = await request<EncounterList>("/encounters");
  const [own] = encounters;
  const latest = own?.combatantCount ? own : (joined[0] ?? own);

  return latest
    ? loadEncounter(request, latest.id)
    : request<ApiEncounter>("/encounters", { method: "POST", body: { name: "Encounter" } });
}

/** Loads the library and an encounter: the one asked for, or the best one to start with. */
export async function loadAppData(request: ApiRequest, encounterId?: string): Promise<AppData> {
  const encounter = await (encounterId
    ? loadEncounter(request, encounterId)
    : openLatestEncounter(request));
  // Second, because it's the encounter that says which campaign this is.
  return toAppData(await loadCharacters(request, encounter.campaignId), encounter);
}

/** GET /campaigns: the ones the user runs, and the ones they joined. */
export interface CampaignList {
  campaigns: {
    id: string;
    name: string;
    liveEncounterId: string | null;
    settings: CampaignSettings;
  }[];
  joined: { id: string; name: string; dm: string; liveEncounterId: string | null }[];
}

/**
 * Loads whichever encounter a campaign's players see now. Null if this user isn't
 * in the campaign anymore.
 */
export async function loadLiveEncounter(
  request: ApiRequest,
  campaignId: string,
  triesLeft = 3
): Promise<AppData | null> {
  const { campaigns, joined } = await request<CampaignList>("/campaigns");
  const campaign = [...campaigns, ...joined].find((c) => c.id === campaignId);

  if (!campaign?.liveEncounterId) {
    return null;
  }

  try {
    return await loadAppData(request, campaign.liveEncounterId);
  } catch (error) {
    // The DM moved on again between the two requests, so ask again.
    if (triesLeft > 1 && error instanceof ApiError && error.status === 404) {
      return loadLiveEncounter(request, campaignId, triesLeft - 1);
    }

    throw error;
  }
}

/** Whether there's nothing in the account yet, so importing can't clash with anything. */
export const isEmpty = (data: AppData) =>
  data.role === "dm" &&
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
        await sendRosterAction(request, confirmed.campaignId, change.action, isRetry);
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

      return withEncounter(encounter)(confirmed);
    },
  };
}

async function sendRosterAction(
  request: ApiRequest,
  campaignId: string,
  action: RosterAction,
  isRetry: boolean
) {
  switch (action.type) {
    case "addCharacter":
      // Taken on a retry means the first try worked.
      return allow(409, isRetry, () =>
        request("/characters", { method: "POST", body: { ...action.character, campaignId } })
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
