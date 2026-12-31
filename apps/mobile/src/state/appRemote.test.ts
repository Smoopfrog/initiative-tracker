import { initialEncounterState, type Character } from "@initiative/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { encounterChange, toAppData, withEncounter } from "./appData";
import { createAppRemote, loadAppData, loadLiveEncounter, type ApiRequest } from "./appRemote";

const data = toAppData([], {
  id: "e1",
  campaignId: "c1",
  name: "Ambush",
  version: 4,
  role: "dm",
  isLive: true,
  state: initialEncounterState,
});
const pip: Character = { id: "p", kind: "pc", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };
const answer = { id: "e1", campaignId: "c1", name: "Ambush", version: 5, role: "dm", isLive: true, state: initialEncounterState } as const;

const setUp = (work: () => Promise<unknown>) => {
  const request = vi.fn(work);
  return { request, remote: createAppRemote(request as ApiRequest, "e1") };
};
const refuse = (status: number) => async () => {
  throw new ApiError(status, "No");
};

describe("withEncounter", () => {
  const role = "dm";
  const state = { ...initialEncounterState, round: 3 };

  it("takes a newer version of the same encounter, but not an older or another one", () => {
    expect(withEncounter({ id: "e1", campaignId: "c1", name: "Ambush", version: 5, role, isLive: true, state })(data)).toMatchObject({
      encounterVersion: 5,
      encounter: { round: 3 },
    });
    expect(withEncounter({ id: "e1", campaignId: "c1", name: "Ambush", version: 3, role, isLive: true, state })(data)).toBe(data);
    expect(withEncounter({ id: "other", campaignId: "c1", name: "Ambush", version: 9, role, isLive: true, state })(data)).toBe(data);
  });

  it("takes news that doesn't change the version, like going live or a new name", () => {
    const news = { ...answer, version: 4, name: "Goblin ambush", isLive: false };

    expect(withEncounter(news)(data)).toMatchObject({
      encounterName: "Goblin ambush",
      isLive: false,
    });
  });

  it("takes a newly picked character, which has no new version", () => {
    const asPlayer = (characterId: string | null) =>
      ({ id: "e1", campaignId: "c1", name: "Ambush", version: 4, role: "player", characterId, canEditStats: true, state }) as const;
    const before = toAppData([], asPlayer(null));

    expect(withEncounter(asPlayer("c-pip"))(before)).toMatchObject({ characterId: "c-pip" });
  });
});

describe("loadAppData", () => {
  const own = (combatantCount: number) => ({ id: "own", combatantCount });

  it.each([
    ["their own fight", [own(3)], [{ id: "joined" }], "own"],
    ["the one they joined, if their own is empty", [own(0)], [{ id: "joined" }], "joined"],
    ["the one they joined, if they have none", [], [{ id: "joined" }], "joined"],
    ["their own empty one, if they joined none", [own(0)], [], "own"],
    ["a new one, if there are none", [], [], "new"],
  ])("without an id, opens %s", async (_, encounters, joined, expected) => {
    const request = vi.fn(async (path: string, options?: { method?: string }) => {
      if (path === "/characters?campaignId=c1") return { characters: [] };
      if (path === "/encounters" && !options?.method) return { encounters, joined };
      return { ...answer, id: options?.method ? "new" : path.split("/").pop() };
    });

    expect((await loadAppData(request as ApiRequest)).encounterId).toBe(expected);
  });
});

describe("createAppRemote", () => {
  it("sends the change's id every time, but the turn on screen only for turn changes", async () => {
    const { request, remote } = setUp(async () => answer);
    const damage = encounterChange(data, { type: "applyDamage", id: "g", amount: 3 });

    await remote.send({ id: "1", action: damage }, data, false);
    await remote.send({ id: "1", action: damage }, data, true);
    const after = await remote.send(
      { id: "2", action: encounterChange(data, { type: "nextTurn" }) },
      data,
      false
    );

    const bodies = request.mock.calls.map((call) => (call as unknown[])[1]) as { body: object }[];
    expect(bodies.map(({ body }) => body)).toEqual([
      { actionId: "1", action: damage.action },
      { actionId: "1", action: damage.action },
      { actionId: "2", action: { type: "nextTurn" }, expectedTurn: { round: 0, activeCombatantId: null } },
    ]);
    expect(after.encounterVersion).toBe(5);
  });

  it("accepts 'already exists' only when retrying a new character", async () => {
    const { remote } = setUp(refuse(409));
    const add = {
      id: "1",
      action: { target: "roster", action: { type: "addCharacter", character: pip } },
    } as const;

    expect((await remote.send(add, data, true)).roster.characters).toEqual([pip]);
    await expect(remote.send(add, data, false)).rejects.toThrow(ApiError);
  });

  it("treats a character that's already gone as removed", async () => {
    const { remote } = setUp(refuse(404));
    const withPip = toAppData([pip], answer);
    const after = await remote.send(
      { id: "1", action: { target: "roster", action: { type: "removeCharacter", id: "p" } } },
      withPip,
      false
    );

    expect(after.roster.characters).toEqual([]);
  });
});

describe("loadLiveEncounter", () => {
  /** A campaign whose DM moves on each time it's asked about. Only the last encounter can be opened. */
  const movingThrough = (liveIds: (string | null)[]) => {
    let asked = 0;
    return vi.fn(async (path: string) => {
      if (path === "/campaigns") {
        const liveEncounterId = liveIds[Math.min(asked, liveIds.length - 1)];
        asked += 1;
        return { campaigns: [], joined: [{ id: "c1", liveEncounterId }] };
      }

      if (path === "/characters?campaignId=c1") return { characters: [] };
      if (path !== `/encounters/${liveIds.at(-1)}`) throw new ApiError(404, "Not found");
      return { ...answer, id: liveIds.at(-1) };
    }) as ApiRequest;
  };

  it("opens the one players see now", async () => {
    expect(await loadLiveEncounter(movingThrough(["e2"]), "c1")).toMatchObject({ encounterId: "e2" });
  });

  it("keeps up when the DM moves on again meanwhile, but not forever", async () => {
    expect(await loadLiveEncounter(movingThrough(["e2", "e3"]), "c1")).toMatchObject({
      encounterId: "e3",
    });
    await expect(loadLiveEncounter(movingThrough(["2", "3", "4", "5"]), "c1")).rejects.toThrow();
  });

  it("finds nothing after the DM removed them", async () => {
    expect(await loadLiveEncounter(movingThrough(["e2"]), "another campaign")).toBeNull();
  });
});
