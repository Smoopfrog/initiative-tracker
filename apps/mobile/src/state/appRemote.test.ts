import { initialEncounterState } from "@initiative/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { toAppData } from "./appData";
import { createAppRemote, type ApiRequest } from "./appRemote";

const data = toAppData([], { id: "e1", version: 4, state: initialEncounterState });
const pip = { id: "p", name: "Pip", ac: 15, maxHp: 27, initiativeBonus: 4 };
const answer = { id: "e1", version: 5, state: initialEncounterState };

const setUp = (work: () => Promise<unknown>) => {
  const request = vi.fn(work);
  return { request, remote: createAppRemote(request as ApiRequest) };
};
const refuse = (status: number) => async () => {
  throw new ApiError(status, "No");
};

describe("createAppRemote", () => {
  it("sends the version for turns and retries, but not for ordinary damage", async () => {
    const { request, remote } = setUp(async () => answer);
    const damage = {
      target: "encounter",
      action: { type: "applyDamage", id: "g", amount: 3 },
    } as const;

    await remote.send(damage, data, false);
    await remote.send(damage, data, true);
    const after = await remote.send(
      { target: "encounter", action: { type: "nextTurn" } },
      data,
      false
    );

    const bodies = request.mock.calls.map((call) => (call as unknown[])[1]) as { body: object }[];
    expect(bodies.map(({ body }) => "expectedVersion" in body)).toEqual([false, true, true]);
    expect(after.encounterVersion).toBe(5);
  });

  it("accepts 'already exists' only when retrying a new character", async () => {
    const { remote } = setUp(refuse(409));
    const add = { target: "roster", action: { type: "addCharacter", character: pip } } as const;

    expect((await remote.send(add, data, true)).roster.characters).toEqual([pip]);
    await expect(remote.send(add, data, false)).rejects.toThrow(ApiError);
  });

  it("treats a character that's already gone as removed", async () => {
    const { remote } = setUp(refuse(404));
    const withPip = toAppData([pip], answer);
    const after = await remote.send(
      { target: "roster", action: { type: "removeCharacter", id: "p" } },
      withPip,
      false
    );

    expect(after.roster.characters).toEqual([]);
  });
});
