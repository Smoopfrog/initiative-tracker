import { initialEncounterState } from "@initiative/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { encounterChange, toAppData, withEncounter } from "./appData";
import { createAppRemote, type ApiRequest } from "./appRemote";

const data = toAppData([], {
  id: "e1",
  version: 4,
  role: "dm",
  state: initialEncounterState,
});
const pip = { id: "p", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };
const answer = { id: "e1", version: 5, role: "dm", state: initialEncounterState } as const;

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
    expect(withEncounter({ id: "e1", version: 5, role, state })(data)).toMatchObject({
      encounterVersion: 5,
      encounter: { round: 3 },
    });
    expect(withEncounter({ id: "e1", version: 3, role, state })(data)).toBe(data);
    expect(withEncounter({ id: "other", version: 9, role, state })(data)).toBe(data);
  });

  it("takes a newly picked character, which has no new version", () => {
    const asPlayer = (characterId: string | null) =>
      ({ id: "e1", version: 4, role: "player", characterId, state }) as const;
    const before = toAppData([], asPlayer(null));

    expect(withEncounter(asPlayer("c-pip"))(before)).toMatchObject({ characterId: "c-pip" });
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
